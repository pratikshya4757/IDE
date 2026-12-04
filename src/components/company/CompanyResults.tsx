import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { CARD, errorText, scoreLabel } from '@/components/company/ui'
import { Button } from '@/components/ui/button'
import { formatDateTime } from '@/lib/formatDate'
import { services } from '@/services'
import type { ResultSummary } from '@/types/company'

const REFRESH_MS = 5000

export function CompanyResults() {
  const [results, setResults] = useState<ResultSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Refreshed regularly, so new submissions appear without reloading.
  useEffect(() => {
    const load = () =>
      services.company.listResults().then(
        (list) => {
          setResults(list)
          setError(null)
        },
        (e) => setError(errorText(e)),
      )
    void load()
    const timer = setInterval(load, REFRESH_MS)
    return () => clearInterval(timer)
  }, [])

  return (
    <>
      <h2 className="text-xl font-bold tracking-tight">Results</h2>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      {results?.length === 0 && <p className={CARD + ' text-xs text-muted-foreground'}>No student has started a test yet.</p>}
      {results?.map((result) => (
        <div key={result.id} className={CARD + ' flex flex-wrap items-center gap-3'}>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{result.student.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {result.student.email} · {result.testTitle} ·{' '}
              {result.submittedAt ? `submitted ${formatDateTime(result.submittedAt)}` : `started ${formatDateTime(result.startedAt)}`}
            </p>
          </div>
          <span className="text-sm font-bold">{scoreLabel(result)}</span>
          <Button variant="outline" asChild>
            <Link to={`/company/results/${result.id}`}>View</Link>
          </Button>
        </div>
      ))}
    </>
  )
}
