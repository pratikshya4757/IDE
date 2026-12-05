/**
 * ============================================================================
 * SHARED · "Who am I?" for the company and admin portals
 * ============================================================================
 *
 *   browser  →  GET /api/v1/staff/me  →  Shared/server/routes/staff.routes.ts
 *
 * The server compares the signed-in email with two lists in server/.env:
 *   ADMIN_EMAILS    → role "admin"   (every portal page)
 *   COMPANY_EMAILS  → role "company" (only the /company portal, own tests only)
 *   neither         → 403 Forbidden  (the gate shows "No access")
 *
 * The answer only decides what the UI shows. The server checks the same lists
 * again on every company and admin request, so hiding a page is never the
 * only protection.
 */
import type { HttpClient } from 
'@shared/services/api/httpClient'
import type { StaffRole } from '@shared/types/tests'

export interface StaffService {
  /** Rejects with a 401/403 ApiError for anyone not on the staff lists. */
  me(): Promise<{ role: StaffRole; email: string }>
}

export function createHttpStaffService(http: HttpClient): StaffService {
  return {
    me: () => http.get('/staff/me'),
  }
}
