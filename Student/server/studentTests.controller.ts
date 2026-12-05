import { randomUUID } from 'node:crypto'

import type { Request, Response } from 'express'

import { AppError } from '../../Shared/server/lib/errors.js'
import type { TestStore } from '../../Shared/server/services/tests/testStore.js'
import type { ActivityStore } from '../../Shared/server/services/activity/activityStore.js'
import { isAssignedTo } from '../../Shared/server/services/tests/access.js'
import { testActivityId } from '../../Shared/server/services/tests/candidateTests.js'
import { codingActivitySchema } from '../../Shared/server/types/activity.js'
import { changedQuestions, describeAnswer, logEvent, questionLabel } from '../../Shared/server/services/tests/attemptLog.js'
import { GRACE_MS, sameOutput, type Grader } from '../../Shared/server/services/tests/grading.js'
import type { ExecutionService } from '../../Shared/server/services/execution/executionService.js'
import { answersSchema, type Answer, type Attempt, type AttemptQuestion } from '../../Shared/server/types/tests.js'
import { maxScore } from '../../Company/server/companyTests.controller.js'

/** What a student is allowed to see: no correct options and no hidden test cases. */
function forStudent(question: AttemptQuestion) {
  const { id, type, prompt, marks } = question
  if (question.type === 'mcq') {
    return { id, type, prompt, marks, options: question.options, multiple: question.correct.length > 1 }
  }
  const samples = question.testCases.filter((c) => !c.hidden).map(({ input, expected }) => ({ input, expected }))
  return { id, type, prompt, marks, languages: question.languages, samples }
}

/** Students taking tests. Scores are never returned here; only the company sees them. */
export function createStudentTestsController(
  store: TestStore,
  grader: Grader,
  execution: ExecutionService,
  limits: { maxCodeBytes: number },
  /** Told after every recorded student action, so the admin portal can update live. */
  onActivity: (attempt: Attempt) => void = () => undefined,
  /** Keeps the editor activity recorded for each coding answer, for the admin's heatmaps. */
  activityStore?: ActivityStore,
) {
  /**
   * Editor activity sent with a save or submit (`{ activity: { [questionId]: CodingActivity } }`).
   * It comes from the browser and is evidence, not proof; bad data never costs the student their answers.
   */
  const saveActivity = async (attempt: Attempt, body: unknown) => {
    const activity = (body as { activity?: unknown } | undefined)?.activity
    if (!activityStore || typeof activity !== 'object' || activity === null) return
    for (const question of attempt.questions) {
      if (question.type !== 'coding') continue
      const recorded = (activity as Record<string, unknown>)[question.id]
      if (recorded === undefined) continue
      const parsed = codingActivitySchema.safeParse(recorded)
      if (!parsed.success) continue
      await activityStore.save(testActivityId(attempt.id, question.id), parsed.data).catch(() => undefined)
    }
  }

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
    const changed = changedQuestions(attempt.questions, attempt.answers, answers)
    store.update(() => {
      attempt.answers = answers
      for (const id of changed) {
        const question = attempt.questions.find((q) => q.id === id)!
        logEvent(attempt, {
          type: 'answered',
          questionId: id,
          detail: `${questionLabel(attempt, id)}: ${describeAnswer(question, answers[id])}`,
        })
      }
    })
    if (changed.length > 0) onActivity(attempt)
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
          // An attempt already started stays visible even if the assignment later changes.
          .filter((t) => (t.published && isAssignedTo(t, req.user!.email)) || mine.some((a) => a.testId === t.id))
          .map((t) => {
            const attempt = mine.find((a) => a.testId === t.id)
            return {
              id: t.id,
              title: t.title,
              durationMinutes: t.durationMinutes,
              questionCount: t.questions.length,
              codingCount: t.questions.filter((q) => q.type === 'coding').length,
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
        // Not assigned looks the same as not open, so a test's existence is not revealed.
        const test = store
          .read()
          .tests.find((t) => t.id === req.params.id && t.published && isAssignedTo(t, req.user!.email))
        if (!test) throw new AppError(404, 'NOT_FOUND', 'That test is not open.')
        const user = req.user!
        const name = (user.user_metadata?.full_name ?? user.user_metadata?.name) as string | undefined
        const now = Date.now()
        const created: Attempt = {
          id: randomUUID(),
          testId: test.id,
          testTitle: test.title,
          ...(test.ownerEmail ? { ownerEmail: test.ownerEmail } : {}),
          durationMinutes: test.durationMinutes,
          // The solution stays with the admin; an attempt never holds it.
          questions: structuredClone(test.questions).map((q) => {
            if (q.type !== 'coding') return q
            const { solution: _solution, ...rest } = q
            return rest
          }),
          student: { id: user.id, email: user.email ?? '', name: name || user.email?.split('@')[0] || 'Student' },
          startedAt: new Date(now).toISOString(),
          deadline: new Date(now + test.durationMinutes * 60_000).toISOString(),
          submittedAt: null,
          answers: {},
          grading: 'not_submitted',
          results: [],
        }
        logEvent(created, { type: 'started', detail: `Started the test (${test.durationMinutes} minutes)` })
        store.update((data) => data.attempts.push(created))
        attempt = created
        onActivity(created)
      }
      res.json({ attempt: view(attempt) })
    },

    async save(req: Request, res: Response) {
      const attempt = timedAttempt(req)
      saveAnswers(attempt, req.body)
      await saveActivity(attempt, req.body)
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
      const passed = cases.filter((c) => c.passed).length
      store.update(() =>
        logEvent(attempt, {
          type: 'ran',
          questionId: question.id,
          detail: `${questionLabel(attempt, question.id)}: ran ${allowed} code, ${passed} of ${cases.length} sample cases passed`,
        }),
      )
      onActivity(attempt)
      res.json({ cases })
    },

    async submit(req: Request, res: Response) {
      const attempt = openAttempt(req)
      // Too late: the answers last saved in time are the ones marked.
      if (onTime(attempt)) saveAnswers(attempt, req.body)
      // Activity is kept even when late: it records how the code was written, not what is marked.
      await saveActivity(attempt, req.body)
      grader.submit(attempt, new Date().toISOString())
      res.json({ submitted: true })
    },
  }
}
