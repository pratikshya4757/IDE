import { randomUUID } from 'node:crypto'

import type { Request, Response } from 'express'

import { AppError } from '../lib/errors.js'
import type { CompanyStore } from '../services/company/companyStore.js'
import { GRACE_MS, sameOutput, type Grader } from '../services/company/grading.js'
import type { ExecutionService } from '../services/execution/executionService.js'
import { answersSchema, type Answer, type Attempt, type Question } from '../types/company.js'
import { maxScore } from './company.controller.js'

/** What a student is allowed to see: no correct options and no hidden test cases. */
function forStudent(question: Question) {
  const { id, type, prompt, marks } = question
  if (question.type === 'mcq') {
    return { id, type, prompt, marks, options: question.options, multiple: question.correct.length > 1 }
  }
  const samples = question.testCases.filter((c) => !c.hidden).map(({ input, expected }) => ({ input, expected }))
  return { id, type, prompt, marks, languages: question.languages, samples }
}

/** Students taking tests. Scores are never returned here; only the company sees them. */
export function createTestController(
  store: CompanyStore,
  grader: Grader,
  execution: ExecutionService,
  limits: { maxCodeBytes: number },
) {
  const schema = answersSchema(limits.maxCodeBytes)

  const attemptOf = (req: Request) =>
    store.read().attempts.find((a) => a.testId === req.params.id && a.student.id === req.user!.id)

  const onTime = (attempt: Attempt) => Date.now() <= Date.parse(attempt.deadline) + GRACE_MS

  const openAttempt = (req: Request): Attempt => {
    const attempt = attemptOf(req)
    if (!attempt) throw new AppError(404, 'NOT_FOUND', 'Start the test first.')
    if (attempt.submittedAt) throw new AppError(409, 'CONFLICT', 'You have already submitted this test.')
    return attempt
  }

  const timedAttempt = (req: Request): Attempt => {
    const attempt = openAttempt(req)
    if (!onTime(attempt)) throw new AppError(409, 'CONFLICT', 'The time for this test is over.')
    return attempt
  }

  const saveAnswers = (attempt: Attempt, body: unknown) => {
    const parsed = schema.safeParse((body as { answers?: unknown } | undefined)?.answers)
    if (!parsed.success) throw new AppError(400, 'INVALID_REQUEST', parsed.error.issues[0]?.message ?? 'Invalid answers.')
    const answers: Record<string, Answer> = {}
    for (const question of attempt.questions) {
      const answer = parsed.data[question.id]
      if (answer) answers[question.id] = answer
    }
    store.update(() => {
      attempt.answers = answers
    })
  }

  const view = (attempt: Attempt) => ({
    testId: attempt.testId,
    title: attempt.testTitle,
    submitted: attempt.submittedAt !== null,
    // Sent as time left, so a wrong clock on the student's computer does not matter.
    secondsLeft: Math.max(0, Math.round((Date.parse(attempt.deadline) - Date.now()) / 1000)),
    questions: attempt.submittedAt ? [] : attempt.questions.map(forStudent),
    answers: attempt.submittedAt ? {} : attempt.answers,
  })

  return {
    list(req: Request, res: Response) {
      grader.closeExpired()
      const { tests, attempts } = store.read()
      const mine = attempts.filter((a) => a.student.id === req.user!.id)
      res.json({
        tests: tests
          .filter((t) => t.published || mine.some((a) => a.testId === t.id))
          .map((t) => {
            const attempt = mine.find((a) => a.testId === t.id)
            return {
              id: t.id,
              title: t.title,
              durationMinutes: t.durationMinutes,
              questionCount: t.questions.length,
              maxScore: maxScore(t.questions),
              state: !attempt ? 'new' : attempt.submittedAt ? 'submitted' : 'in_progress',
            }
          }),
      })
    },

    /** One attempt per student: starting again resumes it, with the same deadline. */
    start(req: Request, res: Response) {
      grader.closeExpired()
      let attempt = attemptOf(req)
      if (!attempt) {
        const test = store.read().tests.find((t) => t.id === req.params.id && t.published)
        if (!test) throw new AppError(404, 'NOT_FOUND', 'That test is not open.')
        const user = req.user!
        const name = (user.user_metadata?.full_name ?? user.user_metadata?.name) as string | undefined
        const now = Date.now()
        const created: Attempt = {
          id: randomUUID(),
          testId: test.id,
          testTitle: test.title,
          durationMinutes: test.durationMinutes,
          questions: structuredClone(test.questions),
          student: { id: user.id, email: user.email ?? '', name: name || user.email?.split('@')[0] || 'Student' },
          startedAt: new Date(now).toISOString(),
          deadline: new Date(now + test.durationMinutes * 60_000).toISOString(),
          submittedAt: null,
          answers: {},
          grading: 'not_submitted',
          results: [],
        }
        store.update((data) => data.attempts.push(created))
        attempt = created
      }
      res.json({ attempt: view(attempt) })
    },

    save(req: Request, res: Response) {
      saveAnswers(timedAttempt(req), req.body)
      res.json({ saved: true })
    },

    /** Runs the visible sample cases only. */
    async run(req: Request, res: Response) {
      const attempt = timedAttempt(req)
      const { questionId, language, code } = (req.body ?? {}) as Record<string, unknown>
      const question = attempt.questions.find((q) => q.id === questionId)
      const allowed = question?.type === 'coding' ? question.languages.find((l) => l === language) : undefined
      if (question?.type !== 'coding' || !allowed) throw new AppError(400, 'INVALID_REQUEST', 'Unknown question or language.')
      if (typeof code !== 'string' || !code.trim()) throw new AppError(400, 'INVALID_REQUEST', 'Source code is empty.')
      if (Buffer.byteLength(code, 'utf8') > limits.maxCodeBytes) {
        throw new AppError(413, 'PAYLOAD_TOO_LARGE', 'Source code is too large.')
      }
      const cases = []
      for (const sample of question.testCases.filter((c) => !c.hidden)) {
        const result = await execution.run(
          { language: allowed, code, stdin: sample.input },
          { requestId: req.requestId, clientKey: req.clientKey },
        )
        cases.push({
          input: sample.input,
          expected: sample.expected,
          output: result.stdout,
          error: result.status === 'success' ? '' : result.stderr || result.message || result.status,
          passed: result.status === 'success' && sameOutput(result.stdout, sample.expected),
        })
        if (result.status === 'compile_error') break
      }
      res.json({ cases })
    },

    submit(req: Request, res: Response) {
      const attempt = openAttempt(req)
      // Too late: the answers last saved in time are the ones marked.
      if (onTime(attempt)) saveAnswers(attempt, req.body)
      grader.submit(attempt, new Date().toISOString())
      res.json({ submitted: true })
    },
  }
}
