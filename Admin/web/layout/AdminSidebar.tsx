import { useLocation, useNavigate } from 'react-router-dom'
import {
  ChevronRight,
  ClipboardList,
  FileCode2,
  Flame,
  ListChecks,
  LayoutDashboard,
  Radio,
  Moon,
  ShieldCheck,
  Sun,
  UserCheck,
  Users,
} from 'lucide-react'

import { cn } from '@shared/lib/utils'
import { services } from '@/services'
import { useAdminStore } from '@admin/store/adminStore'
import { useStaffStore } from '@shared/store/staffStore'
import { useUiStore } from '@shared/store/uiStore'
import type { AdminNavTab } from '@shared/types/admin'

interface NavItemDef {
  id: AdminNavTab
  path: string
  label: string
  icon: typeof LayoutDashboard
  description: string
}

const NAV_ITEMS: NavItemDef[] = [
  {
    id: 'dashboard',
    path: '/admin/dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    description: 'Overview of candidates & assessments',
  },
  {
    id: 'live',
    path: '/admin/live',
    label: 'Live Monitor',
    icon: Radio,
    description: 'Students working right now',
  },
  {
    id: 'tests',
    path: '/admin/tests',
    label: 'Tests',
    icon: ClipboardList,
    description: 'Write questions for students',
  },
  {
    id: 'test-results',
    path: '/admin/test-results',
    label: 'Test Results',
    icon: ListChecks,
    description: 'Scores for every student',
  },
  {
    id: 'candidates',
    path: '/admin/candidates',
    label: 'All Candidates',
    icon: Users,
    description: 'Complete list of candidate records',
  },
  {
    id: 'candidate-details',
    path: '/admin/candidate-details',
    label: 'Candidate Details',
    icon: UserCheck,
    description: 'Individual candidate & history',
  },
  {
    id: 'coding-answers',
    path: '/admin/coding-answers',
    label: 'Coding Answers',
    icon: FileCode2,
    description: 'Question-wise submitted code viewer',
  },
  {
    id: 'generate-heatmap',
    path: '/admin/generate-heatmap',
    label: 'Generate Heatmap',
    icon: Flame,
    description: 'Per-submission activity heatmap',
  },
]

export function AdminSidebar() {
  const location = useLocation()
  const navigate = useNavigate()
  const setTab = useAdminStore((s) => s.setTab)
  const theme = useUiStore((s) => s.theme)
  const toggleTheme = useUiStore((s) => s.toggleTheme)
  const email = useStaffStore((s) => s.email)

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-border bg-chrome select-none">
      {/* Brand & Portal Header */}
      <div className="flex h-14 items-center gap-2.5 border-b border-border px-4">
        <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
          <ShieldCheck className="size-4.5" />
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-xs font-bold tracking-tight text-foreground">Assessment Admin</h1>
          <p className="truncate text-[10.5px] text-muted-foreground">Evaluation Portal</p>
        </div>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 space-y-1 p-2.5" aria-label="Admin Navigation">
        <p className="px-2 py-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
          Navigation
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const isActive =
            location.pathname === item.path ||
            location.pathname.startsWith(`${item.path}/`) ||
            (item.id === 'candidate-details' && location.pathname.includes('/admin/candidates/'))

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id)
                navigate(item.path)
              }}
              className={cn(
                'group flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left text-xs font-medium transition-colors',
                isActive
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
            >
              <Icon
                className={cn(
                  'size-4 shrink-0',
                  isActive ? 'text-primary-foreground' : 'text-muted-foreground group-hover:text-foreground',
                )}
              />
              <div className="min-w-0 flex-1">
                <span className="block truncate leading-tight">{item.label}</span>
                <span
                  className={cn(
                    'block truncate text-[10px]',
                    isActive ? 'text-primary-foreground/80' : 'text-muted-foreground/70',
                  )}
                >
                  {item.description}
                </span>
              </div>
              {isActive && <ChevronRight className="size-3.5 opacity-80" />}
            </button>
          )
        })}
      </nav>

      {/* Footer */}
      <div className="space-y-2 border-t border-border p-3">
        <div className="text-[11px] text-muted-foreground">
          <p className="truncate font-medium text-foreground" title={email ?? undefined}>
            {email}
          </p>
          <div className="flex items-center justify-between">
            <a href="/company" className="hover:text-foreground" title="The company portal: tests and results only">
              Admin · open company portal
            </a>
            <button
              type="button"
              onClick={() => void services.auth.signOut()}
              className="rounded px-1 py-0.5 hover:bg-accent hover:text-foreground"
            >
              Sign out
            </button>
          </div>
        </div>
        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
          <span className="truncate">Theme</span>
          <button
            type="button"
            onClick={toggleTheme}
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            {theme === 'dark' ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
          </button>
        </div>
      </div>
    </aside>
  )
}
