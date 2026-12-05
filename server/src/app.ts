/**
 * ============================================================================
 * SERVER CONNECTION POINT · builds the Express app and connects the portals
 * ============================================================================
 *
 *   Student/web/  /api/v1/execution, /tests, /activity, /submissions (any signed-in user)
 *   Company/web/  /api/v1/company/...  (company + admin accounts)
 *   Admin/web/    /api/v1/admin/...    (admin accounts only)
 *   Shared/web/           sign-in checks, errors, sandbox client, test store, grading, types;
 *                         also /api/v1/staff/me and /api/v1/health
 *
 * How the portals connect inside this one process:
 *   testStore  the company writes tests into it, students' attempts are saved in it
 *   grader     grades a student's submitted attempt; the company can re-run it (Regrade)
 *   liveHub    student runs/submissions/test activity are pushed to admins (Live Monitor)
 */
import express from 'express'
import helmet from 'helmet'
import type { Logger } from 'pino'

import type { SupabaseClient } from '@supabase/supabase-js'

import type { Env } from '../../Shared/server/config/env.js'
import { createAdminController } from '../../Admin/server/admin.controller.js'
import { createCompanyTestsController, type SendInvite } from '../../Company/server/companyTests.controller.js'
import { createExecutionController } from '../../Student/server/execution.controller.js'
import { createLiveController, identityOf } from '../../Admin/server/live.controller.js'
import { createSubmissionController } from '../../Student/server/submission.controller.js'
import { createStudentTestsController } from '../../Student/server/studentTests.controller.js'
import { authenticate } from '../../Shared/server/middleware/auth.js'
import { errorHandler, notFound } from '../../Shared/server/middleware/errorHandler.js'
import { localOnly } from '../../Shared/server/middleware/localOnly.js'
import { executionRateLimit, InMemoryRateLimitStore, type RateLimitStore } from '../../Shared/server/middleware/rateLimit.js'
import { requestContext } from '../../Shared/server/middleware/requestContext.js'
import { activityRoutes } from '../../Student/server/activity.routes.js'
import { adminRoutes } from '../../Admin/server/admin.routes.js'
import { companyRoutes } from '../../Company/server/company.routes.js'
import { staffRoutes } from '../../Shared/server/routes/staff.routes.js'
import { executionRoutes } from '../../Student/server/execution.routes.js'
import { submissionRoutes } from '../../Student/server/submission.routes.js'
import { studentTestsRoutes } from '../../Student/server/studentTests.routes.js'
import { FileActivityStore, type ActivityStore } from '../../Shared/server/services/activity/activityStore.js'
import type { ExecutionClient } from '../../Shared/server/services/execution/executionClient.js'
import type { Attempt } from '../../Shared/server/types/tests.js'
import { ExecutionService } from '../../Shared/server/services/execution/executionService.js'
import { LiveHub } from '../../Shared/server/services/live/liveHub.js'
import { createGrader, type Grader } from '../../Shared/server/services/tests/grading.js'
import { TestStore } from '../../Shared/server/services/tests/testStore.js'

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
  /** Sends test invitations; by default Supabase emails a sign-in link. */
  sendInvite?: SendInvite
}

/**
 * Supabase's sign-in email doubles as the invitation: it creates the account if needed
 * and the link opens the student's tests. Supabase's built-in mailer sends only a few
 * emails an hour; set up your own SMTP in Supabase for a class.
 */
function inviteBySupabase(supabase: SupabaseClient | null, appUrl: string, logger: Logger): SendInvite | null {
  if (!supabase) return null
  return async (email) => {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true, emailRedirectTo: `${appUrl.replace(/\/$/, '')}/student/tests` },
    })
    if (!error) return null
    logger.warn({ err: error.message, status: error.status }, 'invite.failed')
    return error.status === 429 ? 'Too many emails sent recently. Try again later.' : error.message
  }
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
  sendInvite,
}: AppDependencies) {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', env.TRUST_PROXY)

  app.use(helmet())
  app.use(requestContext(logger))
  app.use(localOnly())
  // Identifies the caller. Student routes need a signed-in user; admin routes also need an allowed email.
  app.use(authenticate(supabase ?? null, logger, env.AUTH_ALLOWED_PROVIDERS))
  app.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store')
    next()
  })
  // Submissions also carry the recorded coding activity.
  app.use('/api/v1/submissions', express.json({ limit: '2mb' }))
  // Whole tests, and a student's answers to every question, are larger than one run.
  app.use(['/api/v1/company/tests', '/api/v1/tests'], express.json({ limit: '2mb' }))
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
  const companyTestsController = createCompanyTestsController(testStore, grader, executionService, sendInvite ?? inviteBySupabase(supabase ?? null, env.APP_URL, logger))
  const testController = createStudentTestsController(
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
  // ---- Shared: which staff role the signed-in account has ----
  api.use('/staff', staffRoutes(env))
  // ---- Company portal (company and admin accounts) ----
  api.use('/company', companyRoutes(companyTestsController, env))
  // ---- Admin portal (admin accounts only) ----
  api.use('/admin', adminRoutes(adminController, liveController, env))
  api.use('/tests', studentTestsRoutes(testController, runThrottle))

  app.use('/api/v1', api)
  app.use(notFound)
  app.use(errorHandler(logger))
  return app
}
