import type { AuthError, Session } from '@supabase/supabase-js'

import { supabase } from '@/lib/supabase'

import { ApiError, type HttpClient } from '../api/httpClient'

/**
 * Authentication service. UI components depend on this interface, not on the
 * Supabase SDK, so the provider can change without touching the modal.
 */

export type OAuthProvider = 'google' | 'github'

export type AuthResult =
  | { ok: true; session: Session | null; /** Sign-up succeeded but the email must be confirmed first. */ needsConfirmation?: boolean }
  | { ok: false; message: string; /** Set when the server asks the user to wait. */ retryAfterSeconds?: number }

export interface AuthService {
  getSession(): Promise<Session | null>
  onSessionChange(listener: (session: Session | null) => void): () => void
  signIn(email: string, password: string): Promise<AuthResult>
  signUp(input: { fullName: string; email: string; password: string }): Promise<AuthResult>
  signInWithProvider(provider: OAuthProvider): Promise<AuthResult>
  sendPasswordReset(email: string): Promise<AuthResult>
  /** Passwordless: the API emails a magic link (over SMTP) to the given address. */
  signInWithMagicLink(email: string): Promise<AuthResult>
  signOut(): Promise<void>
}

/** Provider messages → wording suitable for an assessment platform (and no internals). */
function describe(error: AuthError | Error): string {
  const message = error.message ?? ''
  if (/invalid login credentials/i.test(message)) return 'Incorrect email or password.'
  if (/email not confirmed/i.test(message)) return 'Please confirm your email address before signing in.'
  if (/already registered|already exists/i.test(message)) return 'An account with this email already exists.'
  if (/rate limit|too many/i.test(message)) return 'Too many attempts. Please wait a moment and try again.'
  if (/password.*(at least|should be|weak)/i.test(message)) return 'Please choose a stronger password.'
  if (/provider is not enabled|unsupported provider/i.test(message)) return 'This sign-in method is not available yet.'
  if (/failed to fetch|network|load failed/i.test(message)) return 'Cannot reach the sign-in service. Check your connection.'
  return 'Something went wrong. Please try again.'
}

async function attempt(run: () => Promise<AuthResult>): Promise<AuthResult> {
  try {
    return await run()
  } catch (error) {
    return { ok: false, message: describe(error instanceof Error ? error : new Error(String(error))) }
  }
}

/** `http` is the API client: magic links are sent by the server, not by Supabase's mailer. */
export const createSupabaseAuthService = (http: HttpClient): AuthService => ({
  async getSession() {
    const { data } = await supabase.auth.getSession()
    return data.session
  },

  onSessionChange(listener) {
    // Fires on sign-in, sign-out and token refresh, keeping the access token current.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => listener(session))
    return () => data.subscription.unsubscribe()
  },

  signIn(email, password) {
    return attempt(async () => {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      return error ? { ok: false, message: describe(error) } : { ok: true, session: data.session }
    })
  },

  signUp({ fullName, email, password }) {
    return attempt(async () => {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName }, emailRedirectTo: window.location.origin },
      })
      if (error) return { ok: false, message: describe(error) }
      // With email confirmation on, an existing address returns a user with no identities.
      if (data.user && data.user.identities?.length === 0) {
        return { ok: false, message: 'An account with this email already exists.' }
      }
      return { ok: true, session: data.session, needsConfirmation: data.session === null }
    })
  },

  signInWithProvider(provider) {
    return attempt(async () => {
      // Redirects the browser to the provider; the session is picked up on return.
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: window.location.origin },
      })
      return error ? { ok: false, message: describe(error) } : { ok: true, session: null }
    })
  },

  async signInWithMagicLink(email) {
    try {
      // The link lands back here; supabase-js picks the session up from the URL.
      await http.post('/auth/magic-link', { email, redirectTo: window.location.origin })
      return { ok: true, session: null }
    } catch (error) {
      if (!(error instanceof ApiError)) return { ok: false, message: describe(error as Error) }
      if (error.status === 0) return { ok: false, message: 'Cannot reach the sign-in service. Check your connection.' }
      return { ok: false, message: error.message, retryAfterSeconds: error.retryAfterSeconds ?? undefined }
    }
  },

  sendPasswordReset(email) {
    return attempt(async () => {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
      return error ? { ok: false, message: describe(error) } : { ok: true, session: null }
    })
  },

  async signOut() {
    await supabase.auth.signOut()
  },
})
