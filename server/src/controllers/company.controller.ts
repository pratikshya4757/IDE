import { randomUUID } from 'node:crypto'

import type { Request, Response } from 'express'

import { AppError } from '../lib/errors.js'
import type { CompanyStore } from '../services/company/companyStore.js'
import type { Grader } from '../services/company/grading.js'
import { testInputSchema, type Attempt, type Test, type TestInput } from '../types/company.js'

export function maxScore(questions: TestInput['questions']): number {
  return questions.reduce((sum, q) => sum + q.marks, 0)
}

function score(attempt: Attempt): number {
  return Math.round(attempt.results.reduce((sum, r) => sum + r.awarded, 0) * 100) / 100
}

function parseTest(body: unknown): TestInput {
  const parsed = testInputSchema.safeParse(body)
  if (parsed.success) return parsed.data
  const issue = parsed.error.issues[0]!
  const [field, index] = issue.path
  const where = field === 'questions' && typeof index === 'number' ? `Question ${index + 1}: ` : ''
  throw new AppError(400, 'INVALID_REQUEST', `${where}${issue.message}`)
}

/** The signed-in company's tests and their results. */
export function createCompanyController(store: CompanyStore, grader: Grader) {
  const findTest = (req: Request): Test => {
    const test = store.read().tests.find((t) => t.id === req.params.id)
    if (!test) throw new AppError(404, 'NOT_FOUND', 'That test does not exist.')
    return test
  }
  const findAttempt = (req: Request): Attempt => {
    const attempt = store.read().attempts.find((a) => a.id === req.params.id)
    if (!attempt) throw new AppError(404, 'NOT_FOUND', 'That result does not exist.')
    return attempt
  }
  const summary = (a: Attempt) => ({
    id: a.id,
    testId: a.testId,
    testTitle: a.testTitle,
    student: { name: a.student.name, email: a.student.email },
    startedAt: a.startedAt,
    submittedAt: a.submittedAt,
    grading: a.grading,
    score: score(a),
    maxScore: maxScore(a.questions),
  })

  return {
    listTests(_req: Request, res: Response) {
      const { tests, attempts } = store.read()
      res.json({
        tests: tests.map((t) => ({
          id: t.id,
          title: t.title,
          durationMinutes: t.durationMinutes,
          published: t.published,
          questionCount: t.questions.length,
          maxScore: maxScore(t.questions),
          attemptCount: attempts.filter((a) => a.testId === t.id).length,
        })),
      })
    },
    getTest(req: Request, res: Response) {
      res.json({ test: findTest(req) })
    },
    createTest(req: Request, res: Response) {
      const input = parseTest(req.body)
      const now = new Date().toISOString()
      const test: Test = { ...input, id: randomUUID(), published: false, createdAt: now, updatedAt: now }
      store.update((data) => data.tests.push(test))
      res.status(201).json({ test })
    },
    updateTest(req: Request, res: Response) {
      const test = findTest(req)
      const input = parseTest(req.body)
      store.update(() => Object.assign(test, input, { updatedAt: new Date().toISOString() }))
      res.json({ test })
    },
    setPublished(req: Request, res: Response) {
      const test = findTest(req)
      const published = (req.body as { published?: unknown } | undefined)?.published
      if (typeof published !== 'boolean') throw new AppError(400, 'INVALID_REQUEST', 'published must be true or false.')
      store.update(() => {
        test.published = published
      })
      res.json({ test })
    },
    /** Results already collected are kept: each attempt holds its own copy of the questions. */
    deleteTest(req: Request, res: Response) {
      const test = findTest(req)
      store.update((data) => {
        data.tests = data.tests.filter((t) => t !== test)
      })
      res.json({ deleted: true })
    },
    listResults(_req: Request, res: Response) {
      grader.closeExpired()
      const attempts = [...store.read().attempts].sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      res.json({ results: attempts.map(summary) })
    },
    getResult(req: Request, res: Response) {
      grader.closeExpired()
      const attempt = findAttempt(req)
      res.json({
        result: { ...summary(attempt), questions: attempt.questions, answers: attempt.answers, marks: attempt.results },
      })
    },
    regrade(req: Request, res: Response) {
      const attempt = findAttempt(req)
      if (!attempt.submittedAt) throw new AppError(409, 'CONFLICT', 'This attempt has not been submitted yet.')
      grader.regrade(attempt)
      res.json({ result: summary(attempt) })
    },
  }
}
