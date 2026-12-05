import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Eye, EyeOff, Plus, Trash2 } from 'lucide-react'

import { CARD, errorText } from '@shared/tests/ui'
import { usePortalBase } from '@shared/tests/portalPath'
import { Button } from '@shared/ui/button'
import { cn } from '@shared/lib/utils'
import { services } from '@/services'
import type { TestSummary } from '@shared/types/tests'

const REFRESH_MS = 5000

/** The admin's tests: write them, check their solutions, and decide which students can see. */
export function TestsView() {
  // "/company" or "/admin": this page is shown in both portals.
  const base = usePortalBase()
  const [tests, setTests] = useState<TestSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)

  const load = useCallback(
    () =>
      services.company.listTests().then(
        (list) => setTests(list),
        (e) => setError(errorText(e)),
      ),
    [],
  )
  useEffect(() => {
    void load()
    const timer = setInterval(load, REFRESH_MS)
    return () => clearInterval(timer)
  }, [load])

  const act = (work: Promise<unknown>) =>
    work.then(
      () => {
        setError(null)
        setConfirming(null)
        return load()
      },
      (e) => {
        setError(errorText(e))
        setConfirming(null)
      },
    )

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Tests</h2>
          <p className="text-xs text-muted-foreground">
            Write MCQ and coding questions for students. A coding question needs an optimal solution that passes its
            test cases before the test can be opened. Hiding or deleting a test keeps the results already collected.
          </p>
        </div>
        <Button asChild>
          <Link to={`${base}/tests/new`}>
            <Plus />
            New test
          </Link>
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      {tests?.length === 0 && <p className={CARD + ' text-xs text-muted-foreground'}>No tests yet. Create the first one.</p>}
      {tests?.map((test) => (
        <div key={test.id} className={CARD + ' flex flex-wrap items-center gap-3'}>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{test.title}</p>
            <p className="text-xs text-muted-foreground">
              {test.questionCount} questions ({test.codingCount} coding) · {test.maxScore} marks · {test.durationMinutes}{' '}
              min · {test.attemptCount} attempts ·{' '}
              {test.assignedCount === 0
                ? 'Every signed-in student'
                : `${test.assignedCount} assigned ${test.assignedCount === 1 ? 'candidate' : 'candidates'}`}
            </p>
            {test.unverifiedCount > 0 && (
              <p className="text-xs text-amber-500">
                {test.unverifiedCount} coding {test.unverifiedCount === 1 ? 'question needs' : 'questions need'} a passing
                solution check
              </p>
            )}
          </div>
          <span className={cn('text-xs font-semibold', test.published ? 'text-emerald-500' : 'text-muted-foreground')}>
            {test.published ? 'Open to students' : 'Draft / hidden'}
          </span>
          <Button variant="outline" asChild>
            <Link to={`${base}/tests/${test.id}`}>Edit</Link>
          </Button>
          <Button variant="outline" onClick={() => void act(services.company.setPublished(test.id, !test.published))}>
            {test.published ? <EyeOff /> : <Eye />}
            {test.published ? 'Hide' : 'Open'}
          </Button>
          <Button
            variant={confirming === test.id ? 'destructive' : 'ghost'}
            onClick={() =>
              confirming === test.id ? void act(services.company.deleteTest(test.id)) : setConfirming(test.id)
            }
          >
            <Trash2 />
            {confirming === test.id ? 'Click again to delete' : 'Delete'}
          </Button>
        </div>
      ))}
      <p className="text-xs text-muted-foreground">
        Scores are under <Link to={`${base}/test-results`} className="text-primary hover:underline">Test Results</Link>.
      </p>
    </div>
  )
}
