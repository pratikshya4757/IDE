import type { LanguageId } from '@/config/languages'
import type { HttpClient } from '@/services/api/httpClient'
import type { CodingActivity } from '@/services/contracts'
import type {
  Answers,
  ResultDetail,
  ResultSummary,
  SampleRun,
  StudentAttempt,
  StudentTest,
  TestDetail,
  TestDraft,
  TestSummary,
  Verification,
} from '@/types/tests'

/** Recorded editor activity, by coding question id. */
export type TestActivity = Record<string, CodingActivity>

const id = encodeURIComponent

/** The admin's side of tests: writing questions, checking solutions, publishing and results. */
export interface TestAdminService {
  listTests(): Promise<TestSummary[]>
  getTest(testId: string): Promise<TestDetail>
  saveTest(testId: string | null, draft: TestDraft): Promise<TestDetail>
  /** Runs the optimal solution on the saved test cases. */
  verify(testId: string, questionId: string, fillBlank: boolean): Promise<TestDetail & { verification: Verification }>
  setPublished(testId: string, published: boolean): Promise<TestDetail>
  deleteTest(testId: string): Promise<void>
  listResults(): Promise<ResultSummary[]>
  getResult(attemptId: string): Promise<ResultDetail>
  regrade(attemptId: string): Promise<void>
}

export function createHttpTestAdminService(http: HttpClient): TestAdminService {
  return {
    async listTests() {
      return (await http.get<{ tests: TestSummary[] }>('/admin/tests')).tests
    },
    getTest(testId) {
      return http.get<TestDetail>(`/admin/tests/${id(testId)}`)
    },
    saveTest(testId, draft) {
      return testId ? http.put<TestDetail>(`/admin/tests/${id(testId)}`, draft) : http.post<TestDetail>('/admin/tests', draft)
    },
    verify(testId, questionId, fillBlank) {
      return http.post(`/admin/tests/${id(testId)}/questions/${id(questionId)}/verify`, { fillBlank })
    },
    setPublished(testId, published) {
      return http.post<TestDetail>(`/admin/tests/${id(testId)}/publish`, { published })
    },
    async deleteTest(testId) {
      await http.delete(`/admin/tests/${id(testId)}`)
    },
    async listResults() {
      return (await http.get<{ results: ResultSummary[] }>('/admin/test-results')).results
    },
    async getResult(attemptId) {
      return (await http.get<{ result: ResultDetail }>(`/admin/test-results/${id(attemptId)}`)).result
    },
    async regrade(attemptId) {
      await http.post(`/admin/test-results/${id(attemptId)}/regrade`, {})
    },
  }
}

/** The student's side of tests. */
export interface TestService {
  list(): Promise<StudentTest[]>
  start(testId: string): Promise<StudentAttempt>
  /** `activity`: editor activity per coding question, for the admin's heatmaps. */
  save(testId: string, answers: Answers, activity?: TestActivity): Promise<void>
  run(testId: string, questionId: string, language: LanguageId, code: string): Promise<SampleRun[]>
  /** Submits every answer, multiple choice and code alike. */
  submit(testId: string, answers: Answers, activity?: TestActivity): Promise<void>
}

export function createHttpTestService(http: HttpClient): TestService {
  return {
    async list() {
      return (await http.get<{ tests: StudentTest[] }>('/tests')).tests
    },
    async start(testId) {
      return (await http.post<{ attempt: StudentAttempt }>(`/tests/${id(testId)}/start`, {})).attempt
    },
    async save(testId, answers, activity) {
      await http.put(`/tests/${id(testId)}/answers`, activity ? { answers, activity } : { answers })
    },
    async run(testId, questionId, language, code) {
      const body = { questionId, language, code }
      return (await http.post<{ cases: SampleRun[] }>(`/tests/${id(testId)}/run`, body)).cases
    },
    async submit(testId, answers, activity) {
      await http.post(`/tests/${id(testId)}/submit`, activity ? { answers, activity } : { answers })
    },
  }
}
