/**
 * ============================================================================
 * SHARED · Sign-in gates for the three portals
 * ============================================================================
 *
 * Two gates are stacked in App.tsx in front of every portal:
 *
 *   1. <RequireSession>  →  "Is anyone signed in?"
 *        no  → the sign-in page (email link) is shown in place
 *        yes → continue
 *
 *   2. <StaffGate allow=[...]>  →  "Is this account allowed in this portal?"
 *        (only for /company and /admin; students only need step 1)
 *        asks the server GET /api/v1/staff/me, then:
 *          not staff                     → "No access" screen
 *          staff, but wrong portal       → sent to the portal they can use
 *          allowed                       → the portal is shown
 *
 * Who goes where:
 *   /student → any signed-in account
 *   /company → role "company" or "admin"
 *   /admin   → role "admin" only  (a company account is sent to /company)
 *
 * These gates only decide what the browser shows. The server checks the same
 * rules again on every request (Shared/server/middleware/staff.ts).
 */
import { useEffect, type ReactNode } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'

import { services } from '@/services'
import { useAuthStore } from '@shared/store/authStore'
import { useStaffStore } from '@shared/store/staffStore'
import type { StaffRole } from '@shared/types/tests'
import { Button } from '@shared/ui/button'

/* ---------------------------------------------------------------------------
 * Gate 1 · RequireSession
 * While the stored session is loading nothing is shown (no flash of the sign-in
 * page). Without a session the `fallback` (the sign-in page) is shown at the
 * same address, so after signing in the visitor lands where they wanted to go.
 * ------------------------------------------------------------------------- */
export function RequireSession({ fallback }: { fallback: ReactNode }) {
  const session = useAuthStore((s) => s.session)
  const loading = useAuthStore((s) => s.loading)

  if (loading) return <div className="h-full bg-background" aria-busy="true" />
  if (!session) return <>{fallback}</>
  return <Outlet />
}

/* ---------------------------------------------------------------------------
 * Gate 2 · StaffGate
 * `allow`: the roles that may open this portal.
 * `elsewhere`: where a staff member with another role is sent instead
 *              (e.g. a company account that opens /admin goes to /company).
 * `children`: the portal's layout (sidebar + pages).
 * ------------------------------------------------------------------------- */
export function StaffGate({
  allow,
  elsewhere,
  children,
}: {
  allow: readonly StaffRole[]
  elsewhere: string
  children: ReactNode
}) {
  const userId = useAuthStore((s) => s.session?.user.id)
  const userEmail = useAuthStore((s) => s.session?.user.email)
  const { status, role, message, check } = useStaffStore()

  // Ask the server again whenever a different account signs in.
  useEffect(() => {
    if (userId) void check()
  }, [userId, check])

  // Still waiting for the server's answer.
  if (status === 'idle' || status === 'checking') return <div className="h-full bg-background" aria-busy="true" />

  // A staff member in the wrong portal: send them to the one they can use.
  if (status === 'ready' && role && !allow.includes(role)) return <Navigate to={elsewhere} replace />

  // Not staff at all, or the check itself failed (server down, network).
  if (status === 'denied' || status === 'error') {
    return (
      <div className="flex h-full items-center justify-center bg-background p-6">
        <div className="max-w-md space-y-4 rounded-lg border border-border bg-surface p-6 text-sm">
          <div className="flex items-center gap-2 font-semibold">
            <ShieldAlert className="size-5 text-destructive" />
            {status === 'denied' ? 'No access to this portal' : 'Could not check your access'}
          </div>
          <p className="text-muted-foreground">
            {status === 'denied' ? (
              <>
                You are signed in as <span className="font-medium text-foreground">{userEmail}</span>, which is not an
                admin or company account. Ask an admin to add your email.
              </>
            ) : (
              message
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            {status === 'error' && <Button onClick={() => void check()}>Try again</Button>}
            <Button variant="outline" asChild>
              <a href="/student">Go to the coding workspace</a>
            </Button>
            <Button variant="ghost" onClick={() => void services.auth.signOut()}>
              Sign in with another account
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return <>{children}</>
}
