import { Router, type RequestHandler } from 'express'
import type { createLiveController } from '../../Admin/server/live.controller.js'
import { requireAuth } from '../../Shared/server/middleware/auth.js'

export function activityRoutes(live: ReturnType<typeof createLiveController>, throttle: RequestHandler): Router {
  const router = Router()
  router.use(requireAuth())
  router.post('/', throttle, live.activity)
  return router
}
