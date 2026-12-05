import express from 'express'
import helmet from 'helmet'
import type { Logger } from 'pino'

import type { SupabaseClient } from '@supabase/supabase-js'

import type { Env } from './config/env.js'
import { createAdminController } from './controllers/admin.controller.js'
import { createAdminTestsController } from './controllers/adminTests.controller.js'
import { createExecutionController } from './controllers/execution.controller.js'
import { createLiveController, identityOf } from './controllers/live.controller.js'
import { createSubmissionController } from './controllers/submission.controller.js'
import { createTestController } from './controllers/test.controller.js'
import { authenticate } from './middleware/auth.js'
import { errorHandler, notFound } from './middleware/errorHandler.js'
import { localOnly } from './middleware/localOnly.js'
import { executionRateLimit, InMemoryRateLimitStore, type RateLimitStore } from './middleware/rateLimit.js'
import { requestContext } from './middleware/requestContext.js'
import { activityRoutes } from './routes/activity.routes.js'
import { adminRoutes } from './routes/admin.routes.js'
import { executionRoutes } from './routes/execution.routes.js'
import { submissionRoutes } from './routes/submission.routes.js'
import { testRoutes } from './routes/test.routes.js'
import { FileActivityStore, type ActivityStore } from './services/activity/activityStore.js'
import type { ExecutionClient } from './services/execution/executionClient.js'
import type { Attempt } from './types/tests.js'
import { ExecutionService } from './services/execution/executionService.js'
import { LiveHub } from './services/live/liveHub.js'
import { createGrader, type Grader } from './services/tests/grading.js'
import { TestStore } from './services/tests/testStore.js'

export interface AppDependencies {
  env: Env
  logger: Logger
  executionClient: ExecutionClient
  rateLimitStore?: RateLimitStore
  supabase?: SupabaseClient | null
  /** Where activity recorded with submissions is kept. */
  activityStore?: ActivityStore
  /** Tests written by the admin, and students' attempts. */
  testStore?: TestStore
  /** Lets tests wait for grading to finish. */
  onGrader?: (grader: Grader) => void
}

/** Builds the Express app from injected dependencies (tests swap the execution client). */
export function createApp({
  env,
  logger,
  executionClient,
  rateLimitStore,
  supabase,
  activityStore = new FileActivityStore(),
  testStore = new TestStore(),
  onGrader,
}: AppDependencies) {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', env.TRUST_PROXY)

  app.use(helmet())
  app.use(requestContext(logger))
  app.use(localOnly())
  // Identifies students; student routes require it, admin routes are open to this computer.
  app.use(authenticate(supabase ?? null, logger, env.AUTH_ALLOWED_PROVIDERS))
  app.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store')
    next()
  })
  // Submissions also carry the recorded coding activity.
  app.use('/api/v1/submissions', express.json({ limit: '2mb' }))
  // Whole tests, and a student's answers to every question, are larger than one run.
  app.use(['/api/v1/admin/tests', '/api/v1/tests'], express.json({ limit: '2mb' }))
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
  // Every change to a test attempt is pushed to connected admins as it happens.
  const onTestActivity = (attempt: Attempt) => liveHub.recordTestActivity(attempt.student.id, attempt.id)
  const grader = createGrader(testStore, executionService, logger, onTestActivity)
  onGrader?.(grader)
  const adminController = createAdminController(supabase ?? null, logger, activityStore, { store: testStore, grader })
  const adminTestsController = createAdminTestsController(testStore, grader, executionService)
  const testController = createTestController(
    testStore,
    grader,
    executionService,
    { maxCodeBytes: env.MAX_CODE_BYTES },
    onTestActivity,
    activityStore,
  )

  const api = express.Router()
  api.get('/health', async (_req, res) => {
    const executionUp = await executionService.isServiceUp()
    res.status(200).json({ status: 'ok', executionService: executionUp ? 'up' : 'down' })
  })
  api.use('/execution', executionRoutes(controller, runThrottle))
  api.use('/submissions', submissionRoutes(submissionController))
  api.use('/activity', activityRoutes(liveController, activityThrottle))
  api.use('/admin', adminRoutes(adminController, liveController, adminTestsController))
  api.use('/tests', testRoutes(testController, runThrottle))

  app.use('/api/v1', api)
  app.use(notFound)
  app.use(errorHandler(logger))
  return app
}
