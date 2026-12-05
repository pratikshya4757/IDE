import { memo, useEffect, useRef } from 'react'
import { Loader2 } from 'lucide-react'

import { cn } from '@shared/lib/utils'
import { useOutputStore, type OutputEntry, type OutputLevel } from '@student/store/outputStore'
import { useRunStore } from '@student/store/runStore'

const LEVEL_CLASS: Record<OutputLevel, string> = {
  info: 'text-muted-foreground',
  success: 'text-success',
  warning: 'text-warning',
  error: 'text-destructive',
  stdout: 'text-foreground',
  stderr: 'text-destructive',
}

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })

export function OutputView() {
  return (
    <div className="flex h-full min-h-0">
      <OutputLog />
    </div>
  )
}

function OutputLog() {
  const entries = useOutputStore((s) => s.entries)
  const running = useRunStore((s) => s.activity === 'running')
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [entries, running])

  return (
    <div className="min-w-0 flex-1 overflow-y-auto px-3 py-1.5 font-mono text-[12px] leading-5" role="log" aria-live="polite">
      {entries.length === 0 && !running && (
        <p className="font-sans text-xs text-muted-foreground">No output yet. Run your code to see results here.</p>
      )}
      {entries.map((entry) => (entry.title ? <OutputBlock key={entry.id} entry={entry} /> : <OutputLine key={entry.id} entry={entry} />))}
      {running && (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="size-3 animate-spin" />
          Running…
        </div>
      )}
      <div ref={endRef} />
    </div>
  )
}

const OutputLine = memo(function OutputLine({ entry }: { entry: OutputEntry }) {
  return (
    <div className="flex gap-3">
      <span className="shrink-0 text-muted-foreground/60 select-none">{timeFormat.format(entry.timestamp)}</span>
      <span className={cn('min-w-0 break-words whitespace-pre-wrap', LEVEL_CLASS[entry.level])}>{entry.text}</span>
    </div>
  )
})

/** Compact titled section: a label on a hairline rule, then the raw text. */
const OutputBlock = memo(function OutputBlock({ entry }: { entry: OutputEntry }) {
  const isError = entry.level === 'error' || entry.level === 'stderr'
  return (
    <section className="my-1.5">
      <h3
        className={cn(
          'flex items-center gap-2 font-sans text-[10px] font-semibold tracking-wider uppercase select-none',
          isError ? 'text-destructive' : 'text-muted-foreground',
        )}
      >
        {entry.title}
        <span className="h-px flex-1 bg-border" aria-hidden />
      </h3>
      <pre
        className={cn(
          'mt-1 border-l-2 pl-2.5 break-words whitespace-pre-wrap',
          isError ? 'border-destructive/50' : 'border-border',
          LEVEL_CLASS[entry.level],
        )}
      >
        {entry.text}
      </pre>
    </section>
  )
})
