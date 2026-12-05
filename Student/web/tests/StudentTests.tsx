import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { CARD, errorText } from '@shared/tests/ui'
import { AccountControl } from '@shared/auth/UserMenu'
import { Button } from '@shared/ui/button'
import { services } from '@/services'
import { ApiError } from '@shared/services/api/httpClient'
import { handleSessionExpired } from '@shared/store/authStore'
import type { StudentTest } from '@shared/types/tests'

const REFRESH_MS = 5000

/**
 * The student's home after signing in: the company's open tests. The list is
 * checked again every few seconds, so a test the company has just written appears
 * without reloading.
 */
export function StudentTests() {
  const [tests, setTests] = useState<StudentTest[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const refresh = () =>
      services.tests.list().then(
        (list) => {
          setTests(list)
          setError(null)
        },
        (e) => {
          if (e instanceof ApiError && e.status === 401) void handleSessionExpired()
          else setError(errorText(e))
        },
      )
    void refresh()
    const timer = setInterval(refresh, REFRESH_MS)
    return () => clearInterval(timer)
  }, [])

  return (
    <div data-no-ide-shortcuts className="flex h-full flex-col bg-background text-foreground">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border bg-chrome px-4">
        <h1 className="text-sm font-semibold">Tests</h1>
        <div className="ml-auto flex items-center gap-3">
          <Button variant="outline" asChild>
            <Link to="/student">Back to the code editor</Link>
          </Button>
          <AccountControl />
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-4 p-6">
          <h2 className="text-xl font-bold tracking-tight">Your tests</h2>
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
          {tests?.length === 0 && (
            <p className={CARD + ' text-xs text-muted-foreground'}>
              No tests are open right now. New tests appear here as soon as they are published.
            </p>
          )}
          {tests?.map((test) => (
            <div key={test.id} className={CARD + ' flex flex-wrap items-center gap-3'}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{test.title}</p>
                <p className="text-xs text-muted-foreground">
                  {test.questionCount} questions · {test.maxScore} marks · {test.durationMinutes} min
                </p>
              </div>
              {test.state === 'submitted' ? (
                <span className="text-xs font-semibold text-muted-foreground">Submitted</span>
              ) : (
                <Button asChild>
                  <Link to={`/student/tests/${test.id}`}>{test.state === 'new' ? 'Start' : 'Resume'}</Link>
                </Button>
              )}
            </div>
          ))}
          <p className="text-xs text-muted-foreground">
            The timer starts when you press Start and keeps running if you leave. Each test can be taken once.
          </p>
        </div>
      </main>
    </div>
  )
}
