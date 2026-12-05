import { useState } from 'react'
import { Loader2, UserPlus } from 'lucide-react'

import { CARD, FIELD, errorText } from '@/components/tests/ui'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { services } from '@/services'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Emails from free text: one per line, or separated by commas, semicolons or spaces. */
function parseEmails(text: string): string[] {
  return [...new Set(text.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))]
}

interface AssignmentFieldProps {
  emails: string[]
  /** False: every signed-in student may take the test. */
  restricted: boolean
  onChange: (emails: string[]) => void
  onRestrictedChange: (restricted: boolean) => void
}

/**
 * Who may take the test. The server treats an empty list as "everyone", so the
 * editor refuses to save "Only assigned candidates" with no emails (see TestEditor).
 */
export function AssignmentField({ emails, restricted, onChange, onRestrictedChange }: AssignmentFieldProps) {
  // The raw text is kept so typing a separator does not reformat what the admin is writing.
  const [text, setText] = useState(() => emails.join('\n'))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const invalid = emails.filter((e) => !EMAIL.test(e))

  const update = (next: string) => {
    setText(next)
    onChange(parseEmails(next))
  }

  async function addAllCandidates() {
    setLoading(true)
    setError(null)
    try {
      const candidates = await services.admin.listCandidates()
      const merged = parseEmails([text, ...candidates.map((c) => c.email)].join('\n'))
      update(merged.join('\n'))
    } catch (e) {
      setError(errorText(e))
    } finally {
      setLoading(false)
    }
  }

  return (
    <fieldset className={cn(CARD, 'space-y-3')}>
      <legend className="sr-only">Who can take this test</legend>
      <p className="text-xs font-medium">Who can take this test</p>
      <div className="flex flex-wrap gap-4 text-xs">
        <label className="flex items-center gap-2">
          <input type="radio" name="audience" checked={!restricted} onChange={() => onRestrictedChange(false)} />
          Every signed-in student
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="audience" checked={restricted} onChange={() => onRestrictedChange(true)} />
          Only assigned candidates
        </label>
      </div>

      {restricted && (
        <div className="space-y-2">
          <label className="block space-y-1 text-xs font-medium">
            Candidate emails (one per line, or separated by commas)
            <textarea
              className={cn(FIELD, 'min-h-24 font-mono')}
              value={text}
              placeholder={'ada@example.com\ngrace@example.com'}
              spellCheck={false}
              onChange={(e) => update(e.target.value)}
            />
          </label>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="text-muted-foreground">
              {emails.length} {emails.length === 1 ? 'candidate' : 'candidates'} assigned. Candidates sign in with this
              email to see the test.
            </span>
            <Button variant="outline" size="sm" type="button" onClick={() => void addAllCandidates()} disabled={loading}>
              {loading ? <Loader2 className="animate-spin" /> : <UserPlus />}
              Add all candidates
            </Button>
          </div>
          {emails.length === 0 && (
            <p className="text-xs text-amber-500">Add at least one email, or choose "Every signed-in student".</p>
          )}
          {invalid.length > 0 && (
            <p className="text-xs text-destructive">Not valid email addresses: {invalid.join(', ')}</p>
          )}
          {error && <p className="text-xs text-destructive">Could not load candidates: {error}</p>}
        </div>
      )}
    </fieldset>
  )
}
