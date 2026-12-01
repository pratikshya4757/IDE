import { useEffect, useState, type FormEvent, type ReactNode } from 'react'

import {
  AuthField,
  FormMessage,
  GitHubIcon,
  GoogleIcon,
  LinkButton,
  OrDivider,
  PrimaryButton,
  SecondaryButton,
} from '@/components/auth/AuthFields'
import { AUTH_METHODS } from '@/config/auth'
import { services } from '@/services'
import type { OAuthProvider } from '@/services/auth/authService'
import type { AuthView } from '@/store/authStore'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const MIN_PASSWORD = 8
const RESEND_COOLDOWN_SECONDS = 60

const validateEmail = (v: string) => (!v.trim() ? 'Enter your email address.' : !EMAIL.test(v.trim()) ? 'Enter a valid email address.' : undefined)

/**
 * The sign in / sign up / reset forms, shared by the full-window login page
 * (and reusable in a dialog). The container renders the title and owns the view.
 */
export function AuthForm({ view, onSwitch }: { view: AuthView; onSwitch: (view: AuthView) => void }) {
  // `key` resets each form (fields and errors) when switching views.
  if (view === 'signup') return <SignUpForm key='signup' onSwitch={onSwitch} />
  if (view === 'forgot') return <ForgotForm key='forgot' onSwitch={onSwitch} />
  return <SignInForm key='signin' onSwitch={onSwitch} />
}

interface FormProps {
  onSwitch: (view: AuthView) => void
}

/* ------------------------------------------------------------------ */
/* Magic-link sign in (email only, no password)                       */
/* ------------------------------------------------------------------ */

function SignInForm({ onSwitch: _onSwitch }: FormProps) {
  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)
  // Seconds until another link may be requested (after a send, or when the server says wait).
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  async function send(event?: FormEvent) {
    event?.preventDefault()
    if (loading || cooldown > 0) return
    const invalid = validateEmail(email)
    setEmailError(invalid)
    setFormError(null)
    if (invalid) return

    setLoading(true)
    const result = await services.auth.signInWithMagicLink(email.trim())
    setLoading(false)
    if (!result.ok) {
      setFormError(result.message)
      if (result.retryAfterSeconds) setCooldown(result.retryAfterSeconds)
    } else {
      setSent(true)
      setCooldown(RESEND_COOLDOWN_SECONDS)
    }
  }

  if (sent) {
    return (
      <div className="flex flex-col gap-4">
        {formError ? (
          <FormMessage tone="error">{formError}</FormMessage>
        ) : (
          <FormMessage tone="success">
            We sent a sign-in link to <span className="font-medium">{email.trim()}</span>. Open it to access your workspace.
          </FormMessage>
        )}
        <PrimaryButton type="button" loading={loading} disabled={loading || cooldown > 0} onClick={() => void send()}>
          {cooldown > 0 ? `Resend link in ${cooldown}s` : 'Resend link'}
        </PrimaryButton>
        <LinkButton onClick={() => { setSent(false); setEmail(''); setFormError(null) }}>Use a different email</LinkButton>
      </div>
    )
  }

  return (
    <form onSubmit={send} noValidate className="flex flex-col gap-4">
      {formError && <FormMessage tone="error">{formError}</FormMessage>}
      <AuthField
        label="Email"
        type="email"
        name="email"
        autoComplete="email"
        inputMode="email"
        placeholder="you@example.com"
        autoFocus
        value={email}
        disabled={loading}
        error={emailError}
        onChange={(e) => setEmail(e.target.value)}
      />
      <PrimaryButton loading={loading} disabled={loading || cooldown > 0} className="mt-1">
        {cooldown > 0 ? `Try again in ${cooldown}s` : 'Send sign-in link'}
      </PrimaryButton>
    </form>
  )
}

/* ------------------------------------------------------------------ */
/* Sign up                                                            */
/* ------------------------------------------------------------------ */

function SignUpForm({ onSwitch }: FormProps) {
  const [values, setValues] = useState({ fullName: '', email: '', password: '', confirm: '' })
  const [errors, setErrors] = useState<Partial<Record<keyof typeof values, string>>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmationSentTo, setConfirmationSentTo] = useState<string | null>(null)
  const [pending, setPending] = useState<'password' | OAuthProvider | null>(null)
  const busy = pending !== null

  const set = (key: keyof typeof values) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [key]: e.target.value }))

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const next: typeof errors = {
      fullName: values.fullName.trim().length < 2 ? 'Enter your full name.' : undefined,
      email: validateEmail(values.email),
      password:
        values.password.length < MIN_PASSWORD ? `Use at least ${MIN_PASSWORD} characters.` : undefined,
      confirm: !values.confirm
        ? 'Confirm your password.'
        : values.confirm !== values.password
          ? 'Passwords do not match.'
          : undefined,
    }
    setErrors(next)
    setFormError(null)
    if (Object.values(next).some(Boolean)) return

    setPending('password')
    const result = await services.auth.signUp({
      fullName: values.fullName.trim(),
      email: values.email.trim(),
      password: values.password,
    })
    setPending(null)
    if (!result.ok) setFormError(result.message)
    else if (result.needsConfirmation) setConfirmationSentTo(values.email.trim())
  }

  if (confirmationSentTo) {
    return (
      <div className="flex flex-col gap-4">
        <FormMessage tone="success">
          We sent a confirmation link to <span className="font-medium">{confirmationSentTo}</span>. Open it to activate
          your account, then sign in.
        </FormMessage>
        <PrimaryButton type="button" onClick={() => onSwitch('signin')}>
          Back to sign in
        </PrimaryButton>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {formError && <FormMessage tone="error">{formError}</FormMessage>}
      <AuthField
        label="Full name"
        name="name"
        autoComplete="name"
        placeholder="Ada Lovelace"
        autoFocus
        value={values.fullName}
        disabled={busy}
        error={errors.fullName}
        onChange={set('fullName')}
      />
      <AuthField
        label="Email"
        type="email"
        name="email"
        autoComplete="email"
        inputMode="email"
        placeholder="you@example.com"
        value={values.email}
        disabled={busy}
        error={errors.email}
        onChange={set('email')}
      />
      <PrimaryButton loading={pending === 'password'} disabled={busy} className="mt-1">
        Create account
      </PrimaryButton>

      <OAuthSection pending={pending} setPending={setPending} onError={setFormError} />

      <SwitchLine prompt="Already have an account?" action="Sign in" disabled={busy} onClick={() => onSwitch('signin')} />
    </form>
  )
}

/* ------------------------------------------------------------------ */
/* Forgot password                                                    */
/* ------------------------------------------------------------------ */

function ForgotForm({ onSwitch }: FormProps) {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const invalid = validateEmail(email)
    setError(invalid)
    setFormError(null)
    if (invalid) return

    setLoading(true)
    const result = await services.auth.sendPasswordReset(email.trim())
    setLoading(false)
    if (result.ok) setSentTo(email.trim())
    else setFormError(result.message)
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {formError && <FormMessage tone="error">{formError}</FormMessage>}
      {sentTo ? (
        <FormMessage tone="success">
          If an account exists for <span className="font-medium">{sentTo}</span>, a password reset link is on its way.
        </FormMessage>
      ) : (
        <>
          <AuthField
            label="Email"
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            placeholder="you@example.com"
            autoFocus
            value={email}
            disabled={loading}
            error={error}
            onChange={(e) => setEmail(e.target.value)}
          />
          <PrimaryButton loading={loading} className="mt-1">
            Send reset link
          </PrimaryButton>
        </>
      )}
      <div className="text-center">
        <LinkButton disabled={loading} onClick={() => onSwitch('signin')}>
          Back to sign in
        </LinkButton>
      </div>
    </form>
  )
}

/* ------------------------------------------------------------------ */
/* Shared                                                             */
/* ------------------------------------------------------------------ */

/** Sign-in with external providers only (used when email + password is disabled). */
export function ProviderSignIn() {
  const [pending, setPending] = useState<'password' | OAuthProvider | null>(null)
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="flex flex-col gap-4">
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <OAuthSection pending={pending} setPending={setPending} onError={setError} standalone />
    </div>
  )
}

function OAuthSection({
  pending,
  setPending,
  onError,
  standalone = false,
}: {
  pending: 'password' | OAuthProvider | null
  setPending: (p: 'password' | OAuthProvider | null) => void
  onError: (message: string | null) => void
  /** Rendered on its own (no "or continue with" divider above). */
  standalone?: boolean
}) {
  async function start(provider: OAuthProvider) {
    onError(null)
    setPending(provider)
    const result = await services.auth.signInWithProvider(provider)
    // On success the browser is navigating to the provider; keep the loading state.
    if (!result.ok) {
      setPending(null)
      onError(result.message)
    }
  }

  const all: { id: OAuthProvider; label: string; icon: ReactNode }[] = [
    { id: 'google', label: 'Continue with Google', icon: <GoogleIcon /> },
    { id: 'github', label: 'Continue with GitHub', icon: <GitHubIcon /> },
  ]
  const providers = all.filter(({ id }) => AUTH_METHODS[id])
  if (providers.length === 0) return null

  return (
    <>
      {!standalone && <OrDivider label="or continue with" />}
      <div className="flex flex-col gap-2.5">
        {providers.map(({ id, label, icon }) => (
          <SecondaryButton key={id} loading={pending === id} disabled={pending !== null} onClick={() => void start(id)}>
            {pending === id ? null : icon}
            {label}
          </SecondaryButton>
        ))}
      </div>
    </>
  )
}

function SwitchLine({ prompt, action, disabled, onClick }: { prompt: string; action: string; disabled: boolean; onClick: () => void }) {
  return (
    <p className="text-center text-[13px] text-auth-muted">
      {prompt}{' '}
      <LinkButton disabled={disabled} onClick={onClick}>
        {action}
      </LinkButton>
    </p>
  )
}
