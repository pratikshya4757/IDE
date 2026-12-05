import type { Attempt, AttemptEvent } from '../../types/tests.js'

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

/** Every student's attempts, keyed by lowercase sign-in email (the identity shared with code submissions). */
export function testsByEmail(attempts: Attempt[]): Map<string, StudentTests> {
  const byEmail = new Map<string, StudentTests>()
  for (const attempt of attempts) {
    const email = attempt.student.email.trim().toLowerCase()
    if (!email) continue
    let entry = byEmail.get(email)
    if (!entry) {
      entry = { userId: attempt.student.id, name: attempt.student.name, email, tests: [] }
      byEmail.set(email, entry)
    }
    entry.tests.push(toCandidateTest(attempt))
  }
  for (const entry of byEmail.values()) entry.tests.sort((a, b) => b.startedAt.localeCompare(a.startedAt))
  return byEmail
}
