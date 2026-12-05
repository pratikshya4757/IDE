/**
 * Service composition root.
 *
 * The rest of the app depends only on the interfaces below. Swapping an
 * adapter (e.g. local storage → Express) happens here and nowhere else.
 */

import { createHttpAdminService, type AdminService } from './admin/adminService'
import { createHttpClient } from './api/httpClient'
import { supabaseAuthService, type AuthService } from './auth/authService'
import { createHttpExecutionService, type ExecutionService } from './execution/executionService'
import { createHttpLiveService, type LiveService } from './live/liveService'
import { createSupabaseWorkspaceStorage, type WorkspaceStorage } from './storage/workspaceStorage'
import { createHttpSubmissionService, type SubmissionService } from './submission/submissionService'
import {
  createHttpTestAdminService,
  createHttpTestService,
  type TestAdminService,
  type TestService,
} from './tests/testService'

export interface AppServices {
  admin: AdminService
  auth: AuthService
  execution: ExecutionService
  live: LiveService
  submission: SubmissionService
  storage: WorkspaceStorage
  testAdmin: TestAdminService
  tests: TestService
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

// The API client sends the signed-in student's access token. It is tracked here
// (not read from a UI store) so the service layer has no dependency on React state.
let accessToken: string | null = null
void auth.getSession().then(
  (session) => (accessToken = session?.access_token ?? null),
  () => undefined,
)
auth.onSessionChange((session) => (accessToken = session?.access_token ?? null))

const http = createHttpClient({ baseUrl: apiConfig.baseUrl, getAuthToken: () => accessToken })

export const services: AppServices = {
  admin: createHttpAdminService(http),
  auth,
  execution: createHttpExecutionService(http),
  live: createHttpLiveService(http, { baseUrl: apiConfig.baseUrl }),
  submission: createHttpSubmissionService(http),
  storage: createSupabaseWorkspaceStorage(),
  testAdmin: createHttpTestAdminService(http),
  tests: createHttpTestService(http),
}

export type * from './contracts'
