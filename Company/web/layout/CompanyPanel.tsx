/**
 * ============================================================================
 * COMPANY PORTAL · Page frame (sidebar + content)
 * ============================================================================
 *
 * Shown for every /company/... address, after the sign-in gates in App.tsx.
 *
 *   ┌──────────────┬──────────────────────────────┐
 *   │ Company      │                              │
 *   │  • Tests     │   <Outlet />                 │
 *   │  • Results   │   (the page for the address) │
 *   │              │                              │
 *   │ email        │                              │
 *   │ Sign out     │                              │
 *   └──────────────┴──────────────────────────────┘
 *
 * A company has only two pages: its tests and their results. Pages about every
 * student (dashboard, live monitor, candidates, heatmaps) are in /admin.
 * An admin who opens /company also gets a link back to the admin portal.
 */
import { NavLink, Outlet } from 'react-router-dom'
import { Building2, ClipboardList, ListChecks, Moon, Sun } from 'lucide-react'

import { services } from '@/services'
import { cn } from '@shared/lib/utils'
import { useStaffStore } from '@shared/store/staffStore'
import { useUiStore } from '@shared/store/uiStore'

/** The sidebar links. `to` is relative to /company. */
const PAGES = [
  { to: 'tests', label: 'Tests', description: 'Write questions and invite students', icon: ClipboardList },
  { to: 'test-results', label: 'Test Results', description: 'Scores and CSV export', icon: ListChecks },
]

export function CompanyPanel() {
  const role = useStaffStore((s) => s.role)
  const email = useStaffStore((s) => s.email)
  const theme = useUiStore((s) => s.theme)
  const toggleTheme = useUiStore((s) => s.toggleTheme)

  return (
    <div className="flex h-full w-full overflow-hidden bg-background font-sans text-foreground">
      {/* ---- Sidebar ---------------------------------------------------- */}
      <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-chrome select-none">
        {/* Portal name */}
        <div className="flex h-14 items-center gap-2.5 border-b border-border px-4">
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
            <Building2 className="size-4.5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-xs font-bold tracking-tight">Company Portal</h1>
            <p className="truncate text-[10.5px] text-muted-foreground">Tests and results</p>
          </div>
        </div>

        {/* Page links: the current page is highlighted by NavLink */}
        <nav className="flex-1 space-y-1 p-2.5" aria-label="Company navigation">
          {PAGES.map(({ to, label, description, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-md px-2.5 py-2 text-xs font-medium transition-colors',
                  isActive ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                )
              }
            >
              <Icon className="size-4 shrink-0" />
              <span className="min-w-0">
                <span className="block truncate leading-tight">{label}</span>
                <span className="block truncate text-[10px] opacity-75">{description}</span>
              </span>
            </NavLink>
          ))}
          {/* Connection to the admin portal, for admins only */}
          {role === 'admin' && (
            <a href="/admin" className="mt-3 block rounded-md px-2.5 py-2 text-xs text-primary hover:bg-accent">
              → Open the admin portal
            </a>
          )}
        </nav>

        {/* Who is signed in, sign out, and the light/dark theme switch */}
        <div className="space-y-2 border-t border-border p-3 text-[11px] text-muted-foreground">
          <p className="truncate font-medium text-foreground" title={email ?? undefined}>
            {email}
          </p>
          <div className="flex items-center justify-between">
            <span>{role === 'admin' ? 'Admin' : 'Company'}</span>
            <button type="button" onClick={() => void services.auth.signOut()} className="rounded px-1 py-0.5 hover:bg-accent hover:text-foreground">
              Sign out
            </button>
          </div>
          <div className="flex items-center justify-between">
            <span>Theme</span>
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded p-1 hover:bg-accent hover:text-foreground"
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {theme === 'dark' ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
            </button>
          </div>
        </div>
      </aside>

      {/* ---- The page for the current address ----------------------------- */}
      <main className="flex-1 overflow-y-auto bg-surface/40">
        <Outlet />
      </main>
    </div>
  )
}
