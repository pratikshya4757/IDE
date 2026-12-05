/** Mirrors `server/src/types/tests.ts` and the tests API. */

import type { LanguageId } from '@shared/config/languages'

export interface TestCase {
  input: string
  /** May be blank until it is filled from the solution. */
  expected: string
  hidden: boolean
}

export interface McqQuestion {
  id: string
  type: 'mcq'
  prompt: string
  marks: number
  options: string[]
  correct: number[]
}

export interface CodingQuestion {
  id: string
  type: 'coding'
  prompt: string
  marks: number
  languages: LanguageId[]
  /** The admin's optimal solution; students never receive it. */
  solution: { language: LanguageId; code: string }
  testCases: TestCase[]
}

export type Question = McqQuestion | CodingQuestion

/** What a student attempt keeps of a question: no solution. */
export type AttemptQuestion = McqQuestion | Omit<CodingQuestion, 'solution'>

export interface TestDraft {
  title: string
  durationMinutes: number
  /** Sign-in emails allowed to take the test. Empty: every signed-in student. */
  assignedEmails: string[]
  questions: Question[]
}

export interface CaseVerification {
  passed: boolean
  outcome: string
  actual: string
  timeMs: number | null
}

export interface Verification {
  fingerprint: string
  passed: boolean
  ranAt: string
  cases: CaseVerification[]
}

export interface AdminTest extends TestDraft {
  id: string
  published: boolean
  verifications: Record<string, Verification>
  /** When each assigned email was last sent an invitation. */
  invitations?: Record<string, string>
}

export interface InviteResult extends TestDetail {
  sent: string[]
  failed: { email: string; reason: string }[]
}

/** admin: every page and test. company: only its own tests and their results. */
export type StaffRole = 'admin' | 'company'

export type QuestionState = 'ok' | 'verified' | 'failed' | 'unverified'

/** A test as the admin sees it. */
export interface TestDetail {
  test: AdminTest
  /** Each question's state against the saved solution and test cases. */
  states: Record<string, QuestionState>
  /** Why the test cannot be opened to students yet. */
  problems: string[]
  /** Set after a save that took an open test back to a draft. */
  withdrawn?: boolean
}

export interface TestSummary {
  id: string
  title: string
  durationMinutes: number
  published: boolean
  /** 0: open to every signed-in student. */
  assignedCount: number
  questionCount: number
  codingCount: number
  unverifiedCount: number
  maxScore: number
  attemptCount: number
}

export type GradingState = 'not_submitted' | 'grading' | 'done' | 'pending'

export interface ResultSummary {
  id: string
  testId: string
  testTitle: string
  student: { name: string; email: string }
  startedAt: string
  submittedAt: string | null
  grading: GradingState
  score: number
  maxScore: number
  /** The student's most recent action in this attempt. */
  lastActivityAt: string
}

export type AttemptEventType = 'started' | 'answered' | 'ran' | 'submitted' | 'auto_submitted' | 'graded'

/** One entry in an attempt's activity log (mirrors the server). */
export interface AttemptEvent {
  at: string
  type: AttemptEventType
  questionId?: string
  detail: string
}

export interface Answer {
  selected?: number[]
  language?: LanguageId
  code?: string
}

export type Answers = Record<string, Answer>

export interface QuestionMark {
  questionId: string
  status: 'graded' | 'pending'
  awarded: number
  cases?: { passed: boolean; hidden: boolean; outcome: string }[]
}

export interface ResultDetail extends ResultSummary {
  questions: AttemptQuestion[]
  answers: Answers
  marks: QuestionMark[]
  /** Everything the student did, oldest first. */
  events: AttemptEvent[]
}

/* What a student receives: no correct options, no solution, no hidden test cases. */

export type StudentQuestion =
  | { id: string; type: 'mcq'; prompt: string; marks: number; options: string[]; multiple: boolean }
  | {
      id: string
      type: 'coding'
      prompt: string
      marks: number
      languages: LanguageId[]
      samples: { input: string; expected: string }[]
    }

export interface StudentTest {
  id: string
  title: string
  durationMinutes: number
  questionCount: number
  /** How many of the questions are coding questions (the rest are multiple choice). */
  codingCount: number
  maxScore: number
  state: 'new' | 'in_progress' | 'submitted'
}

export interface StudentAttempt {
  testId: string
  title: string
  submitted: boolean
  secondsLeft: number
  questions: StudentQuestion[]
  answers: Answers
}

export interface SampleRun {
  input: string
  expected: string
  output: string
  error: string
  passed: boolean
}
