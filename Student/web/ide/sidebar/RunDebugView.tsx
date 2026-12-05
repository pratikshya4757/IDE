import { Loader2, Play } from 'lucide-react'

import { runActiveFile } from '@student/ide/actions/ideActions'
import { SectionHeader } from '@student/ide/sidebar/SectionHeader'
import { Button } from '@shared/ui/button'
import { Textarea } from '@shared/ui/textarea'
import { LANGUAGES, type LanguageId } from '@shared/config/languages'
import { useExecutionStatusStore } from '@student/store/executionStatusStore'
import { SHORTCUTS, formatShortcut } from '@shared/config/shortcuts'
import { useRunStore } from '@student/store/runStore'
import { selectActiveFile, useWorkspaceStore } from '@student/store/workspaceStore'

export function RunDebugView() {
  const file = useWorkspaceStore(selectActiveFile)
  const activity = useRunStore((s) => s.activity)
  const stdin = useRunStore((s) => s.stdin)
  const setStdin = useRunStore((s) => s.setStdin)

  return (
    <div className="flex flex-col gap-3 pb-3">
      <div className="px-3 pt-3">
        <Button
          variant="success"
          className="w-full"
          disabled={!file || activity !== 'idle'}
          onClick={() => void runActiveFile()}
        >
          {activity === 'running' ? <Loader2 className="animate-spin" /> : <Play className="fill-current" />}
          Run {file?.name ?? ''}
          <span className="ml-auto font-mono text-[10px] opacity-75">{formatShortcut(SHORTCUTS.run)}</span>
        </Button>
      </div>

      <div>
        <SectionHeader title="Configuration" />
        <dl className="grid grid-cols-[5.5rem_1fr] gap-y-1 px-3 text-xs">
          <dt className="text-muted-foreground">Language</dt>
          <dd>{file ? LANGUAGES[file.language].label : '—'}</dd>
          <dt className="text-muted-foreground">Entry file</dt>
          <dd className="truncate font-mono text-[11px]">{file?.name ?? '—'}</dd>
          <dt className="text-muted-foreground">Runtime</dt>
          <dd>
            <RuntimeStatus language={file?.language ?? null} />
          </dd>
        </dl>
      </div>

      <div>
        <SectionHeader title="Input (stdin)" />
        <div className="px-3">
          <Textarea
            value={stdin}
            onChange={(e) => setStdin(e.target.value)}
            placeholder="Program input…"
            spellCheck={false}
            rows={8}
            aria-label="Program input"
          />
        </div>
      </div>

      <p className="px-3 text-[11px] leading-relaxed text-muted-foreground">
        Programs run in the integrated Terminal. If your program asks for input (e.g. Scanner, cin, input()), you can type it directly in the Terminal when prompted.
      </p>
    </div>
  )
}

function RuntimeStatus({ language }: { language: LanguageId | null }) {
  const state = useExecutionStatusStore((s) => s.state)
  const runtimes = useExecutionStatusStore((s) => s.runtimes)
  if (state !== 'online' || !runtimes) {
    return <span className="text-muted-foreground">{state === 'unknown' ? 'Checking…' : 'Execution offline'}</span>
  }
  const info = language ? runtimes.languages[language] : undefined
  if (!info) return <span className="text-muted-foreground">—</span>
  if (!info.available) return <span className="text-warning">{info.reason ?? 'Unavailable'}</span>
  return info.isolated ? (
    <span>Docker sandbox</span>
  ) : (
    <span className="text-warning">Host process (unsandboxed dev mode)</span>
  )
}
