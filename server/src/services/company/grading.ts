import type { Logger } from 'pino'

import type { Answer, Attempt, Question, QuestionResult } from '../../types/company.js'
import type { ExecutionService } from '../execution/executionService.js'
import type { CompanyStore } from './companyStore.js'

/** Answers are still accepted this long after the deadline, to cover a slow connection. */
export const GRACE_MS = 30_000

/** Output matches when it differs only in line endings or trailing spaces and blank lines. */
export function sameOutput(actual: string, expected: string): boolean {
  const tidy = (s: string) =>
    s
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((line) => line.trimEnd())
      .join('\n')
      .replace(/\n+$/, '')
  return tidy(actual) === tidy(expected)
}

/**
 * Marks submitted attempts. MCQs need an exact set of choices; coding marks are
 * in proportion to the test cases passed. Attempts are graded one at a time so
 * they do not crowd the execution service.
 */
export function createGrader(store: CompanyStore, execution: ExecutionService, logger: Logger) {
  let queue: Promise<unknown> = Promise.resolve()

  async function gradeQuestion(attempt: Attempt, question: Question, answer: Answer | undefined): Promise<QuestionResult> {
    const graded = (awarded: number): QuestionResult => ({ questionId: question.id, status: 'graded', awarded })

    if (question.type === 'mcq') {
      const selected = new Set(answer?.selected ?? [])
      const right = selected.size === question.correct.length && question.correct.every((i) => selected.has(i))
      return graded(right ? question.marks : 0)
    }

    const { code, language } = answer ?? {}
    if (!code?.trim() || !language || !question.languages.includes(language)) return graded(0)

    const cases: NonNullable<QuestionResult['cases']> = []
    for (const testCase of question.testCases) {
      const result = await execution.run(
        { language, code, stdin: testCase.input },
        { requestId: `grade-${attempt.id}`, clientKey: 'grader' },
      )
      if (result.status === 'system_error') throw new Error('The code could not be run')
      const passed = result.status === 'success' && sameOutput(result.stdout, testCase.expected)
      const outcome = passed ? 'passed' : result.status === 'success' ? 'wrong_output' : result.status
      cases.push({ passed, hidden: testCase.hidden, outcome })
    }
    const share = cases.filter((c) => c.passed).length / cases.length
    return { ...graded(Math.round(question.marks * share * 100) / 100), cases }
  }

  async function grade(attemptId: string): Promise<void> {
    const attempt = store.read().attempts.find((a) => a.id === attemptId)
    if (!attempt) return
    const results: QuestionResult[] = []
    for (const question of attempt.questions) {
      try {
        results.push(await gradeQuestion(attempt, question, attempt.answers[question.id]))
      } catch (error) {
        logger.warn({ attemptId, questionId: question.id, err: error instanceof Error ? error.name : 'unknown' }, 'grading.failed')
        results.push({ questionId: question.id, status: 'pending', awarded: 0 })
      }
    }
    store.update(() => {
      attempt.results = results
      attempt.grading = results.some((r) => r.status === 'pending') ? 'pending' : 'done'
    })
  }

  const enqueue = (attemptId: string) => {
    queue = queue.then(() => grade(attemptId)).catch((err) => logger.error({ err, attemptId }, 'grading.crashed'))
  }

  /** Closes an attempt with whatever answers it holds. */
  function submit(attempt: Attempt, submittedAt: string): void {
    if (attempt.submittedAt) return
    store.update(() => {
      attempt.submittedAt = submittedAt
      attempt.grading = 'grading'
    })
    enqueue(attempt.id)
  }

  return {
    submit,
    regrade(attempt: Attempt) {
      store.update(() => {
        attempt.grading = 'grading'
      })
      enqueue(attempt.id)
    },
    /** Submits attempts whose time ran out while the student was away. */
    closeExpired() {
      const now = Date.now()
      for (const attempt of store.read().attempts) {
        if (!attempt.submittedAt && Date.parse(attempt.deadline) + GRACE_MS < now) submit(attempt, attempt.deadline)
      }
    },
    /** Resolves when everything queued so far has been graded. */
    idle: () => queue,
  }
}

export type Grader = ReturnType<typeof createGrader>
