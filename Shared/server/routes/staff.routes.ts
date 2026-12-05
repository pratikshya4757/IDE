/**
 * ============================================================================
 * SHARED · "Who am I?" for staff  (mounted at /api/v1/staff)
 * ============================================================================
 *
 *   GET /api/v1/staff/me  →  { role: "admin" | "company", email }
 *
 * The browser calls this once after sign-in to decide which portal to show
 * (Shared/web/auth/StaffGate.tsx). A signed-in student gets 403, and a visitor
 * who is not signed in gets 401.
 */
import { Router } from 'express'

import type { Env } from '../config/env.js'
import { requireStaff } from '../middleware/staff.js'

export function staffRoutes(env: Pick<Env, 'ADMIN_EMAILS' | 'COMPANY_EMAILS'>): Router {
  const router = Router()
  router.get('/me', requireStaff(env), (req, res) => {
    res.json({ role: req.staff!.role, email: req.staff!.email })
  })
  return router
}
