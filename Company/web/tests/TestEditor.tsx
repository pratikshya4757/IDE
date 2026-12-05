import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { CheckCircle2, Loader2, Mail, Plus, ShieldCheck, Trash2, XCircle } from 'lucide-react'

import { AssignmentField } from '@company/tests/AssignmentField'
import { CARD, FIELD, errorText } from '@shared/tests/ui'
import { CodeAnswer } from '@shared/tests/CodeAnswer'
import { usePortalBase } from '@shared/tests/portalPath'
import { Button } from '@shared/ui/button'
import { LANGUAGES, type LanguageId } from '@shared/config/languages'
import { cn } from '@shared/lib/utils'
import { services } from '@/services'
import type {
  CodingQuestion,
  McqQuestion,
  Question,
  QuestionState,
  TestDetail,
  TestDraft,
  Verification,
} from '@shared/types/tests'

const ALL_LANGUAGES = Object.keys(LANGUAGES) as LanguageId[]

const newMcq = (): McqQuestion => ({ id: crypto.randomUUID(), type: 'mcq', prompt: '', marks: 1, options: ['', ''], correct: [] })

const newCoding = (): CodingQuestion => ({
  id: crypto.randomUUID(),
  type: 'coding',
  prompt: '',
  marks: 10,
  languages: ALL_LANGUAGES,
  solution: { language: 'python', code: '' },
  testCases: [{ input: '', expected: '', hidden: false }],
})

/** What the server holds for this test: states and verification results come from here. */
interface Saved {
  published: boolean
  states: Record<string, QuestionState>
  verifications: Record<string, Verification>
  problems: string[]
  /** The saved assigned emails, and when each was last emailed an invitation. */
  assigned: string[]
  invitations: Record<string, string>
}

const savedFrom = ({ test, states, problems }: TestDetail): Saved => ({
  published: test.published,
  states,
  verifications: test.verifications,
  problems,
  assigned: test.assignedEmails ?? [],
  invitations: test.invitations ?? {},
})

/** The editable part of a saved test. Tests saved before assignment existed have no emails. */
const draftFrom = ({ test }: TestDetail): TestDraft => ({
  title: test.title,
  durationMinutes: test.durationMinutes,
  assignedEmails: test.assignedEmails ?? [],
  questions: test.questions,
})

export function TestEditor() {
  const { id } = useParams()
  // Remounted per test, so one test's unsaved edits never appear under another.
  return <Editor key={id ?? 'new'} testId={id ?? null} />
}

function Editor({ testId }: { testId: string | null }) {
  const navigate = useNavigate()
  // "/company" or "/admin": the editor is shown in both portals.
  const base = usePortalBase()
  const [draft, setDraft] = useState<TestDraft | null>(
    testId ? null : { title: '', durationMinutes: 30, assignedEmails: [], questions: [] },
  )
  // "Only assigned candidates" is chosen separately: an empty list means everyone on the server.
  const [restricted, setRestricted] = useState(false)
  const [saved, setSaved] = useState<Saved | null>(null)
  const [dirty, setDirty] = useState(!testId)
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  // A fresh editor model per visit, so unsaved text from an earlier visit never reappears.
  const [visit] = useState(() => crypto.randomUUID())

  useEffect(() => {
    if (!testId) return
    services.company.getTest(testId).then(
      (detail) => {
        setDraft(draftFrom(detail))
        setRestricted(detail.test.assignedEmails.length > 0)
        setSaved(savedFrom(detail))
      },
      (e) => setMessage({ text: errorText(e), failed: true }),
    )
  }, [testId])

  if (!draft) return <p className="p-6 text-xs text-muted-foreground">{message?.text ?? 'Loading…'}</p>

  const change = (patch: Partial<TestDraft>) => {
    setDraft({ ...draft, ...patch })
    setDirty(true)
    setMessage(null)
  }
  const setQuestion = (index: number, question: Question) =>
    change({ questions: draft.questions.map((q, i) => (i === index ? question : q)) })

  const fail = (e: unknown) => setMessage({ text: errorText(e), failed: true })

  /** Saves the test. A new test is created and its page reopened under its own address. */
  async function save(): Promise<string | null> {
    if (restricted && draft!.assignedEmails.length === 0) {
      throw new Error('Add at least one candidate email, or choose "Every signed-in student".')
    }
    // "Every signed-in student" sends no emails, even if some were typed before switching.
    const detail = await services.company.saveTest(testId, { ...draft!, assignedEmails: restricted ? draft!.assignedEmails : [] })
    setDirty(false)
    if (!testId) {
      navigate(`${base}/tests/${detail.test.id}`, { replace: true })
      return null
    }
    setSaved(savedFrom(detail))
    return detail.test.id
  }

  async function saveOnly() {
    setBusy('save')
    try {
      const id = await save()
      const withdrawn = id && saved?.published && !savedFrom((await services.company.getTest(id))).published
      if (id) {
        setMessage({
          text: withdrawn ? 'Saved. The test is hidden again until its coding questions are verified.' : 'Saved.',
          failed: false,
        })
      }
    } catch (e) {
      fail(e)
    } finally {
      setBusy(null)
    }
  }

  async function verify(question: CodingQuestion, fillBlank: boolean) {
    setBusy(question.id)
    try {
      const id = dirty || !testId ? await save() : testId
      if (!id) return // a new test was just created and reopened; check again from there
      const result = await services.company.verify(id, question.id, fillBlank)
      setSaved(savedFrom(result))
      // Outputs filled from the solution come back in the saved test.
      setDraft(draftFrom(result))
      setDirty(false)
      setMessage({
        text: result.verification.passed ? 'The solution passes every test case.' : 'The solution fails some test cases.',
        failed: !result.verification.passed,
      })
    } catch (e) {
      fail(e)
    } finally {
      setBusy(null)
    }
  }

  async function setOpen(open: boolean) {
    if (!testId) return
    setBusy('publish')
    try {
      const detail = await services.company.setPublished(testId, open)
      setSaved(savedFrom(detail))
      setMessage({ text: open ? 'Open to students.' : 'Hidden from students.', failed: false })
    } catch (e) {
      fail(e)
    } finally {
      setBusy(null)
    }
  }

  /** Emails the students not invited yet; once all are, sends everyone a fresh link. */
  async function invite() {
    if (!testId || !saved) return
    const notInvited = saved.assigned.filter((email) => !saved.invitations[email])
    setBusy('invite')
    try {
      const result = await services.company.invite(testId, notInvited.length > 0 ? notInvited : saved.assigned)
      setSaved(savedFrom(result))
      const sent = result.sent.length
      const failed = result.failed.map((f) => `${f.email} (${f.reason})`).join('; ')
      setMessage({
        text: `${sent} invitation${sent === 1 ? '' : 's'} sent.${failed ? ` Not sent: ${failed}` : ''}`,
        failed: result.failed.length > 0,
      })
    } catch (e) {
      fail(e)
    } finally {
      setBusy(null)
    }
  }
  const notInvitedCount = saved ? saved.assigned.filter((email) => !saved.invitations[email]).length : 0

  const total = draft.questions.reduce((sum, q) => sum + (q.marks || 0), 0)
  const codingMarks = draft.questions.filter((q) => q.type === 'coding').reduce((sum, q) => sum + (q.marks || 0), 0)

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6">
      <Link to={`${base}/tests`} className="text-xs text-primary hover:underline">
        ← All tests
      </Link>
      <h2 className="text-xl font-bold tracking-tight">{testId ? 'Edit test' : 'New test'}</h2>
      <div className={cn(CARD, 'grid gap-3 sm:grid-cols-[1fr_10rem]')}>
        <label className="space-y-1 text-xs font-medium">
          Title
          <input className={FIELD} value={draft.title} onChange={(e) => change({ title: e.target.value })} />
        </label>
        <label className="space-y-1 text-xs font-medium">
          Duration (minutes)
          <input
            className={FIELD}
            type="number"
            min={1}
            value={draft.durationMinutes || ''}
            onChange={(e) => change({ durationMinutes: Number(e.target.value) })}
          />
        </label>
      </div>

      <AssignmentField
        emails={draft.assignedEmails}
        restricted={restricted}
        onChange={(assignedEmails) => change({ assignedEmails })}
        onRestrictedChange={(next) => {
          setRestricted(next)
          setDirty(true)
          setMessage(null)
        }}
      />

      {draft.questions.map((question, index) => (
        <section key={question.id} className={cn(CARD, 'space-y-3')} aria-label={`Question ${index + 1}`}>
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-semibold">
              {index + 1}. {question.type === 'mcq' ? 'Multiple choice' : 'Coding'}
            </h3>
            {question.type === 'coding' && <StateBadge state={dirty ? 'unsaved' : (saved?.states[question.id] ?? 'unverified')} />}
            <label className="ml-auto flex items-center gap-1.5 text-xs font-medium">
              Marks for this question
              <input
                className={cn(FIELD, 'w-20 font-semibold')}
                aria-label={`Marks for question ${index + 1}`}
                type="number"
                min={1}
                value={question.marks || ''}
                onChange={(e) => setQuestion(index, { ...question, marks: Number(e.target.value) })}
              />
            </label>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Remove question ${index + 1}`}
              onClick={() => change({ questions: draft.questions.filter((_, i) => i !== index) })}
            >
              <Trash2 />
            </Button>
          </div>
          <label className="block space-y-1 text-xs font-medium">
            {question.type === 'mcq' ? 'Question' : 'Problem statement'}
            <textarea
              className={cn(FIELD, 'min-h-20')}
              value={question.prompt}
              onChange={(e) => setQuestion(index, { ...question, prompt: e.target.value })}
            />
          </label>
          {question.type === 'mcq' ? (
            <McqFields question={question} onChange={(q) => setQuestion(index, q)} />
          ) : (
            <CodingFields
              question={question}
              visit={visit}
              checking={busy === question.id}
              anyBusy={busy !== null}
              verification={dirty ? undefined : saved?.verifications[question.id]}
              state={dirty ? 'unverified' : saved?.states[question.id]}
              onChange={(q) => setQuestion(index, q)}
              onVerify={(fillBlank) => void verify(question, fillBlank)}
            />
          )}
        </section>
      ))}

      <div className="flex gap-2">
        <Button variant="outline" onClick={() => change({ questions: [...draft.questions, newMcq()] })}>
          <Plus />
          Add MCQ
        </Button>
        <Button variant="outline" onClick={() => change({ questions: [...draft.questions, newCoding()] })}>
          <Plus />
          Add coding question
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
        <Button disabled={busy !== null || draft.questions.length === 0} onClick={() => void saveOnly()}>
          {busy === 'save' && <Loader2 className="animate-spin" />}
          Save test
        </Button>
        {testId && saved && (
          <Button
            variant={saved.published ? 'secondary' : 'success'}
            disabled={busy !== null || dirty || (!saved.published && saved.problems.length > 0)}
            onClick={() => void setOpen(!saved.published)}
          >
            {saved.published ? 'Hide from students' : 'Open to students'}
          </Button>
        )}
        {testId && saved?.published && saved.assigned.length > 0 && (
          <Button
            variant="outline"
            disabled={busy !== null || dirty}
            title="Emails each assigned student a sign-in link that opens their tests"
            onClick={() => void invite()}
          >
            {busy === 'invite' ? <Loader2 className="animate-spin" /> : <Mail />}
            {notInvitedCount > 0
              ? `Email invitations (${notInvitedCount} not invited)`
              : `Resend invitations (${saved.assigned.length})`}
          </Button>
        )}
        <span className="text-xs text-muted-foreground">
          Total: <strong className="text-foreground">{total} marks</strong> (coding {codingMarks} · MCQ {total - codingMarks})
        </span>
        {message && (
          <span role="status" className={cn('text-xs', message.failed ? 'text-destructive' : 'text-muted-foreground')}>
            {message.text}
          </span>
        )}
      </div>
      {testId && saved && !saved.published && (dirty || saved.problems.length > 0) && (
        <p className="text-xs text-amber-500">
          {dirty ? 'Save the test to open it to students.' : `To open this test: ${saved.problems[0]}`}
        </p>
      )}
    </div>
  )
}

function StateBadge({ state }: { state: QuestionState | 'unsaved' }) {
  const look = {
    verified: ['Verified', 'text-emerald-500'],
    failed: ['Solution fails', 'text-destructive'],
    unverified: ['Not verified', 'text-amber-500'],
    unsaved: ['Unsaved changes', 'text-muted-foreground'],
    ok: ['', ''],
  }[state]
  return <span className={cn('text-xs font-semibold', look[1])}>{look[0]}</span>
}

function McqFields({ question, onChange }: { question: McqQuestion; onChange: (q: McqQuestion) => void }) {
  const { options, correct } = question
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-xs font-medium">Options (tick every correct one)</legend>
      {options.map((option, i) => (
        <div key={i} className="flex items-center gap-2">
          <input
            type="checkbox"
            aria-label={`Option ${i + 1} is correct`}
            checked={correct.includes(i)}
            onChange={(e) =>
              onChange({ ...question, correct: e.target.checked ? [...correct, i] : correct.filter((c) => c !== i) })
            }
          />
          <input
            className={FIELD}
            aria-label={`Option ${i + 1}`}
            placeholder={`Option ${i + 1}`}
            value={option}
            onChange={(e) => onChange({ ...question, options: options.map((o, j) => (j === i ? e.target.value : o)) })}
          />
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Remove option ${i + 1}`}
            disabled={options.length <= 2}
            onClick={() =>
              onChange({
                ...question,
                options: options.filter((_, j) => j !== i),
                // Later options move up one place.
                correct: correct.filter((c) => c !== i).map((c) => (c > i ? c - 1 : c)),
              })
            }
          >
            <Trash2 />
          </Button>
        </div>
      ))}
      <Button
        variant="ghost"
        size="sm"
        disabled={options.length >= 8}
        onClick={() => onChange({ ...question, options: [...options, ''] })}
      >
        <Plus />
        Add option
      </Button>
    </fieldset>
  )
}

function CodingFields({
  question,
  visit,
  checking,
  anyBusy,
  verification,
  state,
  onChange,
  onVerify,
}: {
  question: CodingQuestion
  visit: string
  checking: boolean
  anyBusy: boolean
  verification: Verification | undefined
  state: QuestionState | undefined
  onChange: (q: CodingQuestion) => void
  onVerify: (fillBlank: boolean) => void
}) {
  const { languages, solution, testCases } = question
  const setCase = (index: number, patch: Partial<CodingQuestion['testCases'][number]>) =>
    onChange({ ...question, testCases: testCases.map((c, i) => (i === index ? { ...c, ...patch } : c)) })
  const shown = state === 'verified' || state === 'failed' ? verification : undefined

  return (
    <>
      <fieldset className="flex flex-wrap gap-x-4 gap-y-1">
        <legend className="mb-1 text-xs font-medium">Languages students may use</legend>
        {Object.values(LANGUAGES).map((language) => (
          <label key={language.id} className="flex items-center gap-1.5 text-xs">
            <input
              type="checkbox"
              checked={languages.includes(language.id)}
              onChange={(e) =>
                onChange({
                  ...question,
                  languages: e.target.checked ? [...languages, language.id] : languages.filter((l) => l !== language.id),
                })
              }
            />
            {language.label}
          </label>
        ))}
      </fieldset>

      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium">Optimal solution (never shown to students)</span>
          <select
            className={cn(FIELD, 'ml-auto w-36')}
            aria-label="Solution language"
            value={solution.language}
            onChange={(e) => onChange({ ...question, solution: { ...solution, language: e.target.value as LanguageId } })}
          >
            {ALL_LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {LANGUAGES[l].label}
              </option>
            ))}
          </select>
        </div>
        <CodeAnswer
          path={`/admin/solution/${visit}/${question.id}/${solution.language}`}
          language={solution.language}
          initialCode={solution.code || LANGUAGES[solution.language].template}
          onChange={(code) => onChange({ ...question, solution: { ...solution, code } })}
        />
        {!solution.code && (
          <p className="text-xs text-muted-foreground">
            Replace the starter code with your solution. It must read the test case input and print the answer.
          </p>
        )}
      </div>

      <fieldset className="space-y-2">
        <legend className="mb-1 text-xs font-medium">
          Test cases (hidden cases are never shown to students). Leave an expected output blank to fill it from the
          solution.
        </legend>
        {testCases.map((testCase, i) => {
          const result = shown?.cases[i]
          return (
            <div key={i} className="space-y-1">
              <div className="grid items-start gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
                <textarea
                  className={cn(FIELD, 'font-mono')}
                  rows={2}
                  aria-label={`Test case ${i + 1} input`}
                  placeholder="Input"
                  value={testCase.input}
                  onChange={(e) => setCase(i, { input: e.target.value })}
                />
                <textarea
                  className={cn(FIELD, 'font-mono')}
                  rows={2}
                  aria-label={`Test case ${i + 1} expected output`}
                  placeholder="Expected output"
                  value={testCase.expected}
                  onChange={(e) => setCase(i, { expected: e.target.value })}
                />
                <label className="flex items-center gap-1.5 pt-1.5 text-xs">
                  <input type="checkbox" checked={testCase.hidden} onChange={(e) => setCase(i, { hidden: e.target.checked })} />
                  Hidden
                </label>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove test case ${i + 1}`}
                  disabled={testCases.length <= 1}
                  onClick={() => onChange({ ...question, testCases: testCases.filter((_, j) => j !== i) })}
                >
                  <Trash2 />
                </Button>
              </div>
              {result && (
                <p className={cn('flex items-start gap-1.5 font-mono text-xs', result.passed ? 'text-emerald-500' : 'text-destructive')}>
                  {result.passed ? <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" /> : <XCircle className="mt-0.5 size-3.5 shrink-0" />}
                  <span className="whitespace-pre-wrap">
                    {result.passed
                      ? `Solution matches${result.timeMs !== null ? ` (${result.timeMs} ms)` : ''}`
                      : `${result.outcome.replace('_', ' ')}. The solution printed: ${result.actual || '(nothing)'}`}
                  </span>
                </p>
              )}
            </div>
          )
        })}
        <Button
          variant="ghost"
          size="sm"
          disabled={testCases.length >= 20}
          onClick={() => onChange({ ...question, testCases: [...testCases, { input: '', expected: '', hidden: true }] })}
        >
          <Plus />
          Add test case
        </Button>
      </fieldset>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="success" disabled={anyBusy} onClick={() => onVerify(false)}>
          {checking ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
          Verify solution
        </Button>
        <Button variant="outline" disabled={anyBusy} onClick={() => onVerify(true)}>
          Fill blank outputs, then verify
        </Button>
        <span className="text-xs text-muted-foreground">Saves the test, then runs your solution on every test case.</span>
      </div>
    </>
  )
}
