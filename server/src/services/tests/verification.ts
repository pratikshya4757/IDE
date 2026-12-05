import { createHash } from 'node:crypto'

import type { CaseVerification, CodingQuestion, Question, Test, Verification } from '../../types/tests.js'
import type { ExecutionService } from '../execution/executionService.js'
import { sameOutput } from './grading.js'

/** Identifies the solution and test cases a verification covers. Hiding a case does not change it. */
export function fingerprint(question: CodingQuestion): string {
  const { solution, testCases } = question
  const body = JSON.stringify([solution.language, solution.code, testCases.map((c) => [c.input, c.expected])])
  return createHash('sha256').update(body).digest('hex')
}

export type QuestionState = 'ok' | 'verified' | 'failed' | 'unverified'

/** MCQs need nothing more. A coding question counts only while its latest solution run matches what is saved. */
export function stateOf(test: Test, question: Question): QuestionState {
  if (question.type === 'mcq') return 'ok'
  const verification = test.verifications[question.id]
  if (!verification || verification.fingerprint !== fingerprint(question)) return 'unverified'
  return verification.passed ? 'verified' : 'failed'
}

/** Why a test cannot be opened to students yet; empty when it can. */
export function problemsOf(test: Test): string[] {
  const problems: string[] = []
  test.questions.forEach((question, index) => {
    const state = stateOf(test, question)
    if (state === 'unverified' || state === 'failed') {
      problems.push(`Question ${index + 1}: ${state === 'failed' ? 'the solution fails its test cases' : 'verify the solution against the test cases'}.`)
    }
  })
  return problems
}

const SHOWN_OUTPUT = 4000

/**
 * Runs the admin's optimal solution on every test case. With `fillBlank`, a case with no
 * expected output takes the solution's output (when the solution ran). Returns whether
 * every case matched.
 */
export async function verifyQuestion(
  execution: ExecutionService,
  question: CodingQuestion,
  options: { fillBlank: boolean; requestId: string },
): Promise<Verification> {
  const cases: CaseVerification[] = []
  for (const testCase of question.testCases) {
    const result = await execution.run(
      { language: question.solution.language, code: question.solution.code, stdin: testCase.input },
      { requestId: options.requestId, clientKey: 'admin' },
    )
    if (result.status === 'system_error') throw new Error('The solution could not be run')
    const ran = result.status === 'success'
    if (ran && options.fillBlank && testCase.expected === '') testCase.expected = result.stdout.replace(/\s+$/, '')
    const passed = ran && sameOutput(result.stdout, testCase.expected)
    cases.push({
      passed,
      outcome: passed ? 'passed' : ran ? 'wrong_output' : result.status,
      actual: (ran ? result.stdout : result.stderr || result.message || result.status).slice(0, SHOWN_OUTPUT),
      timeMs: result.executionTimeMs,
    })
  }
  return {
    fingerprint: fingerprint(question),
    passed: cases.every((c) => c.passed),
    ranAt: new Date().toISOString(),
    cases,
  }
}
