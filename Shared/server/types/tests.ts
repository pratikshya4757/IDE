import { z } from 'zod'

import { LANGUAGES, type Language } from './execution.js'

/** Tests the admin writes, and students' attempts at them. */

const MAX_CASE_BYTES = 8 * 1024
const MAX_SOLUTION_BYTES = 64 * 1024

const caseText = z.string().max(MAX_CASE_BYTES, { error: 'Test case input and output are limited to 8 KB each.' })

const common = {
  id: z.string().regex(/^[A-Za-z0-9-]{1,64}$/),
  prompt: z.string().trim().min(1, { error: 'Write the question.' }).max(8000),
  marks: z.number({ error: 'Marks must be a number.' }).int().min(1, { error: 'Marks must be at least 1.' }).max(1000),
}

const mcqSchema = z
  .strictObject({
    ...common,
    type: z.literal('mcq'),
    options: z
      .array(z.string().trim().min(1, { error: 'Options cannot be empty.' }).max(1000))
      .min(2, { error: 'Add at least two options.' })
      .max(8, { error: 'At most 8 options.' }),
    /** Indexes into `options`. */
    correct: z.array(z.number().int().min(0).max(7)).min(1, { error: 'Mark the correct answer.' }).max(8),
  })
  .refine((q) => q.correct.every((i) => i < q.options.length) && new Set(q.correct).size === q.correct.length, {
    error: 'The correct answers must be among the options.',
  })

const codingSchema = z.strictObject({
  ...common,
  type: z.literal('coding'),
  languages: z.array(z.enum(LANGUAGES)).min(1, { error: 'Allow at least one language.' }),
  /** The admin's optimal solution. It is never sent to students; it proves the test cases are right. */
  solution: z.strictObject({
    language: z.enum(LANGUAGES),
    code: z.string().refine((s) => Buffer.byteLength(s, 'utf8') <= MAX_SOLUTION_BYTES, { error: 'The solution is too large.' }),
  }),
  /** `expected` may be left blank and filled from the solution when verifying. */
  testCases: z
    .array(z.strictObject({ input: caseText, expected: caseText, hidden: z.boolean() }))
    .min(1, { error: 'Add at least one test case.' })
    .max(20, { error: 'At most 20 test cases.' }),
})

export const testInputSchema = z.strictObject({
  title: z.string().trim().min(1, { error: 'Give the test a title.' }).max(200),
  durationMinutes: z
    .number({ error: 'Duration must be a number.' })
    .int()
    .min(1, { error: 'Duration must be at least 1 minute.' })
    .max(600, { error: 'Duration is limited to 600 minutes.' }),
  /**
   * Who may take the test, by sign-in email. Empty: every signed-in student.
   * Normalized to lowercase without duplicates.
   */
  assignedEmails: z
    .array(
      z
        .string()
        .trim()
        .toLowerCase()
        .pipe(z.email({ error: 'Assigned candidates must be valid email addresses.' })),
    )
    .max(1000, { error: 'At most 1000 assigned candidates.' })
    .default([])
    .transform((emails) => [...new Set(emails)]),
  questions: z
    .array(z.discriminatedUnion('type', [mcqSchema, codingSchema]))
    .min(1, { error: 'Add at least one question.' })
    .max(50, { error: 'At most 50 questions.' })
    .refine((qs) => new Set(qs.map((q) => q.id)).size === qs.length, { error: 'Question ids must be unique.' }),
})

export type TestInput = z.infer<typeof testInputSchema>
export type Question = TestInput['questions'][number]
export type CodingQuestion = Extract<Question, { type: 'coding' }>

/** What a student attempt keeps of a question: never the solution. */
export type AttemptQuestion = Exclude<Question, { type: 'coding' }> | Omit<CodingQuestion, 'solution'>

export interface CaseVerification {
  passed: boolean
  /** `passed`, `wrong_output`, or the execution status (`timeout`, `runtime_error`, ...). */
  outcome: string
  /** What the solution printed (or its error), for the admin to compare. */
  actual: string
  timeMs: number | null
}

/** The result of running the solution on a coding question's test cases. */
export interface Verification {
  /** Which solution and test cases it covers; a different one means the result is out of date. */
  fingerprint: string
  passed: boolean
  ranAt: string
  cases: CaseVerification[]
}

export interface Test extends TestInput {
  id: string
  published: boolean
  createdAt: string
  updatedAt: string
  verifications: Record<string, Verification>
  /** The staff account that wrote it. Missing on tests made before accounts: only admins see those. */
  ownerEmail?: string
  /** When each assigned email was last sent an invitation. */
  invitations?: Record<string, string>
}

export function answersSchema(maxCodeBytes: number) {
  return z.record(
    z.string(),
    z.strictObject({
      selected: z.array(z.number().int().min(0).max(7)).max(8).optional(),
      language: z.enum(LANGUAGES).optional(),
      code: z
        .string()
        .refine((s) => Buffer.byteLength(s, 'utf8') <= maxCodeBytes, { error: 'Source code is too large.' })
        .optional(),
    }),
  )
}

export interface Answer {
  selected?: number[]
  language?: Language
  code?: string
}

export interface QuestionResult {
  questionId: string
  /** `pending`: the code could not be run, so no marks have been decided. */
  status: 'graded' | 'pending'
  awarded: number
  cases?: { passed: boolean; hidden: boolean; outcome: string }[]
}

export type AttemptEventType = 'started' | 'answered' | 'ran' | 'submitted' | 'auto_submitted' | 'graded'

/** One thing a student did during an attempt, for the admin's activity log. */
export interface AttemptEvent {
  at: string
  type: AttemptEventType
  questionId?: string
  /** Plain-language note, e.g. "Question 2 (coding): python, 14 lines". */
  detail: string
}

export interface Attempt {
  id: string
  testId: string
  testTitle: string
  /** Copied from the test, so its owner keeps the results even if the test is deleted. */
  ownerEmail?: string
  durationMinutes: number
  /** Copied when the attempt starts, so later edits do not change what was asked or marked. */
  questions: AttemptQuestion[]
  student: { id: string; name: string; email: string }
  startedAt: string
  deadline: string
  submittedAt: string | null
  answers: Record<string, Answer>
  grading: 'not_submitted' | 'grading' | 'done' | 'pending'
  results: QuestionResult[]
  /** What the student did, oldest first. Absent on attempts saved before the log existed. */
  events?: AttemptEvent[]
}
