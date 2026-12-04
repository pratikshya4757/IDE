import { ApiError, type HttpClient } from '@/services/api/httpClient'
import type { LanguageId } from '@/config/languages'
import type {
  Answers,
  CompanyTest,
  ResultDetail,
  ResultSummary,
  SampleRun,
  StudentAttempt,
  StudentTest,
  TestDraft,
  TestSummary,
} from '@/types/company'

const id = encodeURIComponent

/** The company dashboard's API. The sign-in travels in a cookie the browser manages. */
export interface CompanyService {
  isSignedIn(): Promise<boolean>
  signIn(username: string, password: string): Promise<void>
  signOut(): Promise<void>
  /** Called when the server says the sign-in is no longer valid. */
  onSignedOut(listener: () => void): () => void
  listTests(): Promise<TestSummary[]>
  getTest(testId: string): Promise<CompanyTest>
  saveTest(testId: string | null, draft: TestDraft): Promise<CompanyTest>
  setPublished(testId: string, published: boolean): Promise<CompanyTest>
  deleteTest(testId: string): Promise<void>
  listResults(): Promise<ResultSummary[]>
  getResult(attemptId: string): Promise<ResultDetail>
  regrade(attemptId: string): Promise<void>
}

export function createHttpCompanyService(http: HttpClient): CompanyService {
  const listeners = new Set<() => void>()

  async function guarded<T>(call: Promise<T>): Promise<T> {
    try {
      return await call
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) listeners.forEach((listener) => listener())
      throw error
    }
  }

  return {
    async isSignedIn() {
      return (await http.get<{ signedIn: boolean }>('/company/session')).signedIn
    },
    async signIn(username, password) {
      await http.post('/company/login', { username, password })
    },
    async signOut() {
      await http.post('/company/logout', {})
    },
    onSignedOut(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    async listTests() {
      return (await guarded(http.get<{ tests: TestSummary[] }>('/company/tests'))).tests
    },
    async getTest(testId) {
      return (await guarded(http.get<{ test: CompanyTest }>(`/company/tests/${id(testId)}`))).test
    },
    async saveTest(testId, draft) {
      const call = testId
        ? http.put<{ test: CompanyTest }>(`/company/tests/${id(testId)}`, draft)
        : http.post<{ test: CompanyTest }>('/company/tests', draft)
      return (await guarded(call)).test
    },
    async setPublished(testId, published) {
      const path = `/company/tests/${id(testId)}/publish`
      return (await guarded(http.post<{ test: CompanyTest }>(path, { published }))).test
    },
    async deleteTest(testId) {
      await guarded(http.delete(`/company/tests/${id(testId)}`))
    },
    async listResults() {
      return (await guarded(http.get<{ results: ResultSummary[] }>('/company/results'))).results
    },
    async getResult(attemptId) {
      return (await guarded(http.get<{ result: ResultDetail }>(`/company/results/${id(attemptId)}`))).result
    },
    async regrade(attemptId) {
      await guarded(http.post(`/company/results/${id(attemptId)}/regrade`, {}))
    },
  }
}

/** The student's side of company tests. */
export interface TestService {
  list(): Promise<StudentTest[]>
  start(testId: string): Promise<StudentAttempt>
  save(testId: string, answers: Answers): Promise<void>
  run(testId: string, questionId: string, language: LanguageId, code: string): Promise<SampleRun[]>
  submit(testId: string, answers: Answers): Promise<void>
}

export function createHttpTestService(http: HttpClient): TestService {
  return {
    async list() {
      return (await http.get<{ tests: StudentTest[] }>('/tests')).tests
    },
    async start(testId) {
      return (await http.post<{ attempt: StudentAttempt }>(`/tests/${id(testId)}/start`, {})).attempt
    },
    async save(testId, answers) {
      await http.put(`/tests/${id(testId)}/answers`, { answers })
    },
    async run(testId, questionId, language, code) {
      const body = { questionId, language, code }
      return (await http.post<{ cases: SampleRun[] }>(`/tests/${id(testId)}/run`, body)).cases
    },
    async submit(testId, answers) {
      await http.post(`/tests/${id(testId)}/submit`, { answers })
    },
  }
}
