/**
 * ============================================================================
 * COMPANY PORTAL · Test Results pages (list and one attempt)
 * ============================================================================
 *
 * Routes (see App.tsx):
 *   /company/test-results       → <ResultsPage>        every attempt, with Export CSV
 *   /company/test-results/:id   → <ResultDetailPage>   one student's answers and marks
 *
 * The admin portal shows these same two pages at /admin/test-results, passing
 * `refreshKey` from its live connection so new submissions appear at once.
 * Here, without a live connection, the list refreshes itself every few seconds.
 *
 * Which results appear is decided by the server:
 *   company account → only attempts at tests it wrote
 *   admin account   → every attempt
 */
import type { ComponentProps } from 'react'

import { ResultDetailView } from '@company/results/ResultDetailView'
import { ResultsList } from '@company/results/ResultsList'
import { services } from '@/services'
import { usePortalBase } from '@shared/tests/portalPath'

/* The server calls these pages need. Defined once, outside the components,
 * so React does not see a "new" function on every render and reload the list. */
const listResults = () => services.company.listResults()
const getResult = (id: string) => services.company.getResult(id)
const regradeResult = (id: string) => services.company.regrade(id)

/**
 * Asks the server for the CSV of every visible result, then makes the browser
 * download it: a temporary link to the file is created, clicked and removed.
 */
async function exportResults() {
  const { blob, filename } = await services.company.exportResults()
  const url = URL.createObjectURL(blob)
  const link = Object.assign(document.createElement('a'), { href: url, download: filename })
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Every attempt at this account's tests, newest first. */
export function ResultsPage({ refreshKey }: { refreshKey?: number }) {
  const base = usePortalBase()
  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6">
      <ResultsList basePath={`${base}/test-results`} load={listResults} refreshKey={refreshKey} onExport={exportResults} />
    </div>
  )
}

/** One attempt: each answer, the marks it got, and the student's activity log. */
export function ResultDetailPage({
  refreshKey,
  extras,
}: {
  refreshKey?: number
  /** Admin-only additions (heatmaps); see ResultDetailView. */
  extras?: ComponentProps<typeof ResultDetailView>['extras']
}) {
  const base = usePortalBase()
  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6">
      <ResultDetailView basePath={`${base}/test-results`} load={getResult} regrade={regradeResult} refreshKey={refreshKey} extras={extras} />
    </div>
  )
}
