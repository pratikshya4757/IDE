/**
 * ============================================================================
 * STUDENT PORTAL · API calls for taking a test
 * ============================================================================
 *
 * Every request here goes to the server's student test routes:
 *   browser  →  /api/v1/tests/...  →  Student/server/studentTests.controller.ts
 *
 * The server only shows a student the tests that are:
 *   1. published by a company or admin, and
 *   2. open to everyone, or assigned to this student's sign-in email.
 *
 * Flow of one attempt:
 *   list()  → start()  → save() every few seconds → run() to try samples → submit()
 * After submit() the server grades the attempt and the result appears in the
 * company's and admin's "Test Results" pages.
 */
import type { LanguageId } from '@shared/config/languages'
import type { HttpClient } from '@shared/services/api/httpClient'
import type { CodingActivity } from '@shared/services/contracts'
import type { Answers, SampleRun, StudentAttempt, StudentTest } from '@shared/types/tests'

/** Recorded editor activity, by coding question id. Feeds the admin's heatmaps. */
export type TestActivity = Record<string, CodingActivity>

/** Test ids go into URLs, so they are encoded. */
const id = encodeURIComponent

/** The student's side of tests. */
export interface TestService {
  /** Tests this student can see, with whether each is new, in progress or submitted. */
  list(): Promise<StudentTest[]>
  /** Starts the attempt, or resumes it with the same deadline if already started. */
  start(testId: string): Promise<StudentAttempt>
  /** Autosave. `activity`: editor activity per coding question, for the admin's heatmaps. */
  save(testId: string, answers: Answers, activity?: TestActivity): Promise<void>
  /** Runs code on the sample (visible) test cases only. Not graded. */
  run(testId: string, questionId: string, language: LanguageId, code: string): Promise<SampleRun[]>
  /** Submits every answer, multiple choice and code alike. Grading starts on the server. */
  submit(testId: string, answers: Answers, activity?: TestActivity): Promise<void>
}

/** The real implementation, talking to the Express server over HTTP. */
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
