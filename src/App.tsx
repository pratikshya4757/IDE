import { useEffect, useState, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'

import { refreshExecutionStatus } from '@/actions/ideActions'
import { bootstrapWorkspace } from '@/actions/workspaceActions'
import { AdminPanel } from '@/components/admin/AdminPanel'
import { CandidateDetailsView } from '@/components/admin/CandidateDetailsView'
import { CandidatesView } from '@/components/admin/CandidatesView'
import { CodingAnswersView } from '@/components/admin/CodingAnswersView'
import { DashboardView } from '@/components/admin/DashboardView'
import { GenerateHeatmapView } from '@/components/admin/GenerateHeatmapView'
import { LiveMonitorView } from '@/components/admin/LiveMonitorView'
import { LoginPage } from '@/components/auth/LoginPage'
import { CompanyApp } from '@/components/company/CompanyApp'
import { CompanyResultView } from '@/components/company/CompanyResultView'
import { CompanyResults } from '@/components/company/CompanyResults'
import { CompanyTests } from '@/components/company/CompanyTests'
import { TestEditor } from '@/components/company/TestEditor'
import { IdeShell } from '@/components/layout/IdeShell'
import { StudentTests } from '@/components/tests/StudentTests'
import { TakeTest } from '@/components/tests/TakeTest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { initMonaco } from '@/editor/monacoSetup'
import { useActivityReporter } from '@/hooks/useActivityReporter'
import { useClipboardGuard } from '@/hooks/useClipboardGuard'
import { useGlobalShortcuts } from '@/hooks/useGlobalShortcuts'
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard'
import { initAuth, useAuthStore } from '@/store/authStore'
import { useUiStore } from '@/store/uiStore'

let bootPromise: Promise<unknown> | null = null
/** Idempotent (StrictMode runs effects twice in development). */
const boot = () => (bootPromise ??= Promise.all([initMonaco(), bootstrapWorkspace()]))

type BootState = { status: 'loading' } | { status: 'ready' } | { status: 'error'; message: string }

/** The editor (Monaco + saved files) is only needed on /student; the other portals must not wait for it. */
function StudentRoute() {
  const [state, setState] = useState<BootState>({ status: 'loading' })

  useEffect(() => {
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

  if (state.status === 'loading') return <div className="h-full bg-background" aria-busy="true" />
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

/**
 * Entry gate for the student IDE: there is no guest access. While the stored
 * session loads nothing is shown; without a session the visitor gets the sign-in page in place.
 */
function RequireSession({ fallback }: { fallback: ReactNode }) {
  const session = useAuthStore((s) => s.session)
  const loading = useAuthStore((s) => s.loading)

  if (loading) return <div className="h-full bg-background" aria-busy="true" />
  if (!session) return <>{fallback}</>
  return <Outlet />
}

export default function App() {
  const theme = useUiStore((s) => s.theme)
  const session = useAuthStore((s) => s.session)

  useGlobalShortcuts()
  useUnsavedChangesGuard()

  // Keep the application theme (CSS tokens) in sync; the Monaco theme follows via props.
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  useEffect(() => {
    initAuth()
  }, [])

  // The execution API requires a signed-in user, so ask for its status once we have one.
  const userId = session?.user.id
  useEffect(() => {
    if (userId) void refreshExecutionStatus()
  }, [userId])

  return (
    <TooltipProvider>
      <BrowserRouter>
        <Routes>
          {/* Student IDE (http://localhost:5173/student): sign-in required */}
          <Route element={<RequireSession fallback={<LoginPage />} />}>
            <Route path="/student/*" element={<StudentRoute />} />
            <Route path="/student" element={<StudentRoute />} />
            <Route path="/student/tests" element={<StudentTests />} />
            <Route path="/student/tests/:id" element={<TakeTest />} />
          </Route>

          {/* Admin Evaluation Portal (http://localhost:5173/admin): no sign-in, this computer only */}
          <Route path="/admin" element={<AdminPanel />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<DashboardView />} />
            <Route path="live" element={<LiveMonitorView />} />
            <Route path="candidates" element={<CandidatesView />} />
            <Route path="candidates/:id" element={<CandidateDetailsView />} />
            <Route path="candidate-details" element={<CandidateDetailsView />} />
            <Route path="coding-answers" element={<CodingAnswersView />} />
            <Route path="generate-heatmap" element={<GenerateHeatmapView />} />
            {/* Absolute: a relative target here would append to the unknown path and loop. */}
            <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
          </Route>

          {/* Company dashboard (http://localhost:5173/company): its own username and password */}
          <Route path="/company" element={<CompanyApp />}>
            <Route index element={<Navigate to="tests" replace />} />
            <Route path="tests" element={<CompanyTests />} />
            <Route path="tests/new" element={<TestEditor />} />
            <Route path="tests/:id" element={<TestEditor />} />
            <Route path="results" element={<CompanyResults />} />
            <Route path="results/:id" element={<CompanyResultView />} />
            <Route path="*" element={<Navigate to="/company/tests" replace />} />
          </Route>

          {/* Default entry redirects to /student */}
          <Route path="/" element={<Navigate to="/student" replace />} />
          <Route path="*" element={<Navigate to="/student" replace />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  )
}
