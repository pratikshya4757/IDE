import { randomUUID } from 'node:crypto'

import type { Request, Response } from 'express'

import { AppError } from '../lib/errors.js'
import type { ExecutionService } from '../services/execution/executionService.js'
import type { Grader } from '../services/tests/grading.js'
import type { TestStore } from '../services/tests/testStore.js'
import { assignedEmailsOf } from '../services/tests/access.js'
import { problemsOf, stateOf, verifyQuestion } from '../services/tests/verification.js'
import { testInputSchema, type Attempt, type Test, type TestInput } from '../types/tests.js'

export function maxScore(questions: { marks: number }[]): number {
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

/** The admin's tests, their questions and every student's results. */
export function createAdminTestsController(store: TestStore, grader: Grader, execution: ExecutionService) {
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
  /** A test as the admin sees it: with each coding question's verification state. */
  const detail = (test: Test) => ({
    test: { ...test, assignedEmails: assignedEmailsOf(test) },
    states: Object.fromEntries(test.questions.map((q) => [q.id, stateOf(test, q)])),
    problems: problemsOf(test),
  })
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
    lastActivityAt: a.events?.at(-1)?.at ?? a.submittedAt ?? a.startedAt,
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
          /** 0: open to every signed-in student. */
          assignedCount: assignedEmailsOf(t).length,
          questionCount: t.questions.length,
          codingCount: t.questions.filter((q) => q.type === 'coding').length,
          unverifiedCount: problemsOf(t).length,
          maxScore: maxScore(t.questions),
          attemptCount: attempts.filter((a) => a.testId === t.id).length,
        })),
      })
    },

    getTest(req: Request, res: Response) {
      res.json(detail(findTest(req)))
    },

    /** Saved as a draft: students see nothing until it is published. */
    createTest(req: Request, res: Response) {
      const input = parseTest(req.body)
      const now = new Date().toISOString()
      const test: Test = { ...input, id: randomUUID(), published: false, createdAt: now, updatedAt: now, verifications: {} }
      store.update((data) => data.tests.push(test))
      res.status(201).json(detail(test))
    },

    /**
     * Changing a coding question's solution or test cases makes its earlier verification
     * out of date. A published test that is no longer fully verified goes back to a draft.
     */
    updateTest(req: Request, res: Response) {
      const test = findTest(req)
      const input = parseTest(req.body)
      let withdrawn = false
      store.update(() => {
        Object.assign(test, input, { updatedAt: new Date().toISOString() })
        const ids = new Set(test.questions.map((q) => q.id))
        for (const id of Object.keys(test.verifications)) if (!ids.has(id)) delete test.verifications[id]
        if (test.published && problemsOf(test).length > 0) {
          test.published = false
          withdrawn = true
        }
      })
      res.json({ ...detail(test), withdrawn })
    },

    /** Runs the optimal solution on the saved test cases. */
    async verify(req: Request, res: Response) {
      const test = findTest(req)
      const saved = test.questions.find((q) => q.id === req.params.questionId)
      if (saved?.type !== 'coding') throw new AppError(404, 'NOT_FOUND', 'That coding question does not exist.')
      if (!saved.solution.code.trim()) throw new AppError(400, 'INVALID_REQUEST', 'Add the optimal solution first.')
      const fillBlank = (req.body as { fillBlank?: unknown } | undefined)?.fillBlank === true

      // Work on a copy, so a failed run does not leave half-filled outputs behind.
      const working = structuredClone(saved)
      const verification = await verifyQuestion(execution, working, { fillBlank, requestId: req.requestId })
      store.update(() => {
        saved.testCases = working.testCases
        test.verifications[saved.id] = verification
        test.updatedAt = new Date().toISOString()
      })
      res.json({ ...detail(test), verification })
    },

    /** A test opens to students only once every coding question's solution passes its test cases. */
    setPublished(req: Request, res: Response) {
      const test = findTest(req)
      const published = (req.body as { published?: unknown } | undefined)?.published
      if (typeof published !== 'boolean') throw new AppError(400, 'INVALID_REQUEST', 'published must be true or false.')
      if (published) {
        const problems = problemsOf(test)
        if (problems.length > 0) throw new AppError(409, 'CONFLICT', `Cannot open this test yet. ${problems[0]}`)
      }
      store.update(() => {
        test.published = published
      })
      res.json(detail(test))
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
        result: {
          ...summary(attempt),
          questions: attempt.questions,
          answers: attempt.answers,
          marks: attempt.results,
          events: attempt.events ?? [],
        },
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
