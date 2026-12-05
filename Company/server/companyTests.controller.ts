import { randomUUID } from 'node:crypto'

import type { Request, Response } from 'express'

import { AppError } from '../../Shared/server/lib/errors.js'
import type { ExecutionService } from '../../Shared/server/services/execution/executionService.js'
import type { Grader } from '../../Shared/server/services/tests/grading.js'
import type { TestStore } from '../../Shared/server/services/tests/testStore.js'
import { assignedEmailsOf } from '../../Shared/server/services/tests/access.js'
import { problemsOf, stateOf, verifyQuestion } from '../../Shared/server/services/tests/verification.js'
import { testInputSchema, type Attempt, type Test, type TestInput } from '../../Shared/server/types/tests.js'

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

/**
 * Emails a sign-in link that opens the student's tests.
 * Resolves to null when sent, or to the reason it could not be sent.
 */
export type SendInvite = (email: string) => Promise<string | null>

/** Admins see every test; a company sees only the tests it wrote, and their results. */
const ownedBy = (req: Request, ownerEmail: string | undefined) =>
  req.staff?.role === 'admin' || (ownerEmail !== undefined && ownerEmail === req.staff?.email)

const GRADING_LABEL: Record<Attempt['grading'], string> = {
  not_submitted: 'In progress',
  grading: 'Grading',
  done: 'Graded',
  pending: 'Needs regrade (some code could not be run)',
}

/** Spreadsheets run cells starting with these as formulas; a leading quote keeps them as text. */
const csvCell = (value: string | number | null | undefined) => {
  let text = value === null || value === undefined ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

/** The staff's tests, their questions and their students' results. */
export function createCompanyTestsController(
  store: TestStore,
  grader: Grader,
  execution: ExecutionService,
  sendInvite: SendInvite | null = null,
) {
  // Someone else's test reads as missing, so its existence is not revealed.
  const findTest = (req: Request): Test => {
    const test = store.read().tests.find((t) => t.id === req.params.id)
    if (!test || !ownedBy(req, test.ownerEmail)) throw new AppError(404, 'NOT_FOUND', 'That test does not exist.')
    return test
  }
  const visibleAttempts = (req: Request) => store.read().attempts.filter((a) => ownedBy(req, a.ownerEmail))
  const findAttempt = (req: Request): Attempt => {
    const attempt = visibleAttempts(req).find((a) => a.id === req.params.id)
    if (!attempt) throw new AppError(404, 'NOT_FOUND', 'That result does not exist.')
    return attempt
  }
  /** A test as the admin sees it: with each coding question's verification state. */
  const detail = (test: Test) => ({
    test: { ...test, assignedEmails: assignedEmailsOf(test), invitations: test.invitations ?? {} },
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
    listTests(req: Request, res: Response) {
      const { tests, attempts } = store.read()
      res.json({
        tests: tests.filter((t) => ownedBy(req, t.ownerEmail)).map((t) => ({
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
      const test: Test = {
        ...input,
        id: randomUUID(),
        published: false,
        createdAt: now,
        updatedAt: now,
        verifications: {},
        ownerEmail: req.staff!.email,
      }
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

    /**
     * Emails each assigned student a sign-in link to their tests. Only for a published
     * test with assigned emails: an open test has no list of people to invite.
     */
    async invite(req: Request, res: Response) {
      const test = findTest(req)
      if (!sendInvite) throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Email is not configured on this server.')
      if (!test.published) throw new AppError(409, 'CONFLICT', 'Publish the test before inviting students.')
      const requested = (req.body as { emails?: unknown } | undefined)?.emails
      const assigned = assignedEmailsOf(test)
      if (assigned.length === 0) {
        throw new AppError(400, 'INVALID_REQUEST', 'This test is open to every student. Assign emails to send invitations.')
      }
      // Optionally only some of them, e.g. the ones not invited yet.
      const emails = Array.isArray(requested)
        ? assigned.filter((e) => requested.some((r) => typeof r === 'string' && r.trim().toLowerCase() === e))
        : assigned

      const sent: string[] = []
      const failed: { email: string; reason: string }[] = []
      // One at a time: the email provider limits how fast messages may be sent.
      for (const email of emails) {
        const reason = await sendInvite(email).catch(() => 'Could not reach the email service.')
        if (reason) failed.push({ email, reason })
        else sent.push(email)
      }
      const at = new Date().toISOString()
      store.update(() => {
        test.invitations ??= {}
        for (const email of sent) test.invitations[email] = at
      })
      res.json({ ...detail(test), sent, failed })
    },

    listResults(req: Request, res: Response) {
      grader.closeExpired()
      const attempts = visibleAttempts(req).sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      res.json({ results: attempts.map(summary) })
    },

    /** The same results as a spreadsheet, one row per attempt. */
    exportResults(req: Request, res: Response) {
      grader.closeExpired()
      const attempts = visibleAttempts(req).sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      const header = ['Student', 'Email', 'Test', 'Started', 'Submitted', 'Score', 'Out of', 'Percent', 'Status']
      const rows = attempts.map((a) => {
        const s = summary(a)
        const percent = s.maxScore > 0 ? Math.round((s.score / s.maxScore) * 1000) / 10 : ''
        return [s.student.name, s.student.email, s.testTitle, s.startedAt, s.submittedAt, s.score, s.maxScore, percent, GRADING_LABEL[a.grading]]
      })
      const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')
      const day = new Date().toISOString().slice(0, 10)
      res.setHeader('Content-Type', 'text/csv; charset=utf-8')
      res.setHeader('Content-Disposition', `attachment; filename="test-results-${day}.csv"`)
      // A byte-order mark so Excel reads names with accents correctly.
      res.send(`﻿${csv}\r\n`)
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
