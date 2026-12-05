import { useEffect, useState } from 'react'

import { LANGUAGES } from '@shared/config/languages'
import { cn } from '@shared/lib/utils'
import type { LiveStudent } from '@shared/services/live/liveService'
import { useLiveStore, type LiveConnection } from '@admin/store/liveStore'

const CONNECTION: Record<LiveConnection, { label: string; dot: string }> = {
  connecting: { label: 'Connecting…', dot: 'bg-muted-foreground' },
  live: { label: 'Live', dot: 'bg-success' },
  reconnecting: { label: 'Connection lost, reconnecting…', dot: 'bg-warning' },
}

/** Re-render regularly so relative times stay current. */
function useNow() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return now
}

function ago(iso: string, now: number): string {
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000))
  if (seconds < 2) return 'just now'
  if (seconds < 60) return `${seconds}s ago`
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  return `${Math.floor(seconds / 3600)}h ago`
}

export function LiveMonitorView() {
  const connection = useLiveStore((s) => s.connection)
  const students = useLiveStore((s) => s.students)
  const selectedUserId = useLiveStore((s) => s.selectedUserId)
  const select = useLiveStore((s) => s.select)
  const now = useNow()

  const list = Object.values(students).sort(
    (a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name),
  )
  const selected = (selectedUserId ? students[selectedUserId] : undefined) ?? list[0]
  const online = list.filter((s) => s.online).length

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between border-b border-border px-5 py-3">
        <div>
          <h2 className="text-sm font-semibold">Live Monitor</h2>
          <p className="text-[11px] text-muted-foreground">
            {online} online · {list.length} seen recently
          </p>
        </div>
        <span role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className={cn('size-2 rounded-full', CONNECTION[connection].dot)} />
          {CONNECTION[connection].label}
        </span>
      </div>

      {list.length === 0 ? (
        <div className="flex flex-1 items-center justify-center p-6 text-center text-xs text-muted-foreground">
          No students are active. They appear here as soon as they open the IDE.
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">
          <ul className="w-64 shrink-0 overflow-y-auto border-r border-border">
            {list.map((student) => (
              <li key={student.userId}>
                <button
                  type="button"
                  onClick={() => select(student.userId)}
                  aria-current={selected?.userId === student.userId ? 'true' : undefined}
                  className={cn(
                    'flex w-full items-start gap-2 border-b border-border px-3 py-2 text-left outline-none hover:bg-accent focus-visible:bg-accent',
                    selected?.userId === student.userId && 'bg-accent',
                  )}
                >
                  <span
                    className={cn('mt-1 size-2 shrink-0 rounded-full', student.online ? 'bg-success' : 'bg-muted-foreground/50')}
                    aria-label={student.online ? 'Online' : 'Offline'}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium">{student.name}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {student.fileName ?? 'No file open'} · {ago(student.lastSeen, now)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {selected && <StudentPane student={selected} now={now} />}
        </div>
      )}
    </div>
  )
}

function StudentPane({ student, now }: { student: LiveStudent; now: number }) {
  const run = student.lastRun
  const lines = student.code.split('\n')

  return (
    <section className="flex min-w-0 flex-1 flex-col" aria-label={`Live code of ${student.name}`}>
      <dl className="flex flex-wrap gap-x-8 gap-y-1 border-b border-border px-4 py-2.5 text-[11px]">
        <Fact label="Student" value={`${student.name} (${student.email})`} />
        <Fact
          label="File"
          value={student.fileName ? `${student.fileName}${student.language ? ` · ${LANGUAGES[student.language].label}` : ''}` : '—'}
        />
        <Fact label="Code changed" value={student.codeUpdatedAt ? ago(student.codeUpdatedAt, now) : '—'} />
        <Fact
          label="Last run"
          value={
            run
              ? `${run.status.replaceAll('_', ' ')}${run.executionTimeMs !== null ? ` · ${run.executionTimeMs} ms` : ''} · ${ago(run.at, now)}`
              : '—'
          }
        />
        <Fact
          label="Last submission"
          value={student.lastSubmission ? `${student.lastSubmission.fileName} · ${ago(student.lastSubmission.at, now)}` : '—'}
        />
      </dl>
      <div className="min-h-0 flex-1 overflow-auto bg-background py-2 font-mono text-[12px] leading-5">
        {student.code ? (
          lines.map((line, i) => (
            <div key={i} className="flex gap-4 px-4">
              <span className="w-8 shrink-0 text-right text-muted-foreground/60 select-none">{i + 1}</span>
              {/* Rendered as text: student code is never interpreted as markup. */}
              <span className="whitespace-pre">{line}</span>
            </div>
          ))
        ) : (
          <p className="px-4 font-sans text-xs text-muted-foreground">No code yet.</p>
        )}
      </div>
    </section>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  )
}
