import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'

import { ActivityLog } from '@shared/tests/TestActivity'
import { CARD, errorText, scoreLabel } from '@shared/tests/ui'
import { Button } from '@shared/ui/button'
import { LANGUAGES } from '@shared/config/languages'
import { cn } from '@shared/lib/utils'
import type { Answer, AttemptQuestion, QuestionMark, ResultDetail } from '@shared/types/tests'

/** One attempt in full. Only the admin portal passes `regrade`. */
export function ResultDetailView({
  basePath,
  load: fetchResult,
  regrade: regradeResult,
  refreshKey,
  extras,
}: {
  basePath: string
  load: (id: string) => Promise<ResultDetail>
  regrade?: (id: string) => Promise<void>
  /** Changes when the attempt may have changed (live test activity): the result reloads. */
  refreshKey?: number
  /**
   * Extra parts only some portals show. The admin portal uses them for heatmaps:
   *   top      → under the activity log (the whole-test heatmap)
   *   question → under each answer (the "Show heatmap" button for coding answers)
   * The company portal passes nothing, so companies never see heatmaps.
   */
  extras?: {
    top?: (result: ResultDetail) => ReactNode
    question?: (result: ResultDetail, question: AttemptQuestion) => ReactNode
  }
}) {
  const { id = '' } = useParams()
  const [result, setResult] = useState<ResultDetail | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    fetchResult(id).then(setResult, (e) => setError(errorText(e)))
  }, [id, fetchResult])
  // Reloaded on live activity, so answers appear while the student is still working.
  useEffect(load, [load, refreshKey])

  // Grading runs in the background; check again until it is done.
  useEffect(() => {
    if (result?.grading !== 'grading') return
    const timer = setTimeout(load, 2000)
    return () => clearTimeout(timer)
  }, [result, load])

  if (!result) return <p className="text-xs text-muted-foreground">{error ?? 'Loading…'}</p>

  const regrade = () => regradeResult?.(result.id).then(load, (e) => setError(errorText(e)))

  return (
    <>
      <Link to={basePath} className="text-xs text-primary hover:underline">
        ← All results
      </Link>
      <div className={cn(CARD, 'flex flex-wrap items-center gap-3')}>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold">{result.student.name}</h2>
          <p className="text-xs text-muted-foreground">
            {result.student.email} · {result.testTitle}
          </p>
        </div>
        <span className="text-lg font-bold">{scoreLabel(result)}</span>
        {regradeResult && result.submittedAt && result.grading !== 'grading' && (
          <Button variant="outline" onClick={() => void regrade()}>
            Grade again
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      {result.events && (
        <section className={cn(CARD, 'space-y-2')} aria-label="Activity">
          <h3 className="text-sm font-semibold">Activity</h3>
          <ActivityLog events={result.events} className="max-h-72 overflow-y-auto" />
        </section>
      )}
      {extras?.top?.(result)}
      {result.questions.map((question, index) => (
        <QuestionResultCard
          key={question.id}
          number={index + 1}
          question={question}
          answer={result.answers[question.id]}
          mark={result.marks.find((m) => m.questionId === question.id)}
          extra={extras?.question?.(result, question)}
        />
      ))}
    </>
  )
}

function QuestionResultCard({
  number,
  question,
  answer,
  mark,
  extra,
}: {
  extra?: ReactNode
  number: number
  question: AttemptQuestion
  answer: Answer | undefined
  mark: QuestionMark | undefined
}) {
  const awarded = !mark ? '—' : mark.status === 'pending' ? 'not graded' : mark.awarded
  return (
    <section className={cn(CARD, 'space-y-2')}>
      <div className="flex items-start gap-3">
        <p className="flex-1 text-sm font-semibold whitespace-pre-wrap">
          {number}. {question.prompt}
        </p>
        <span className="shrink-0 text-xs font-bold">
          {awarded} / {question.marks}
        </span>
      </div>
      {question.type === 'mcq' ? (
        <ul className="space-y-1 text-xs">
          {question.options.map((option, i) => {
            const chosen = answer?.selected?.includes(i)
            const right = question.correct.includes(i)
            return (
              <li key={i} className={cn(right && 'font-semibold text-emerald-500', chosen && !right && 'text-destructive')}>
                {chosen ? '●' : '○'} {option}
                {right ? ' (correct)' : ''}
                {chosen ? ' (chosen)' : ''}
              </li>
            )
          })}
        </ul>
      ) : answer?.code ? (
        <>
          <p className="text-xs text-muted-foreground">{answer.language ? LANGUAGES[answer.language].label : ''}</p>
          <pre className="max-h-80 overflow-auto rounded-md border border-border bg-background p-3 font-mono text-xs">
            {answer.code}
          </pre>
          {mark?.cases && (
            <ul className="text-xs">
              {mark.cases.map((c, i) => (
                <li key={i} className={c.passed ? 'text-emerald-500' : 'text-destructive'}>
                  Test case {i + 1}
                  {c.hidden ? ' (hidden)' : ''}: {c.outcome.replace('_', ' ')}
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <p className="text-xs text-muted-foreground">No code written.</p>
      )}
      {extra}
    </section>
  )
}
