/**
 * ============================================================================
 * COMPANY PORTAL · API calls for writing tests and reading their results
 * ============================================================================
 *
 * Every request here goes to the server's company routes:
 *   browser  →  /api/v1/company/...  →  Company/server/companyTests.controller.ts
 *
 * Who may call them (checked by the server, not here):
 *   - a COMPANY account: only the tests it wrote, and only those tests' results
 *   - an ADMIN account:  every test and every result
 *
 * The admin portal reuses these same calls for its own "Tests" and
 * "Test Results" pages, which is how the two portals stay connected.
 *
 * The sign-in token is added by the shared HTTP client (shared/services/api),
 * so nothing here deals with authentication.
 */
import type { HttpClient } from '@shared/services/api/httpClient'
import type {
  InviteResult,
  ResultDetail,
  ResultSummary,
  TestDetail,
  TestDraft,
  TestSummary,
  Verification,
} from '@shared/types/tests'

/** Test and result ids go into URLs, so they are encoded. */
const id = encodeURIComponent

/**
 * Everything a company (or an admin) can do with tests.
 * The page components only see this interface, never the HTTP details.
 */
export interface CompanyTestService {
  // ---- Writing tests -------------------------------------------------------
  /** Tests this account may see, newest last. */
  listTests(): Promise<TestSummary[]>
  /** One test with its questions and each coding question's check state. */
  getTest(testId: string): Promise<TestDetail>
  /** Creates a test when `testId` is null, otherwise saves changes to it. */
  saveTest(testId: string | null, draft: TestDraft): Promise<TestDetail>
  /** Runs the optimal solution on the saved test cases (in the Docker sandbox). */
  verify(testId: string, questionId: string, fillBlank: boolean): Promise<TestDetail & { verification: Verification }>
  /** Opens the test to students (true) or hides it again (false). */
  setPublished(testId: string, published: boolean): Promise<TestDetail>
  deleteTest(testId: string): Promise<void>
  /** Emails these assigned students a sign-in link to their tests. */
  invite(testId: string, emails: string[]): Promise<InviteResult>

  // ---- Reading results -----------------------------------------------------
  listResults(): Promise<ResultSummary[]>
  getResult(attemptId: string): Promise<ResultDetail>
  /** Grades a submitted attempt again, e.g. after the sandbox was down. */
  regrade(attemptId: string): Promise<void>
  /** Every visible result as a CSV file. */
  exportResults(): Promise<{ blob: Blob; filename: string }>
}

/** The real implementation, talking to the Express server over HTTP. */
export function createHttpCompanyTestService(http: HttpClient): CompanyTestService {
  return {
    // ---- Writing tests -----------------------------------------------------
    async listTests() {
      return (await http.get<{ tests: TestSummary[] }>('/company/tests')).tests
    },
    getTest(testId) {
      return http.get<TestDetail>(`/company/tests/${id(testId)}`)
    },
    saveTest(testId, draft) {
      // POST creates a new test; PUT replaces an existing one.
      return testId ? http.put<TestDetail>(`/company/tests/${id(testId)}`, draft) : http.post<TestDetail>('/company/tests', draft)
    },
    verify(testId, questionId, fillBlank) {
      return http.post(`/company/tests/${id(testId)}/questions/${id(questionId)}/verify`, { fillBlank })
    },
    setPublished(testId, published) {
      return http.post<TestDetail>(`/company/tests/${id(testId)}/publish`, { published })
    },
    async deleteTest(testId) {
      await http.delete(`/company/tests/${id(testId)}`)
    },
    invite(testId, emails) {
      return http.post<InviteResult>(`/company/tests/${id(testId)}/invite`, { emails })
    },

    // ---- Reading results ---------------------------------------------------
    async listResults() {
      return (await http.get<{ results: ResultSummary[] }>('/company/test-results')).results
    },
    async getResult(attemptId) {
      return (await http.get<{ result: ResultDetail }>(`/company/test-results/${id(attemptId)}`)).result
    },
    async regrade(attemptId) {
      await http.post(`/company/test-results/${id(attemptId)}/regrade`, {})
    },
    exportResults() {
      // A file download, not JSON: the shared client returns the bytes and the file name.
      return http.download('/company/test-results.csv')
    },
  }
}
