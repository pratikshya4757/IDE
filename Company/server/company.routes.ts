/**
 * ============================================================================
 * COMPANY PORTAL · API routes  (mounted at /api/v1/company)
 * ============================================================================
 *
 * Who may call them: COMPANY and ADMIN accounts (emails in COMPANY_EMAILS or
 * ADMIN_EMAILS). A company only ever sees the tests it wrote; an admin sees all.
 * That per-test check happens in companyTests.controller.ts.
 *
 * Writing tests
 *   GET    /api/v1/company/tests                                list tests
 *   POST   /api/v1/company/tests                                create a test (saved as a draft)
 *   GET    /api/v1/company/tests/:id                            one test with its questions
 *   PUT    /api/v1/company/tests/:id                            save changes
 *   DELETE /api/v1/company/tests/:id                            delete (results are kept)
 *   POST   /api/v1/company/tests/:id/questions/:qid/verify      run the solution on the test cases
 *   POST   /api/v1/company/tests/:id/publish                    open to students / hide again
 *   POST   /api/v1/company/tests/:id/invite                     email assigned students a sign-in link
 *
 * Reading results
 *   GET    /api/v1/company/test-results                         every attempt, with scores
 *   GET    /api/v1/company/test-results.csv                     the same, as a spreadsheet file
 *   GET    /api/v1/company/test-results/:id                     one attempt in detail
 *   POST   /api/v1/company/test-results/:id/regrade             grade a submitted attempt again
 */
import { Router } from 'express'

import type { Env } from '../../Shared/server/config/env.js'
import { requireStaff } from '../../Shared/server/middleware/staff.js'
import type { createCompanyTestsController } from './companyTests.controller.js'

export function companyRoutes(
  tests: ReturnType<typeof createCompanyTestsController>,
  env: Pick<Env, 'ADMIN_EMAILS' | 'COMPANY_EMAILS'>,
): Router {
  const router = Router()

  // One check for the whole router: signed in, and the email is a company or admin.
  router.use(requireStaff(env, ['company', 'admin']))

  // ---- Writing tests -------------------------------------------------------
  router.get('/tests', tests.listTests)
  router.post('/tests', tests.createTest)
  router.get('/tests/:id', tests.getTest)
  router.put('/tests/:id', tests.updateTest)
  router.delete('/tests/:id', tests.deleteTest)
  router.post('/tests/:id/questions/:questionId/verify', tests.verify)
  router.post('/tests/:id/publish', tests.setPublished)
  router.post('/tests/:id/invite', tests.invite)

  // ---- Reading results -----------------------------------------------------
  // The .csv route comes before /:id, so "test-results.csv" is not read as an id.
  router.get('/test-results', tests.listResults)
  router.get('/test-results.csv', tests.exportResults)
  router.get('/test-results/:id', tests.getResult)
  router.post('/test-results/:id/regrade', tests.regrade)
  return router
}
