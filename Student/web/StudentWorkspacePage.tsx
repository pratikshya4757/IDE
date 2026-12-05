/**
 * ============================================================================
 * STUDENT PORTAL · The coding workspace page (/student)
 * ============================================================================
 *
 * This is the IDE a signed-in student sees: file tabs, the Monaco editor,
 * Run, the output/terminal panels, and the "Tests" button in the top bar.
 *
 * Startup, in order:
 *   1. initMonaco()          loads the editor and its languages (ide/monaco/)
 *   2. bootstrapWorkspace()  loads the student's saved files (ide/actions/)
 *   3. <IdeShell />          draws the whole IDE (ide/layout/IdeShell.tsx)
 *
 * While the IDE is open, two hooks run:
 *   useActivityReporter()  tells the admin's Live Monitor what file the student
 *                          is on and what the code looks like (connection to /admin)
 *   useClipboardGuard()    blocks copy and paste, and shows a short notice
 *
 * Practice runs here are not graded. Graded work is done from Tests
 * (Student/web/tests/), so there is one way to submit.
 */
import { useEffect, useState } from 'react'

import { useActivityReporter } from '@student/hooks/useActivityReporter'
import { useClipboardGuard } from '@student/hooks/useClipboardGuard'
import { bootstrapWorkspace } from '@student/ide/actions/workspaceActions'
import { IdeShell } from '@student/ide/layout/IdeShell'
import { initMonaco } from '@student/ide/monaco/monacoSetup'

/*
 * Startup runs once per page load, even though React (StrictMode, in development)
 * may mount this page twice: the promise is created on the first call and reused.
 */
let bootPromise: Promise<unknown> | null = null
const boot = () => (bootPromise ??= Promise.all([initMonaco(), bootstrapWorkspace()]))

type BootState = { status: 'loading' } | { status: 'ready' } | { status: 'error'; message: string }

/**
 * Waits for the editor to start, then shows the IDE.
 * Only /student needs the editor; /company and /admin never wait for it.
 */
export function StudentWorkspacePage() {
  const [state, setState] = useState<BootState>({ status: 'loading' })

  useEffect(() => {
    // `cancelled` stops a late result from updating a page that was already left.
    let cancelled = false
    boot().then(
      () => !cancelled && setState({ status: 'ready' }),
      (error: unknown) =>
        !cancelled && setState({ status: 'error', message: error instanceof Error ? error.message : String(error) }),
    )
    return () => {
      cancelled = true
    }
  }, [])

  // Blank while loading, so the IDE never appears half-built.
  if (state.status === 'loading') return <div className="h-full bg-background" aria-busy="true" />

  // The editor could not start (e.g. a chunk failed to download): say why.
  if (state.status === 'error') {
    return (
      <div className="flex h-full items-center justify-center bg-background p-6 text-sm">
        <div className="max-w-md">
          <p className="font-medium text-destructive">The editor failed to start.</p>
          <p className="mt-2 font-mono text-xs text-muted-foreground">{state.message}</p>
        </div>
      </div>
    )
  }
  return <StudentWorkspace />
}

/** The IDE itself, sharing the student's activity with the admin live view. */
function StudentWorkspace() {
  useActivityReporter()
  const clipboardBlocked = useClipboardGuard()
  return (
    <>
      <IdeShell />
      {/* Shown for a moment after a blocked copy or paste */}
      {clipboardBlocked && (
        <p
          role="status"
          className="pointer-events-none fixed bottom-10 left-1/2 z-50 -translate-x-1/2 rounded-md border border-border bg-popover px-4 py-2 text-xs font-medium text-popover-foreground shadow-lg"
        >
          Copy and paste are disabled while coding.
        </p>
      )}
    </>
  )
}
