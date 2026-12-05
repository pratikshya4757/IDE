import { Router } from 'express'
import type { createSubmissionController } from './submission.controller.js'
import { requireAuth } from '../../Shared/server/middleware/auth.js'

export function submissionRoutes(controller: ReturnType<typeof createSubmissionController>): Router {
  const router = Router()
  router.use(requireAuth())
  router.post('/', controller.submit)
  return router
}
