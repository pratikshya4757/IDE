import { ClipboardList, Clock, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import { saveAllFiles } from '@student/ide/actions/ideActions'
import { Button } from '@shared/ui/button'
import { useStudentTests, useStudentTestsStore } from '@student/store/studentTestsStore'

/**
 * Shown inside the IDE, under the top bar, when the admin has set a test for
 * this student, or a test of theirs is still running.
 */
export function TestNotice() {
  const navigate = useNavigate()
  const tests = useStudentTests()
  const dismissed = useStudentTestsStore((s) => s.dismissed)
  const dismiss = useStudentTestsStore((s) => s.dismiss)

  const running = tests?.find((t) => t.state === 'in_progress')
  const fresh = tests?.filter((t) => t.state === 'new' && !dismissed.includes(t.id)) ?? []
  if (!running && fresh.length === 0) return null

  // Open files are saved first, since the editor is left behind.
  const open = (path: string) => void saveAllFiles().then(() => navigate(path))

  if (running) {
    return (
      <div role="status" className="flex shrink-0 items-center gap-3 border-b border-blue-500/30 bg-blue-500/10 px-4 py-1.5 text-xs">
        <Clock className="size-3.5 shrink-0 text-blue-500" aria-hidden />
        <span className="min-w-0 flex-1 truncate">
          <span className="font-semibold">Test in progress: {running.title}.</span> The timer keeps running while you are
          away.
        </span>
        <Button size="sm" onClick={() => open(`/student/tests/${running.id}`)}>
          Resume test
        </Button>
      </div>
    )
  }

  const [first] = fresh
  return (
    <div role="status" className="flex shrink-0 items-center gap-3 border-b border-primary/30 bg-primary/10 px-4 py-1.5 text-xs">
      <ClipboardList className="size-3.5 shrink-0 text-primary" aria-hidden />
      <span className="min-w-0 flex-1 truncate">
        {fresh.length === 1 ? (
          <>
            <span className="font-semibold">New test: {first!.title}</span> · {first!.questionCount} questions ·{' '}
            {first!.durationMinutes} min. The timer starts when you press Start.
          </>
        ) : (
          <span className="font-semibold">{fresh.length} new tests are waiting for you.</span>
        )}
      </span>
      <Button size="sm" onClick={() => open(fresh.length === 1 ? `/student/tests/${first!.id}` : '/student/tests')}>
        {fresh.length === 1 ? 'Start test' : 'Open tests'}
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Dismiss"
        onClick={() => fresh.forEach((t) => dismiss(t.id))}
      >
        <X />
      </Button>
    </div>
  )
}
