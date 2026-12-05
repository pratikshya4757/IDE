/**
 * ============================================================================
 * CONNECTION POINT #2 · Every API service the three portals use
 * ============================================================================
 *
 * (Connection point #1 is App.tsx, which connects the portals' pages.)
 *
 * Each portal keeps its own API calls in its own folder:
 *   Student/web/services/   → running code, saving files, taking tests
 *   Company/web/services/   → writing tests, invitations, results
 *   Admin/web/services/     → candidates and submissions
 *   shared/services/            → sign-in, "who am I", live updates, HTTP client
 *
 * This file builds them all once, with one shared HTTP client, and exports a
 * single `services` object. Any component anywhere does:
 *
 *     import { services } from '@/services'
 *     await services.company.listTests()
 *
 * The rest of the app depends only on the interfaces below. Swapping an
 * adapter (e.g. a fake one in tests) happens here and nowhere else.
 */

// ---- Admin portal ----------------------------------------------------------
import { createHttpAdminService, type AdminService } from '@admin/services/adminService'
// ---- Company portal --------------------------------------------------------
import { createHttpCompanyTestService, type CompanyTestService } from '@company/services/companyTestService'
// ---- Student portal --------------------------------------------------------
import { createHttpExecutionService, type ExecutionService } from '@student/services/executionService'
import { createHttpSubmissionService, type SubmissionService } from '@student/services/submissionService'
import { createHttpTestService, type TestService } from '@student/services/testService'
import { createSupabaseWorkspaceStorage, type WorkspaceStorage } from '@student/services/workspaceStorage'
// ---- Shared by all portals -------------------------------------------------
import { createHttpClient } from '@shared/services/api/httpClient'
import { supabaseAuthService, type AuthService } from '@shared/services/auth/authService'
import { createHttpLiveService, type LiveService } from '@shared/services/live/liveService'
import { createHttpStaffService, type StaffService } from '@shared/services/staff/staffService'

/** Everything the UI can ask the server for, grouped by who uses it. */
export interface AppServices {
  // shared
  auth: AuthService
  staff: StaffService
  live: LiveService
  // student
  execution: ExecutionService
  submission: SubmissionService
  storage: WorkspaceStorage
  tests: TestService
  // company (also used by the admin portal's Tests and Test Results pages)
  company: CompanyTestService
  // admin
  admin: AdminService
}

export const apiConfig = {
  /**
   * Base URL of the Node/Express API. Defaults to the same-origin `/api/v1`
   * (proxied to Express by Vite in development). The execution service's own
   * address is never configured in the frontend.
   */
  baseUrl: import.meta.env.VITE_API_BASE_URL || '/api/v1',
} as const

const auth = supabaseAuthService

/*
 * The signed-in user's access token.
 * It is kept here (not read from a React store) so the service layer has no
 * dependency on React. It starts with the stored session and follows every
 * sign-in and sign-out after that.
 */
let accessToken: string | null = null
void auth.getSession().then(
  (session) => (accessToken = session?.access_token ?? null),
  () => undefined,
)
auth.onSessionChange((session) => (accessToken = session?.access_token ?? null))

/** One HTTP client for every portal: it adds `Authorization: Bearer <token>` to each request. */
const http = createHttpClient({ baseUrl: apiConfig.baseUrl, getAuthToken: () => accessToken })

export const services: AppServices = {
  auth,
  staff: createHttpStaffService(http),
  live: createHttpLiveService(http, { baseUrl: apiConfig.baseUrl, getAuthToken: () => accessToken }),
  execution: createHttpExecutionService(http),
  submission: createHttpSubmissionService(http),
  storage: createSupabaseWorkspaceStorage(),
  tests: createHttpTestService(http),
  company: createHttpCompanyTestService(http),
  admin: createHttpAdminService(http),
}

export type * from '@shared/services/contracts'
