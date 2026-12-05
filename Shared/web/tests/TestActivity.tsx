import { CheckCircle2, Clock, Pencil, Play, PlayCircle, Send, TimerOff } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

import { formatEventTime } from '@shared/lib/formatDate'
import { cn } from '@shared/lib/utils'
import type { CandidateTest } from '@shared/types/admin'
import type { AttemptEvent, AttemptEventType } from '@shared/types/tests'

const EVENT_ICONS: Record<AttemptEventType, { icon: LucideIcon; className: string }> = {
  started: { icon: PlayCircle, className: 'text-blue-500' },
  answered: { icon: Pencil, className: 'text-muted-foreground' },
  ran: { icon: Play, className: 'text-amber-500' },
  submitted: { icon: Send, className: 'text-emerald-500' },
  auto_submitted: { icon: TimerOff, className: 'text-destructive' },
  graded: { icon: CheckCircle2, className: 'text-emerald-500' },
}

/** An attempt's activity log, newest first. */
export function ActivityLog({ events, limit, className }: { events: AttemptEvent[]; limit?: number; className?: string }) {
  const shown = [...events].reverse().slice(0, limit)
  if (shown.length === 0) return <p className="text-xs text-muted-foreground">No activity recorded yet.</p>
  return (
    <ol className={cn('space-y-1.5', className)}>
      {shown.map((event, i) => {
        const { icon: Icon, className: tone } = EVENT_ICONS[event.type] ?? EVENT_ICONS.answered
        return (
          <li key={`${event.at}-${i}`} className="flex items-start gap-2 text-xs">
            <Icon className={cn('mt-0.5 size-3.5 shrink-0', tone)} aria-hidden />
            <span className="min-w-0 flex-1 text-foreground">{event.detail}</span>
            <time dateTime={event.at} className="shrink-0 font-mono text-[11px] text-muted-foreground">
              {formatEventTime(event.at)}
            </time>
          </li>
        )
      })}
    </ol>
  )
}

/** "In progress · 12 min left", "Graded 8 / 10", ... */
function testStatusText(test: CandidateTest): string {
  if (test.state === 'in_progress') {
    const minutes = Math.max(0, Math.ceil((Date.parse(test.deadline) - Date.now()) / 60_000))
    return minutes > 0 ? `In progress · ${minutes} min left` : 'In progress · time is up'
  }
  if (test.grading === 'grading') return 'Submitted · grading…'
  if (test.grading === 'pending') return `Submitted · ${test.score} / ${test.maxScore} (some code not graded)`
  return `Submitted · ${test.score} / ${test.maxScore}`
}

export function TestStateBadge({ test }: { test: CandidateTest }) {
  const live = test.state === 'in_progress'
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold',
        live ? 'border-blue-500/20 bg-blue-500/10 text-blue-500' : 'border-emerald-500/20 bg-emerald-500/10 text-emerald-500',
      )}
    >
      {live ? <Clock className="size-3" /> : <CheckCircle2 className="size-3" />}
      {testStatusText(test)}
    </span>
  )
}
