import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'

import { CARD, errorText } from '@/components/company/ui'
import { Button } from '@/components/ui/button'
import { services } from '@/services'
import type { TestSummary } from '@/types/company'

export function CompanyTests() {
  const [tests, setTests] = useState<TestSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    services.company.listTests().then(setTests, (e) => setError(errorText(e)))
  }, [])
  useEffect(load, [load])

  const togglePublished = (test: TestSummary) =>
    services.company.setPublished(test.id, !test.published).then(load, (e) => setError(errorText(e)))

  return (
    <>
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold tracking-tight">Tests</h2>
        <Button asChild>
          <Link to="/company/tests/new">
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
              {test.questionCount} questions · {test.maxScore} marks · {test.durationMinutes} min · {test.attemptCount}{' '}
              attempts · {test.published ? 'Published' : 'Draft'}
            </p>
          </div>
          <Button variant="outline" asChild>
            <Link to={`/company/tests/${test.id}`}>Edit</Link>
          </Button>
          <Button variant={test.published ? 'secondary' : 'success'} onClick={() => void togglePublished(test)}>
            {test.published ? 'Unpublish' : 'Publish'}
          </Button>
        </div>
      ))}
    </>
  )
}
