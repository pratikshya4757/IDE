import type { ReactNode } from 'react'
import { CircleAlert, CircleX, CloudOff, Eye, Loader2, ShieldAlert, ShieldCheck, WrapText } from 'lucide-react'

import { refreshExecutionStatus } from '@student/ide/actions/ideActions'
import { LANGUAGES, LANGUAGE_ORDER } from '@shared/config/languages'
import { cn } from '@shared/lib/utils'
import { useDiagnosticsStore } from '@student/store/diagnosticsStore'
import { useEditorStatusStore } from '@student/store/editorStatusStore'
import { useExecutionStatusStore } from '@student/store/executionStatusStore'
import { useRunStore } from '@student/store/runStore'
import { useUiStore } from '@shared/store/uiStore'
import { selectActiveLanguage, useWorkspaceStore } from '@student/store/workspaceStore'

export function StatusBar() {
  return (
    <footer className="flex h-6 shrink-0 items-stretch justify-between border-t border-border bg-chrome px-1 text-[11px] text-muted-foreground select-none">
      <div className="flex items-stretch">
        <ExecutionBackend />
        <RunIndicator />
        <ProblemCounts />
        <StatusItem title="While you are signed in, evaluators can see your open file, your code, run results and submissions as they happen. Your typing, cursor movement, pastes and time on each line are recorded and sent to them when you submit.">
          <Eye className="size-3" />
          Visible to evaluator
        </StatusItem>
      </div>
      <div className="flex items-stretch">
        <CursorPosition />
        <Indentation />
        <StatusItem>UTF-8</StatusItem>
        <EndOfLine />
        <WordWrapToggle />
        <ActiveLanguage />
      </div>
    </footer>
  )
}

function StatusItem({
  children,
  onClick,
  title,
  active,
}: {
  children: ReactNode
  onClick?: () => void
  title?: string
  active?: boolean
}) {
  const className = cn('flex items-center gap-1 px-2 whitespace-nowrap', active && 'text-foreground')
  if (!onClick) {
    return (
      <span className={className} title={title}>
        {children}
      </span>
    )
  }
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={cn(className, 'outline-none hover:bg-accent hover:text-foreground focus-visible:bg-accent')}
    >
      {children}
    </button>
  )
}

/**
 * Shows where code runs. An unisolated development sandbox is called out in
 * warning colour — it must never look like a safe configuration.
 */
function ExecutionBackend() {
  const state = useExecutionStatusStore((s) => s.state)
  const runtimes = useExecutionStatusStore((s) => s.runtimes)
  const detail = useExecutionStatusStore((s) => s.detail)
  const refresh = () => void refreshExecutionStatus()

  const language = useWorkspaceStore(selectActiveLanguage)

  if (state === 'online' && runtimes) {
    // Languages can be routed to different sandboxes, so describe the active one.
    const runtime = language ? runtimes.languages[language] : undefined
    const summary = LANGUAGE_ORDER.map((id) => {
      const rt = runtimes.languages[id]
      if (!rt) return null
      const where = !rt.available ? 'unavailable' : rt.isolated ? 'Docker (isolated)' : 'host, NOT isolated'
      return `${LANGUAGES[id].label}: ${where}`
    })
      .filter(Boolean)
      .join('\n')
    const title = `${summary}\nClick to refresh.`

    if (runtime && !runtime.available) {
      return (
        <StatusItem onClick={refresh} title={`${runtime.reason ?? 'Unavailable.'}\n\n${title}`}>
          <ShieldAlert className="size-3 text-warning" />
          <span className="text-warning">{runtime.isolated ? 'Sandbox unavailable' : 'Runtime unavailable'}</span>
        </StatusItem>
      )
    }
    const isolated = runtime ? runtime.isolated : runtimes.isolated
    return isolated ? (
      <StatusItem onClick={refresh} title={title}>
        <ShieldCheck className="size-3" />
        Sandbox: Docker
      </StatusItem>
    ) : (
      <StatusItem onClick={refresh} title={title}>
        <ShieldAlert className="size-3 text-warning" />
        <span className="text-warning">Unsandboxed (dev)</span>
      </StatusItem>
    )
  }
  return (
    <StatusItem onClick={refresh} title={`${detail ?? 'Execution backend status unknown.'} Click to retry.`}>
      <CloudOff className="size-3" />
      {state === 'unknown' ? 'Connecting…' : 'Execution offline'}
    </StatusItem>
  )
}

function RunIndicator() {
  const activity = useRunStore((s) => s.activity)
  if (activity === 'idle') return null
  return (
    <StatusItem active>
      <Loader2 className="size-3 animate-spin" />
      {activity === 'running' ? 'Running…' : 'Submitting…'}
    </StatusItem>
  )
}

function ProblemCounts() {
  const errors = useDiagnosticsStore((s) => s.errorCount)
  const warnings = useDiagnosticsStore((s) => s.warningCount)
  const showBottomPanel = useUiStore((s) => s.showBottomPanel)
  return (
    <StatusItem onClick={() => showBottomPanel('problems')} title="Show problems">
      <CircleX className="size-3" />
      {errors}
      <CircleAlert className="ml-1 size-3" />
      {warnings}
    </StatusItem>
  )
}

function CursorPosition() {
  const line = useEditorStatusStore((s) => s.line)
  const column = useEditorStatusStore((s) => s.column)
  const selected = useEditorStatusStore((s) => s.selectedChars)
  return (
    <StatusItem>
      Ln {line}, Col {column}
      {selected > 0 && ` (${selected} selected)`}
    </StatusItem>
  )
}

function Indentation() {
  const tabSize = useEditorStatusStore((s) => s.tabSize)
  const insertSpaces = useEditorStatusStore((s) => s.insertSpaces)
  return <StatusItem>{insertSpaces ? `Spaces: ${tabSize}` : `Tab Size: ${tabSize}`}</StatusItem>
}

function EndOfLine() {
  const eol = useEditorStatusStore((s) => s.eol)
  return <StatusItem>{eol}</StatusItem>
}

function WordWrapToggle() {
  const wordWrap = useUiStore((s) => s.wordWrap)
  const toggleWordWrap = useUiStore((s) => s.toggleWordWrap)
  return (
    <StatusItem onClick={toggleWordWrap} active={wordWrap} title={wordWrap ? 'Disable word wrap' : 'Enable word wrap'}>
      <WrapText className="size-3" />
      Wrap
    </StatusItem>
  )
}

function ActiveLanguage() {
  const language = useWorkspaceStore(selectActiveLanguage)
  return <StatusItem>{language ? LANGUAGES[language].label : 'Plain Text'}</StatusItem>
}
