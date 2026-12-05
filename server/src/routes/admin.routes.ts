import { Router } from 'express'
import type { createAdminController } from '../controllers/admin.controller.js'
import type { createAdminTestsController } from '../controllers/adminTests.controller.js'
import type { createLiveController } from '../controllers/live.controller.js'

export function adminRoutes(
  controller: ReturnType<typeof createAdminController>,
  live: ReturnType<typeof createLiveController>,
  tests: ReturnType<typeof createAdminTestsController>,
): Router {
  const router = Router()
  router.get('/candidates', controller.getCandidates)
  router.post('/candidates', controller.createCandidate)
  router.get('/submissions/:id/activity', controller.getActivity)
  router.get('/live', live.stream)

  // Tests for students: questions, solution checks, publishing and every student's score.
  router.get('/tests', tests.listTests)
  router.post('/tests', tests.createTest)
  router.get('/tests/:id', tests.getTest)
  router.put('/tests/:id', tests.updateTest)
  router.delete('/tests/:id', tests.deleteTest)
  router.post('/tests/:id/publish', tests.setPublished)
  router.post('/tests/:id/questions/:questionId/verify', tests.verify)
  router.get('/test-results', tests.listResults)
  router.get('/test-results/:id', tests.getResult)
  router.post('/test-results/:id/regrade', tests.regrade)
  return router
}
