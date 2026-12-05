import { ClipboardList, Loader2, Moon, Play, Save, Send, SquareCode, Sun } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import { runActiveFile, saveActiveFile, saveAllFiles, submitActiveFile } from '@/actions/ideActions'
import { AccountControl } from '@/components/auth/UserMenu'
import { Hint } from '@/components/common/Hint'
import { LanguagePicker } from '@/components/layout/LanguagePicker'
import { Button } from '@/components/ui/button'
import { SHORTCUTS } from '@/config/shortcuts'
import { useRunStore } from '@/store/runStore'
import { useStudentTests } from '@/store/studentTestsStore'
import { useUiStore } from '@/store/uiStore'
import { selectActiveFile, useWorkspaceStore } from '@/store/workspaceStore'

export function TopBar() {
  return (
    <header className="flex h-10 shrink-0 items-center gap-3 border-b border-border bg-chrome px-3">
      <div className="flex min-w-0 items-center gap-2">
        <SquareCode className="size-4.5 text-primary" strokeWidth={1.75} />
        <span className="text-xs font-semibold tracking-tight">Workspace</span>
        <ActiveFileCrumb />
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        <TestsButton />
        <Divider />
        <LanguagePicker />
        <Divider />
        <FileActions />
        <Divider />
        <ThemeToggle />
        <AccountControl />
      </div>
    </header>
  )
}

function Divider() {
  return <div className="mx-1 h-4 w-px bg-border" aria-hidden />
}

function ActiveFileCrumb() {
  const file = useWorkspaceStore(selectActiveFile)
  const dirty = useWorkspaceStore((s) => (s.activeFileId ? s.activeFileId in s.dirtyFileIds : false))
  if (!file) return null
  return (
    <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
      <span aria-hidden>/</span>
      <span className="truncate font-mono text-[11.5px] text-foreground/85">{file.name}</span>
      {dirty && <span className="text-[10px] text-muted-foreground">● unsaved</span>}
    </div>
  )
}

/** Opens the admin's tests. The badge counts the ones this student can still take. */
function TestsButton() {
  const navigate = useNavigate()
  // Shared with the in-editor test notice: one check for both.
  const open = useStudentTests()?.filter((t) => t.state !== 'submitted').length ?? 0

  // Open files are saved first, since the editor is left behind.
  return (
    <Button variant="outline" size="sm" onClick={() => void saveAllFiles().then(() => navigate('/student/tests'))}>
      <ClipboardList />
      Tests
      {open > 0 && (
        <span className="rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">{open}</span>
      )}
    </Button>
  )
}

function FileActions() {
  const hasFile = useWorkspaceStore((s) => s.activeFileId !== null)
  const activity = useRunStore((s) => s.activity)
  const busy = activity !== 'idle'

  return (
    <>
      <Hint label="Save" shortcut={SHORTCUTS.save}>
        <Button variant="ghost" size="sm" disabled={!hasFile} onClick={() => void saveActiveFile()}>
          <Save />
          Save
        </Button>
      </Hint>
      <Hint label="Run code" shortcut={SHORTCUTS.run}>
        <Button variant="success" size="sm" disabled={!hasFile || busy} onClick={() => void runActiveFile()}>
          {activity === 'running' ? <Loader2 className="animate-spin" /> : <Play className="fill-current" />}
          Run
        </Button>
      </Hint>
      <Hint label="Submit solution">
        <Button size="sm" disabled={!hasFile || busy} onClick={() => void submitActiveFile()}>
          {activity === 'submitting' ? <Loader2 className="animate-spin" /> : <Send />}
          Submit
        </Button>
      </Hint>
    </>
  )
}

function ThemeToggle() {
  const theme = useUiStore((s) => s.theme)
  const toggleTheme = useUiStore((s) => s.toggleTheme)
  const next = theme === 'dark' ? 'light' : 'dark'
  return (
    <Hint label={`Switch to ${next} theme`} shortcut={SHORTCUTS.toggleTheme}>
      <Button variant="ghost" size="icon" aria-label={`Switch to ${next} theme`} onClick={toggleTheme}>
        {theme === 'dark' ? <Sun /> : <Moon />}
      </Button>
    </Hint>
  )
}
