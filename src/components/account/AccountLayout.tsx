import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'

import { AccountControl } from '@/components/auth/UserMenu'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const TABS = [
  { to: '/student/profile', label: 'Profile' },
  { to: '/student/settings', label: 'Settings' },
]

/** Frame shared by the Profile and Settings pages (same header as the Tests page). */
export function AccountLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div data-no-ide-shortcuts className="flex h-full flex-col bg-background text-foreground">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border bg-chrome px-4">
        <nav aria-label="Account" className="flex items-center gap-1">
          {TABS.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={({ isActive }) =>
                cn(
                  'rounded-md px-2.5 py-1 text-sm font-semibold transition-colors',
                  isActive ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground',
                )
              }
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <Button variant="outline" asChild>
            <Link to="/student">Back to the code editor</Link>
          </Button>
          <AccountControl />
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-4 p-6">
          <h1 className="text-xl font-bold tracking-tight">{title}</h1>
          {children}
        </div>
      </main>
    </div>
  )
}

/** A titled card section. */
export function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-sm">
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  )
}
