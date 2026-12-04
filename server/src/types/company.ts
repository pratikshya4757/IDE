import { z } from 'zod'

import { LANGUAGES, type Language } from './execution.js'

/** Tests written in the company dashboard, and students' attempts at them. */

const MAX_CASE_BYTES = 8 * 1024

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
  questions: z
    .array(z.discriminatedUnion('type', [mcqSchema, codingSchema]))
    .min(1, { error: 'Add at least one question.' })
    .max(50, { error: 'At most 50 questions.' })
    .refine((qs) => new Set(qs.map((q) => q.id)).size === qs.length, { error: 'Question ids must be unique.' }),
})

export type TestInput = z.infer<typeof testInputSchema>
export type Question = TestInput['questions'][number]

export interface Test extends TestInput {
  id: string
  published: boolean
  createdAt: string
  updatedAt: string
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

export interface Attempt {
  id: string
  testId: string
  testTitle: string
  durationMinutes: number
  /** Copied when the attempt starts, so later edits do not change what was asked or marked. */
  questions: Question[]
  student: { id: string; name: string; email: string }
  startedAt: string
  deadline: string
  submittedAt: string | null
  answers: Record<string, Answer>
  grading: 'not_submitted' | 'grading' | 'done' | 'pending'
  results: QuestionResult[]
}
