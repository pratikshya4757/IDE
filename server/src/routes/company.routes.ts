import { Router } from 'express'

import type { createCompanyController } from '../controllers/company.controller.js'
import type { createCompanyAuth } from '../middleware/companyAuth.js'

export function companyRoutes(
  auth: ReturnType<typeof createCompanyAuth>,
  controller: ReturnType<typeof createCompanyController>,
): Router {
  const router = Router()
  router.post('/login', auth.login)
  router.post('/logout', auth.logout)
  router.get('/session', auth.session)

  // Everything below needs the company sign-in.
  router.use(auth.require)
  router.get('/tests', controller.listTests)
  router.post('/tests', controller.createTest)
  router.get('/tests/:id', controller.getTest)
  router.put('/tests/:id', controller.updateTest)
  router.delete('/tests/:id', controller.deleteTest)
  router.post('/tests/:id/publish', controller.setPublished)
  router.get('/results', controller.listResults)
  router.get('/results/:id', controller.getResult)
  router.post('/results/:id/regrade', controller.regrade)
  return router
}
