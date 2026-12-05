import { createHash } from 'node:crypto'

import type { Attempt, AttemptEvent } from '../../types/tests.js'

/**
 * Where a test coding answer's recorded activity is stored: a short, path-safe id
 * (the activity store accepts [A-Za-z0-9-]{1,64}) that is the same for every save.
 */
export function testActivityId(attemptId: string, questionId: string): string {
  return `test-${createHash('sha256').update(`${attemptId}:${questionId}`).digest('hex').slice(0, 40)}`
}

/** A coding answer from a test, in the shape the admin's code and heatmap pages use. */
export interface TestCodeAnswer {
  id: string
  title: string
  language: string
  submittedAt: string | null
  code: string
  hasActivity: boolean
}

/** One test attempt as the admin's candidate pages show it. */
export interface CandidateTest {
  attemptId: string
  testId: string
  title: string
  state: 'in_progress' | 'submitted'
  startedAt: string
  deadline: string
  submittedAt: string | null
  grading: Attempt['grading']
  score: number
  maxScore: number
  /** Questions with a saved answer. */
  answered: number
  questionCount: number
  lastActivityAt: string
  events: AttemptEvent[]
}

export interface StudentTests {
  userId: string
  name: string
  email: string
  tests: CandidateTest[]
  /** Code written for the tests' coding questions, newest first. */
  codeAnswers: TestCodeAnswer[]
}

export function toCandidateTest(attempt: Attempt): CandidateTest {
  const events = attempt.events ?? []
  const answered = attempt.questions.filter((q) => {
    const answer = attempt.answers[q.id]
    return (answer?.selected?.length ?? 0) > 0 || Boolean(answer?.code?.trim())
  }).length
  return {
    attemptId: attempt.id,
    testId: attempt.testId,
    title: attempt.testTitle,
    state: attempt.submittedAt ? 'submitted' : 'in_progress',
    startedAt: attempt.startedAt,
    deadline: attempt.deadline,
    submittedAt: attempt.submittedAt,
    grading: attempt.grading,
    score: Math.round(attempt.results.reduce((sum, r) => sum + r.awarded, 0) * 100) / 100,
    maxScore: attempt.questions.reduce((sum, q) => sum + q.marks, 0),
    answered,
    questionCount: attempt.questions.length,
    lastActivityAt: events.at(-1)?.at ?? attempt.submittedAt ?? attempt.startedAt,
    events,
  }
}

/** The coding answers of one attempt (questions with code written). */
export function codeAnswersOf(attempt: Attempt, hasActivity: (id: string) => boolean): TestCodeAnswer[] {
  return attempt.questions.flatMap((question, index) => {
    const answer = attempt.answers[question.id]
    if (question.type !== 'coding' || !answer?.code?.trim() || !answer.language) return []
    const id = testActivityId(attempt.id, question.id)
    return [
      {
        id,
        title: `${attempt.testTitle} · Q${index + 1}`,
        language: answer.language,
        submittedAt: attempt.submittedAt,
        code: answer.code,
        hasActivity: hasActivity(id),
      },
    ]
  })
}

/** Every student's attempts, keyed by lowercase sign-in email (the identity shared with code submissions). */
export function testsByEmail(
  attempts: Attempt[],
  hasActivity: (id: string) => boolean = () => false,
): Map<string, StudentTests> {
  const byEmail = new Map<string, StudentTests>()
  for (const attempt of attempts) {
    const email = attempt.student.email.trim().toLowerCase()
    if (!email) continue
    let entry = byEmail.get(email)
    if (!entry) {
      entry = { userId: attempt.student.id, name: attempt.student.name, email, tests: [], codeAnswers: [] }
      byEmail.set(email, entry)
    }
    entry.tests.push(toCandidateTest(attempt))
    entry.codeAnswers.push(...codeAnswersOf(attempt, hasActivity))
  }
  for (const entry of byEmail.values()) {
    entry.tests.sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    entry.codeAnswers.sort((a, b) => String(b.submittedAt ?? '').localeCompare(String(a.submittedAt ?? '')))
  }
  return byEmail
}
