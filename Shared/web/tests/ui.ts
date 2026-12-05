/** Shared by the company dashboard and the student test pages. */

import type { ResultSummary } from '@shared/types/tests'

export const FIELD =
  'w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground outline-none placeholder:text-muted-foreground/60 focus:border-primary focus:ring-1 focus:ring-primary'

export const CARD = 'rounded-xl border border-border bg-card p-4 shadow-sm'

export function scoreLabel(result: ResultSummary): string {
  if (result.grading === 'not_submitted') return 'In progress'
  if (result.grading === 'grading') return 'Grading…'
  const score = `${result.score} / ${result.maxScore}`
  return result.grading === 'pending' ? `${score} (some code not graded)` : score
}

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
