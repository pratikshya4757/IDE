import { Router, type RequestHandler } from 'express'

import type { createExecutionController } from './execution.controller.js'
import { requireAuth } from '../../Shared/server/middleware/auth.js'

export function executionRoutes(
  controller: ReturnType<typeof createExecutionController>,
  runThrottle: RequestHandler,
): Router {
  const router = Router()
  // Signed-in users only: no guest execution. Runs before throttling so
  // unauthenticated requests cannot consume anyone's rate-limit budget.
  router.use(requireAuth())
  router.post('/run', runThrottle, controller.run)
  router.get('/runtimes', controller.runtimes)
  return router
}
