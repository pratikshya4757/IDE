import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { CARD, errorText } from '@/components/company/ui'
import { Button } from '@/components/ui/button'
import { services } from '@/services'
import { ApiError } from '@/services/api/httpClient'
import { handleSessionExpired } from '@/store/authStore'
import type { StudentTest } from '@/types/company'

export function StudentTests() {
  const [tests, setTests] = useState<StudentTest[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    services.tests.list().then(setTests, (e) => {
      if (e instanceof ApiError && e.status === 401) void handleSessionExpired()
      else setError(errorText(e))
    })
  }, [])

  return (
    <div data-no-ide-shortcuts className="h-full overflow-y-auto bg-background text-foreground">
      <div className="mx-auto max-w-3xl space-y-4 p-6">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold tracking-tight">Your tests</h1>
          <Link to="/student" className="text-xs text-primary hover:underline">
            ← Back to the editor
          </Link>
        </div>
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
        {tests?.length === 0 && <p className={CARD + ' text-xs text-muted-foreground'}>No tests are open right now.</p>}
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
    </div>
  )
}
