import { Router, type RequestHandler } from 'express'

import type { createStudentTestsController } from './studentTests.controller.js'
import { requireAuth } from '../../Shared/server/middleware/auth.js'

export function studentTestsRoutes(controller: ReturnType<typeof createStudentTestsController>, runThrottle: RequestHandler): Router {
  const router = Router()
  router.use(requireAuth())
  router.get('/', controller.list)
  router.post('/:id/start', controller.start)
  router.put('/:id/answers', controller.save)
  router.post('/:id/run', runThrottle, controller.run)
  router.post('/:id/submit', controller.submit)
  return router
}
