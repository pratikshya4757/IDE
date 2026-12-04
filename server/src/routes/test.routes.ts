import { Router, type RequestHandler } from 'express'

import type { createTestController } from '../controllers/test.controller.js'
import { requireAuth } from '../middleware/auth.js'

export function testRoutes(controller: ReturnType<typeof createTestController>, runThrottle: RequestHandler): Router {
  const router = Router()
  router.use(requireAuth())
  router.get('/', controller.list)
  router.post('/:id/start', controller.start)
  router.put('/:id/answers', controller.save)
  router.post('/:id/run', runThrottle, controller.run)
  router.post('/:id/submit', controller.submit)
  return router
}
