/**
 * ============================================================================
 * CONNECTION POINT #1 · Every address in the website, and which portal shows it
 * ============================================================================
 *
 * (Connection point #2 is services.ts, which connects the portals' API calls.)
 *
 * The website has three portals, each in its own folder:
 *
 *   /student  →  Student/web/   coding workspace, taking tests, account
 *   /company  →  Company/web/   writing tests, inviting students, results
 *   /admin    →  Admin/web/     every student: dashboard, live, heatmaps
 *
 *   Shared/web/  holds what two or more portals use (sign-in, buttons, types…)
 *
 * How the portals connect:
 *   company writes a test  →  student sees it under Tests and submits it
 *   student submits        →  company and admin see the score in Test Results
 *   student types and runs →  admin sees it live (Live Monitor) and in heatmaps
 *   admin                  →  also opens the company's test pages inside /admin
 *
 * Who may open what (checked here for the UI, and again by the server):
 *   /student → anyone signed in
 *   /company → company and admin accounts
 *   /admin   → admin accounts only
 */
import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'

// ---- Student portal --------------------------------------------------------
import { ProfilePage } from '@student/account/ProfilePage'
import { SettingsPage } from '@student/account/SettingsPage'
import { useGlobalShortcuts } from '@student/hooks/useGlobalShortcuts'
import { useUnsavedChangesGuard } from '@student/hooks/useUnsavedChangesGuard'
import { refreshExecutionStatus } from '@student/ide/actions/ideActions'
import { StudentWorkspacePage } from '@student/StudentWorkspacePage'
import { StudentTests } from '@student/tests/StudentTests'
import { TakeTest } from '@student/tests/TakeTest'
// ---- Company portal --------------------------------------------------------
import { CompanyPanel } from '@company/layout/CompanyPanel'
import { ResultDetailPage, ResultsPage } from '@company/results/ResultsPages'
import { TestEditor } from '@company/tests/TestEditor'
import { TestsView } from '@company/tests/TestsView'
// ---- Admin portal ----------------------------------------------------------
import { AdminPanel } from '@admin/layout/AdminPanel'
import { CandidateDetailsView } from '@admin/pages/CandidateDetailsView'
import { CandidatesView } from '@admin/pages/CandidatesView'
import { CodingAnswersView } from '@admin/pages/CodingAnswersView'
import { DashboardView } from '@admin/pages/DashboardView'
import { GenerateHeatmapView } from '@admin/pages/GenerateHeatmapView'
import { LiveMonitorView } from '@admin/pages/LiveMonitorView'
import { AdminResultDetailPage, AdminResultsPage } from '@admin/pages/TestResultsPages'
// ---- Shared ----------------------------------------------------------------
import { LoginPage } from '@shared/auth/LoginPage'
import { RequireSession, StaffGate } from '@shared/auth/StaffGate'
import { initAuth, useAuthStore } from '@shared/store/authStore'
import { useUiStore } from '@shared/store/uiStore'
import { TooltipProvider } from '@shared/ui/tooltip'

export default function App() {
  const theme = useUiStore((s) => s.theme)
  const session = useAuthStore((s) => s.session)

  /* Keyboard shortcuts (Save, Run, panels…) and the "unsaved changes" warning
   * when closing the tab. They belong to the student IDE but listen on the
   * whole window, so they are set up once here. */
  useGlobalShortcuts()
  useUnsavedChangesGuard()

  /* Light/dark theme: the CSS colors switch on the `dark` class of <html>.
   * The Monaco editor follows the same setting through its own props. */
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  /* Reads the stored sign-in session and starts listening for sign-in/out. */
  useEffect(() => {
    initAuth()
  }, [])

  /* Running code needs a signed-in user, so the sandbox status (shown in the
   * IDE status bar) is asked for once someone is signed in. */
  const userId = session?.user.id
  useEffect(() => {
    if (userId) void refreshExecutionStatus()
  }, [userId])

  return (
    <TooltipProvider>
      <BrowserRouter>
        <Routes>
          {/* =============================================================
              STUDENT PORTAL  ·  http://localhost:5173/student
              Gate: signed in (any account).
              ============================================================= */}
          <Route element={<RequireSession fallback={<LoginPage />} />}>
            <Route path="/student/tests" element={<StudentTests />} />
            <Route path="/student/tests/:id" element={<TakeTest />} />
            <Route path="/student/profile" element={<ProfilePage />} />
            <Route path="/student/settings" element={<SettingsPage />} />
            <Route path="/student/*" element={<StudentWorkspacePage />} />
            <Route path="/student" element={<StudentWorkspacePage />} />
          </Route>

          {/* =============================================================
              COMPANY PORTAL  ·  http://localhost:5173/company
              Gates: signed in, then role "company" or "admin".
              A company sees only the tests it wrote and their results.
              ============================================================= */}
          <Route element={<RequireSession fallback={<LoginPage />} />}>
            <Route
              path="/company"
              element={
                <StaffGate allow={['company', 'admin']} elsewhere="/student">
                  <CompanyPanel />
                </StaffGate>
              }
            >
              <Route index element={<Navigate to="tests" replace />} />
              <Route path="tests" element={<TestsView />} />
              <Route path="tests/new" element={<TestEditor />} />
              <Route path="tests/:id" element={<TestEditor />} />
              <Route path="test-results" element={<ResultsPage />} />
              <Route path="test-results/:id" element={<ResultDetailPage />} />
              <Route path="*" element={<Navigate to="/company/tests" replace />} />
            </Route>
          </Route>

          {/* =============================================================
              ADMIN PORTAL  ·  http://localhost:5173/admin
              Gates: signed in, then role "admin".
              A company account that opens /admin is sent to /company.
              ============================================================= */}
          <Route element={<RequireSession fallback={<LoginPage />} />}>
            <Route
              path="/admin"
              element={
                <StaffGate allow={['admin']} elsewhere="/company">
                  <AdminPanel />
                </StaffGate>
              }
            >
              <Route index element={<Navigate to="dashboard" replace />} />
              {/* Pages about every student */}
              <Route path="dashboard" element={<DashboardView />} />
              <Route path="live" element={<LiveMonitorView />} />
              <Route path="candidates" element={<CandidatesView />} />
              <Route path="candidates/:id" element={<CandidateDetailsView />} />
              <Route path="candidate-details" element={<CandidateDetailsView />} />
              <Route path="coding-answers" element={<CodingAnswersView />} />
              <Route path="generate-heatmap" element={<GenerateHeatmapView />} />
              {/* The company's test pages, reused inside the admin layout (every company's tests) */}
              <Route path="tests" element={<TestsView />} />
              <Route path="tests/new" element={<TestEditor />} />
              <Route path="tests/:id" element={<TestEditor />} />
              <Route path="test-results" element={<AdminResultsPage />} />
              <Route path="test-results/:id" element={<AdminResultDetailPage />} />
              {/* Absolute: a relative target here would append to the unknown path and loop. */}
              <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
            </Route>
          </Route>

          {/* Anything else opens the student workspace. */}
          <Route path="/" element={<Navigate to="/student" replace />} />
          <Route path="*" element={<Navigate to="/student" replace />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  )
}
