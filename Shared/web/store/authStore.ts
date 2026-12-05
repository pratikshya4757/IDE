import type { Session, User } from '@supabase/supabase-js'
import { create } from 'zustand'

import { services } from '@/services'

export type AuthView = 'signin' | 'signup' | 'forgot'

/**
 * Who is using the IDE. There is no guest access: the IDE is shown only when
 * `session` is set, otherwise the full-window login page is.
 */
interface AuthState {
  session: Session | null
  /** True until the stored session has been checked on startup. */
  loading: boolean
  /** One-off message for the login page (e.g. after an expired session). */
  notice: string | null
}

export const useAuthStore = create<AuthState>()(() => ({
  session: null,
  loading: true,
  notice: null,
}))

let started = false

/** Load the persisted session and follow changes. Idempotent. */
export function initAuth(): void {
  if (started) return
  started = true
  void services.auth.getSession().then(
    (session) => useAuthStore.setState({ session, loading: false }),
    () => useAuthStore.setState({ loading: false }),
  )
  // Fires on sign-in (including the return from an OAuth redirect), sign-out and token refresh.
  services.auth.onSessionChange((session) => {
    useAuthStore.setState((s) => ({ session, loading: false, notice: session ? null : s.notice }))
  })
}

/**
 * The server rejected our session (expired, revoked, or an account type that is
 * not allowed): drop the
 * local session so the login page is shown, with an explanation.
 */
export async function handleSessionExpired(
  notice = 'Your session has expired. Please sign in again.',
): Promise<void> {
  useAuthStore.setState({ notice })
  await services.auth.signOut()
}

export interface UserProfile {
  name: string
  email: string
  initials: string
  avatarUrl: string | null
}

export function profileOf(user: User): UserProfile {
  const meta = user.user_metadata as Record<string, unknown>
  const email = user.email ?? ''
  const pick = (key: string) => (typeof meta[key] === 'string' && meta[key] ? (meta[key] as string) : null)
  const name = pick('full_name') ?? pick('name') ?? pick('user_name') ?? email.split('@')[0] ?? 'User'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const initials = ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '')).toUpperCase() || 'U'
  return { name, email, initials, avatarUrl: pick('avatar_url') ?? pick('picture') }
}
