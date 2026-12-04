import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Plus, Trash2 } from 'lucide-react'

import { CARD, FIELD, errorText } from '@/components/company/ui'
import { Button } from '@/components/ui/button'
import { LANGUAGES, type LanguageId } from '@/config/languages'
import { cn } from '@/lib/utils'
import { services } from '@/services'
import type { CodingQuestion, McqQuestion, Question, TestDraft } from '@/types/company'

const newMcq = (): McqQuestion => ({ id: crypto.randomUUID(), type: 'mcq', prompt: '', marks: 1, options: ['', ''], correct: [] })

const newCoding = (): CodingQuestion => ({
  id: crypto.randomUUID(),
  type: 'coding',
  prompt: '',
  marks: 10,
  languages: Object.keys(LANGUAGES) as LanguageId[],
  testCases: [{ input: '', expected: '', hidden: false }],
})

export function TestEditor() {
  const { id } = useParams()
  // Remounted per test, so one test's unsaved edits never appear under another.
  return <Editor key={id ?? 'new'} testId={id ?? null} />
}

function Editor({ testId }: { testId: string | null }) {
  const navigate = useNavigate()
  const [draft, setDraft] = useState<TestDraft | null>(testId ? null : { title: '', durationMinutes: 30, questions: [] })
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!testId) return
    services.company.getTest(testId).then(
      ({ title, durationMinutes, questions }) => setDraft({ title, durationMinutes, questions }),
      (e) => setMessage({ text: errorText(e), failed: true }),
    )
  }, [testId])

  if (!draft) return <p className="text-xs text-muted-foreground">{message?.text ?? 'Loading…'}</p>

  const change = (patch: Partial<TestDraft>) => {
    setDraft({ ...draft, ...patch })
    setMessage(null)
  }
  const setQuestion = (index: number, question: Question) =>
    change({ questions: draft.questions.map((q, i) => (i === index ? question : q)) })

  async function save() {
    setBusy(true)
    try {
      const saved = await services.company.saveTest(testId, draft!)
      if (testId) setMessage({ text: 'Saved.', failed: false })
      else navigate(`/company/tests/${saved.id}`, { replace: true })
    } catch (e) {
      setMessage({ text: errorText(e), failed: true })
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!testId) return
    try {
      await services.company.deleteTest(testId)
      navigate('/company/tests')
    } catch (e) {
      setMessage({ text: errorText(e), failed: true })
    }
  }

  const total = draft.questions.reduce((sum, q) => sum + (q.marks || 0), 0)

  return (
    <>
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

      {draft.questions.map((question, index) => (
        <section key={question.id} className={cn(CARD, 'space-y-3')} aria-label={`Question ${index + 1}`}>
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-semibold">
              {index + 1}. {question.type === 'mcq' ? 'Multiple choice' : 'Coding'}
            </h3>
            <label className="ml-auto flex items-center gap-1.5 text-xs">
              Marks
              <input
                className={cn(FIELD, 'w-20')}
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
            <CodingFields question={question} onChange={(q) => setQuestion(index, q)} />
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
        <Button disabled={busy} onClick={() => void save()}>
          Save test
        </Button>
        <Button variant="ghost" onClick={() => navigate('/company/tests')}>
          Back to tests
        </Button>
        <span className="text-xs text-muted-foreground">Total: {total} marks</span>
        {message && (
          <span role="status" className={cn('text-xs', message.failed ? 'text-destructive' : 'text-muted-foreground')}>
            {message.text}
          </span>
        )}
        {testId && (
          <Button
            variant={confirmDelete ? 'destructive' : 'ghost'}
            className="ml-auto"
            onClick={() => (confirmDelete ? void remove() : setConfirmDelete(true))}
          >
            <Trash2 />
            {confirmDelete ? 'Click again to delete' : 'Delete test'}
          </Button>
        )}
      </div>
    </>
  )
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

function CodingFields({ question, onChange }: { question: CodingQuestion; onChange: (q: CodingQuestion) => void }) {
  const { languages, testCases } = question
  const setCase = (index: number, patch: Partial<CodingQuestion['testCases'][number]>) =>
    onChange({ ...question, testCases: testCases.map((c, i) => (i === index ? { ...c, ...patch } : c)) })

  return (
    <>
      <fieldset className="flex flex-wrap gap-x-4 gap-y-1">
        <legend className="mb-1 text-xs font-medium">Allowed languages</legend>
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
      <fieldset className="space-y-2">
        <legend className="mb-1 text-xs font-medium">
          Test cases (programs read the input and must print the expected output; hidden cases are never shown to students)
        </legend>
        {testCases.map((testCase, i) => (
          <div key={i} className="grid items-start gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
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
        ))}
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
    </>
  )
}
