import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Loader2 } from 'lucide-react'

import { CARD, errorText, scoreLabel } from '@shared/tests/ui'
import { Button } from '@shared/ui/button'
import { formatDateTime } from '@shared/lib/formatDate'
import type { ResultSummary } from '@shared/types/tests'

const REFRESH_MS = 5000

/** Every student's attempt with its score; shared by the company dashboard and the admin portal. */
export function ResultsList({
  basePath,
  load,
  refreshKey,
  onExport,
}: {
  basePath: string
  load: () => Promise<ResultSummary[]>
  /** Changes on live test activity: the list reloads at once. */
  refreshKey?: number
  /** Downloads the results as a spreadsheet. */
  onExport?: () => Promise<void>
}) {
  const [results, setResults] = useState<ResultSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)

  async function exportAll() {
    if (!onExport) return
    setExporting(true)
    try {
      await onExport()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setExporting(false)
    }
  }

  // Refreshed regularly, so new submissions appear without reloading.
  useEffect(() => {
    const refresh = () =>
      load().then(
        (list) => {
          setResults(list)
          setError(null)
        },
        (e) => setError(errorText(e)),
      )
    void refresh()
    const timer = setInterval(refresh, REFRESH_MS)
    return () => clearInterval(timer)
  }, [load, refreshKey])

  return (
    <>
      <div className="flex items-center gap-3">
        <h2 className="text-xl font-bold tracking-tight">Test results</h2>
        {onExport && (
          <Button variant="outline" className="ml-auto" disabled={exporting || !results?.length} onClick={() => void exportAll()}>
            {exporting ? <Loader2 className="animate-spin" /> : <Download />}
            Export CSV
          </Button>
        )}
      </div>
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
            <Link to={`${basePath}/${result.id}`}>View</Link>
          </Button>
        </div>
      ))}
    </>
  )
}
