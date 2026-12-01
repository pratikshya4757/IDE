import express from 'express'
import helmet from 'helmet'
import type { Logger } from 'pino'

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Transporter } from 'nodemailer'

import type { Env } from './config/env.js'
import { createAuthController } from './controllers/auth.controller.js'
import { createAdminController } from './controllers/admin.controller.js'
import { createExecutionController } from './controllers/execution.controller.js'
import { createLiveController, identityOf } from './controllers/live.controller.js'
import { createSubmissionController } from './controllers/submission.controller.js'
import { authenticate } from './middleware/auth.js'
import { errorHandler, notFound } from './middleware/errorHandler.js'
import { localOnly } from './middleware/localOnly.js'
import { executionRateLimit, InMemoryRateLimitStore, type RateLimitStore } from './middleware/rateLimit.js'
import { requestContext } from './middleware/requestContext.js'
import { activityRoutes } from './routes/activity.routes.js'
import { adminRoutes } from './routes/admin.routes.js'
import { executionRoutes } from './routes/execution.routes.js'
import { submissionRoutes } from './routes/submission.routes.js'
import { FileActivityStore, type ActivityStore } from './services/activity/activityStore.js'
import type { ExecutionClient } from './services/execution/executionClient.js'
import { ExecutionService } from './services/execution/executionService.js'
import { LiveHub } from './services/live/liveHub.js'

export interface AppDependencies {
  env: Env
  logger: Logger
  executionClient: ExecutionClient
  rateLimitStore?: RateLimitStore
  supabase?: SupabaseClient | null
  /** Sends sign-in emails; null leaves email sign-in unavailable. */
  mailer?: Pick<Transporter, 'sendMail'> | null
  /** Where activity recorded with submissions is kept. */
  activityStore?: ActivityStore
}

/** Builds the Express app from injected dependencies (tests swap the execution client). */
export function createApp({
  env,
  logger,
  executionClient,
  rateLimitStore,
  supabase,
  mailer,
  activityStore = new FileActivityStore(),
}: AppDependencies) {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', env.TRUST_PROXY)

  app.use(helmet())
  app.use(requestContext(logger))
  app.use(localOnly())
  // Public: asking for a sign-in link happens before anyone is signed in.
  const authController = createAuthController(supabase ?? null, mailer ?? null, env.MAIL_FROM, new InMemoryRateLimitStore(), logger)
  app.post(
    '/api/v1/auth/magic-link',
    express.json({ limit: '4kb' }),
    executionRateLimit({
      store: new InMemoryRateLimitStore(),
      windowMs: 60_000,
      maxRuns: 10,
      maxConcurrent: 2,
      limitMessage: 'Too many sign-in requests. Please wait a minute and try again.',
    }),
    authController.sendMagicLink,
  )
  // Identifies students; student routes require it, admin routes are open to this computer.
  app.use(authenticate(supabase ?? null, logger, env.AUTH_ALLOWED_PROVIDERS))
  app.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store')
    next()
  })
  // Submissions also carry the recorded coding activity.
  app.use('/api/v1/submissions', express.json({ limit: '2mb' }))
  // Body cap sized for the largest valid request; anything bigger is a 413 before parsing.
  app.use(express.json({ limit: env.MAX_CODE_BYTES + env.MAX_STDIN_BYTES + 16 * 1024 }))

  const executionService = new ExecutionService(executionClient, logger)
  // Students' runs and submissions are pushed to connected admins as they happen.
  const liveHub = new LiveHub()
  const liveController = createLiveController(liveHub, { maxCodeBytes: env.MAX_CODE_BYTES })
  const activityThrottle = executionRateLimit({
    store: new InMemoryRateLimitStore(),
    windowMs: 60_000,
    maxRuns: 120,
    maxConcurrent: 4,
  })

  const controller = createExecutionController(
    executionService,
    { maxCodeBytes: env.MAX_CODE_BYTES, maxStdinBytes: env.MAX_STDIN_BYTES },
    (req, result) =>
      liveHub.recordRun(identityOf(req.user!), { status: result.status, executionTimeMs: result.executionTimeMs }),
  )
  const runThrottle = executionRateLimit({
    store: rateLimitStore ?? new InMemoryRateLimitStore(),
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    maxRuns: env.RATE_LIMIT_MAX_RUNS,
    maxConcurrent: env.RATE_LIMIT_MAX_CONCURRENT,
  })

  const submissionController = createSubmissionController(supabase ?? null, logger, activityStore, (req, submission) =>
    liveHub.recordSubmission(identityOf(req.user!), submission),
  )
  const adminController = createAdminController(supabase ?? null, logger, activityStore)

  const api = express.Router()
  api.get('/health', async (_req, res) => {
    const executionUp = await executionService.isServiceUp()
    res.status(200).json({ status: 'ok', executionService: executionUp ? 'up' : 'down' })
  })
  api.use('/execution', executionRoutes(controller, runThrottle))
  api.use('/submissions', submissionRoutes(submissionController))
  api.use('/activity', activityRoutes(liveController, activityThrottle))
  api.use('/admin', adminRoutes(adminController, liveController))

  app.use('/api/v1', api)
  app.use(notFound)
  app.use(errorHandler(logger))
  return app
}
