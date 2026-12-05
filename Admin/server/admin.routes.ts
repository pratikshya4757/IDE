/**
 * ============================================================================
 * ADMIN PORTAL · API routes  (mounted at /api/v1/admin)
 * ============================================================================
 *
 * Who may call them: ADMIN accounts only (emails in ADMIN_EMAILS).
 * Everyone else gets 401 (not signed in) or 403 (signed in, not an admin).
 *
 *   GET  /api/v1/admin/candidates                  every student, with code submissions and tests taken
 *   POST /api/v1/admin/candidates                  add a candidate record
 *   GET  /api/v1/admin/submissions/:id/activity    the recorded typing activity behind a heatmap
 *   GET  /api/v1/admin/test-results/:id/heatmaps   which coding answers of a test result have a heatmap
 *   GET  /api/v1/admin/live                        live stream (Server-Sent Events) of students working
 *
 * The admin portal also opens the company's test pages. Those use the
 * company routes (/api/v1/company/...), where an admin sees every company's tests.
 */
import { Router } from 'express'

import type { Env } from '../../Shared/server/config/env.js'
import { requireStaff } from '../../Shared/server/middleware/staff.js'
import type { createAdminController } from './admin.controller.js'
import type { createLiveController } from './live.controller.js'

export function adminRoutes(
  controller: ReturnType<typeof createAdminController>,
  live: ReturnType<typeof createLiveController>,
  env: Pick<Env, 'ADMIN_EMAILS' | 'COMPANY_EMAILS'>,
): Router {
  const router = Router()

  // One check for the whole router: signed in, and the email is on ADMIN_EMAILS.
  router.use(requireStaff(env, ['admin']))

  router.get('/candidates', controller.getCandidates)
  router.post('/candidates', controller.createCandidate)
  router.get('/submissions/:id/activity', controller.getActivity)
  router.get('/test-results/:id/heatmaps', controller.testHeatmaps)
  router.get('/live', live.stream)
  return router
}
