/** Mirrors `server/src/types/company.ts` and the company and test APIs. */

import type { LanguageId } from '@/config/languages'

export interface TestCase {
  input: string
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
  testCases: TestCase[]
}

export type Question = McqQuestion | CodingQuestion

export interface TestDraft {
  title: string
  durationMinutes: number
  questions: Question[]
}

export interface CompanyTest extends TestDraft {
  id: string
  published: boolean
}

export interface TestSummary {
  id: string
  title: string
  durationMinutes: number
  published: boolean
  questionCount: number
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
  questions: Question[]
  answers: Answers
  marks: QuestionMark[]
}

/* What a student receives: no correct options, no hidden test cases. */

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
