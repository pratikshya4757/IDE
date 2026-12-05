import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Loader2, LogOut } from 'lucide-react'

import { AccountLayout, Section } from '@/components/account/AccountLayout'
import { FIELD, errorText } from '@/components/tests/ui'
import { Button } from '@/components/ui/button'
import { services } from '@/services'
import { profileOf, useAuthStore } from '@/store/authStore'
import type { StudentTest } from '@/types/tests'

const NAME_MIN = 2
const NAME_MAX = 100

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const formatDate = (iso: string | undefined | null) => (iso ? dateFormat.format(new Date(iso)) : '—')

const SIGN_IN_METHODS: Record<string, string> = {
  email: 'Email sign-in link',
  google: 'Google',
  github: 'GitHub',
}

/** The signed-in student's account: display name, account details and test progress. */
export function ProfilePage() {
  const session = useAuthStore((s) => s.session)
  if (!session) return null // RequireSession renders the login page instead
  const user = session.user
  const profile = profileOf(user)
  const provider = typeof user.app_metadata?.provider === 'string' ? user.app_metadata.provider : 'email'

  return (
    <AccountLayout title="Profile">
      <Section title="Your name" description="Shown on your account and to the people who review your tests.">
        {/* Remounted when the saved name changes, so the field never shows a stale value. */}
        <NameForm key={profile.name} currentName={profile.name} />
      </Section>

      <Section title="Account">
        <dl className="grid grid-cols-[9rem_1fr] gap-y-2 text-xs">
          <dt className="text-muted-foreground">Email</dt>
          <dd className="font-medium break-all">{profile.email}</dd>
          <dt className="text-muted-foreground">Sign-in method</dt>
          <dd>{SIGN_IN_METHODS[provider] ?? provider}</dd>
          <dt className="text-muted-foreground">Member since</dt>
          <dd>{formatDate(user.created_at)}</dd>
          <dt className="text-muted-foreground">Last signed in</dt>
          <dd>{formatDate(user.last_sign_in_at)}</dd>
        </dl>
        <p className="text-xs text-muted-foreground">
          Tests are assigned to this email address. To use a different email, sign out and sign in with it.
        </p>
      </Section>

      <TestProgress />

      <Section title="Sign out" description="You can sign in again at any time with an email link.">
        <Button variant="outline" onClick={() => void services.auth.signOut()}>
          <LogOut />
          Sign out
        </Button>
      </Section>
    </AccountLayout>
  )
}

function NameForm({ currentName }: { currentName: string }) {
  const [name, setName] = useState(currentName)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null)

  const trimmed = name.trim()
  const invalid =
    trimmed.length < NAME_MIN
      ? `Use at least ${NAME_MIN} characters.`
      : trimmed.length > NAME_MAX
        ? `Use at most ${NAME_MAX} characters.`
        : null

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (invalid) return setMessage({ text: invalid, failed: true })
    setSaving(true)
    setMessage(null)
    const result = await services.auth.updateProfile({ fullName: trimmed })
    setSaving(false)
    setMessage(result.ok ? { text: 'Name saved.', failed: false } : { text: result.message, failed: true })
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-2">
      <label className="block max-w-sm space-y-1 text-xs font-medium">
        Full name
        <input
          className={FIELD}
          value={name}
          autoComplete="name"
          maxLength={NAME_MAX + 20}
          aria-invalid={message?.failed || undefined}
          onChange={(e) => {
            setName(e.target.value)
            setMessage(null)
          }}
        />
      </label>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={saving || trimmed === currentName}>
          {saving && <Loader2 className="animate-spin" />}
          Save name
        </Button>
        {message && (
          <p role={message.failed ? 'alert' : 'status'} className={message.failed ? 'text-xs text-destructive' : 'text-xs text-emerald-500'}>
            {message.text}
          </p>
        )}
      </div>
    </form>
  )
}

/** Counts only: scores are deliberately visible to the admin alone. */
function TestProgress() {
  const [tests, setTests] = useState<StudentTest[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    services.tests.list().then(setTests, (e) => setError(errorText(e)))
  }, [])

  const count = (state: StudentTest['state']) => tests?.filter((t) => t.state === state).length ?? 0

  return (
    <Section title="Tests" description="Scores are shared with the reviewers, not shown here.">
      {error && <p className="text-xs text-destructive">Could not load your tests: {error}</p>}
      {!tests && !error && <p className="text-xs text-muted-foreground">Loading…</p>}
      {tests && (
        <div className="grid grid-cols-3 gap-3">
          <Stat label="Not started" value={count('new')} />
          <Stat label="In progress" value={count('in_progress')} />
          <Stat label="Submitted" value={count('submitted')} />
        </div>
      )}
      <Button variant="outline" asChild>
        <Link to="/student/tests">Go to your tests</Link>
      </Button>
    </Section>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-border px-3 py-2">
      <p className="text-lg font-bold tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  )
}
