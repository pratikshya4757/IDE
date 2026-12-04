import { useEffect, useState, type FormEvent } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { Building2, LogOut, Moon, Sun } from 'lucide-react'

import { CARD, FIELD, errorText } from '@/components/company/ui'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { services } from '@/services'
import { useUiStore } from '@/store/uiStore'

/**
 * The company dashboard. Nothing in it is shown until the server confirms the
 * sign-in, and the server refuses every company request without it.
 */
export function CompanyApp() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null)

  useEffect(() => {
    const stop = services.company.onSignedOut(() => setSignedIn(false))
    services.company.isSignedIn().then(setSignedIn, () => setSignedIn(false))
    return () => void stop()
  }, [])

  if (signedIn === null) return <div className="h-full bg-background" aria-busy="true" />
  if (!signedIn) return <CompanyLogin onSignedIn={() => setSignedIn(true)} />

  const signOut = () => services.company.signOut().finally(() => setSignedIn(false))
  return (
    <div data-no-ide-shortcuts className="flex h-full flex-col bg-background text-foreground">
      <header className="flex h-12 shrink-0 items-center gap-4 border-b border-border bg-chrome px-4">
        <span className="flex items-center gap-2 text-xs font-bold">
          <Building2 className="size-4.5 text-primary" />
          Company Dashboard
        </span>
        <nav className="flex gap-1" aria-label="Company">
          {[
            ['/company/tests', 'Tests'],
            ['/company/results', 'Results'],
          ].map(([to, label]) => (
            <NavLink
              key={to}
              to={to!}
              className={({ isActive }) =>
                cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium',
                  isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent',
                )
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeButton />
          <Button variant="outline" size="sm" onClick={() => void signOut()}>
            <LogOut />
            Sign out
          </Button>
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto bg-surface/40">
        <div className="mx-auto max-w-4xl space-y-4 p-6">
          <Outlet />
        </div>
      </main>
    </div>
  )
}

function ThemeButton() {
  const theme = useUiStore((s) => s.theme)
  const toggleTheme = useUiStore((s) => s.toggleTheme)
  return (
    <Button variant="ghost" size="icon" aria-label="Switch theme" onClick={toggleTheme}>
      {theme === 'dark' ? <Sun /> : <Moon />}
    </Button>
  )
}

function CompanyLogin({ onSignedIn }: { onSignedIn: () => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await services.company.signIn(username.trim(), password)
      onSignedIn()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  return (
    <div data-no-ide-shortcuts className="flex h-full items-center justify-center bg-background p-4 text-foreground">
      <form onSubmit={(e) => void submit(e)} className={cn(CARD, 'w-full max-w-sm space-y-3')}>
        <div>
          <h1 className="flex items-center gap-2 text-base font-bold">
            <Building2 className="size-5 text-primary" />
            Company sign in
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">Only the company account can open this dashboard.</p>
        </div>
        <label className="block space-y-1 text-xs font-medium">
          Username
          <input className={FIELD} autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} />
        </label>
        <label className="block space-y-1 text-xs font-medium">
          Password
          <input
            className={FIELD}
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </div>
  )
}
