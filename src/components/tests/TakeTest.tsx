import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Loader2, Play, Send } from 'lucide-react'

import { CARD, FIELD, errorText } from '@/components/company/ui'
import { CodeAnswer } from '@/components/tests/CodeAnswer'
import { Button } from '@/components/ui/button'
import { LANGUAGES, type LanguageId } from '@/config/languages'
import { useClipboardGuard } from '@/hooks/useClipboardGuard'
import { cn } from '@/lib/utils'
import { services } from '@/services'
import { useAuthStore } from '@/store/authStore'
import type { Answer, Answers, SampleRun, StudentAttempt, StudentQuestion } from '@/types/company'

const AUTOSAVE_MS = 1500

export function TakeTest() {
  const { id = '' } = useParams()
  const [attempt, setAttempt] = useState<StudentAttempt | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    services.tests.start(id).then(setAttempt, (e) => setError(errorText(e)))
  }, [id])

  if (!attempt) return <Notice text={error ?? 'Loading…'} />
  if (attempt.submitted) return <Notice text="You have submitted this test." />
  return <Paper key={attempt.testId} attempt={attempt} />
}

function Notice({ text }: { text: string }) {
  return (
    <div data-no-ide-shortcuts className="flex h-full flex-col items-center justify-center gap-3 bg-background text-foreground">
      <p className="text-sm">{text}</p>
      <Link to="/student/tests" className="text-xs text-primary hover:underline">
        ← Your tests
      </Link>
    </div>
  )
}

function Paper({ attempt }: { attempt: StudentAttempt }) {
  const clipboardBlocked = useClipboardGuard()
  const [answers, setAnswers] = useState<Answers>(attempt.answers)
  const [current, setCurrent] = useState(0)
  const [secondsLeft, setSecondsLeft] = useState(attempt.secondsLeft)
  const [deadline] = useState(() => Date.now() + attempt.secondsLeft * 1000)
  const [status, setStatus] = useState<'open' | 'submitting' | 'submitted'>('open')
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const latest = useRef(answers)
  const unsaved = useRef(false)
  const sending = useRef(false)

  const setAnswer = (questionId: string, answer: Answer) => {
    latest.current = { ...latest.current, [questionId]: answer }
    unsaved.current = true
    setAnswers(latest.current)
    setConfirming(false)
  }

  const save = useCallback(() => {
    if (!unsaved.current || sending.current) return
    unsaved.current = false
    services.tests.save(attempt.testId, latest.current).then(
      () => setError(null),
      (e) => {
        unsaved.current = true
        setError(`Your answers could not be saved: ${errorText(e)}`)
      },
    )
  }, [attempt.testId])

  // Saved shortly after each change, and when leaving the page.
  useEffect(() => {
    const timer = setTimeout(save, AUTOSAVE_MS)
    return () => clearTimeout(timer)
  }, [answers, save])
  useEffect(() => save, [save])

  const submit = useCallback(async () => {
    if (sending.current) return
    sending.current = true
    setStatus('submitting')
    try {
      await services.tests.submit(attempt.testId, latest.current)
      setStatus('submitted')
    } catch (e) {
      sending.current = false
      setStatus('open')
      setError(`Submit failed: ${errorText(e)}`)
    }
  }, [attempt.testId])

  // Counts down, and submits once when the time runs out.
  useEffect(() => {
    const timer = setInterval(() => {
      const left = Math.max(0, Math.round((deadline - Date.now()) / 1000))
      setSecondsLeft(left)
      if (left === 0) {
        clearInterval(timer)
        void submit()
      }
    }, 1000)
    return () => clearInterval(timer)
  }, [deadline, submit])

  if (status === 'submitted') return <Notice text="Your test has been submitted." />

  const question = attempt.questions[current]!
  const minutes = Math.floor(secondsLeft / 60)

  return (
    <div data-no-ide-shortcuts className="flex h-full flex-col bg-background text-foreground">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border bg-chrome px-4">
        <h1 className="truncate text-sm font-semibold">{attempt.title}</h1>
        <span className={cn('ml-auto font-mono text-sm font-bold', secondsLeft < 60 && 'text-destructive')} role="timer">
          {minutes}:{String(secondsLeft % 60).padStart(2, '0')}
        </span>
        <Button
          variant={confirming ? 'destructive' : 'default'}
          disabled={status === 'submitting'}
          onClick={() => (confirming ? void submit() : setConfirming(true))}
        >
          <Send />
          {status === 'submitting' ? 'Submitting…' : confirming ? 'Click again to submit' : 'Submit test'}
        </Button>
      </header>

      <div className="flex min-h-0 flex-1">
        <nav className="w-16 shrink-0 space-y-1.5 overflow-y-auto border-r border-border p-2" aria-label="Questions">
          {attempt.questions.map((q, i) => (
            <button
              key={q.id}
              type="button"
              aria-current={i === current}
              onClick={() => setCurrent(i)}
              className={cn(
                'block h-9 w-full rounded-md border text-xs font-semibold',
                i === current
                  ? 'border-primary bg-primary text-primary-foreground'
                  : isAnswered(answers[q.id])
                    ? 'border-emerald-500/50 text-emerald-500'
                    : 'border-border text-muted-foreground hover:bg-accent',
              )}
            >
              {i + 1}
            </button>
          ))}
        </nav>
        <main className="min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-3xl space-y-3 p-5">
            {error && (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            )}
            <div className="flex items-start gap-3">
              <p className="flex-1 text-sm whitespace-pre-wrap">
                <strong>{current + 1}. </strong>
                {question.prompt}
              </p>
              <span className="shrink-0 text-xs text-muted-foreground">{question.marks} marks</span>
            </div>
            {question.type === 'mcq' ? (
              <Choices question={question} answer={answers[question.id]} onChange={(a) => setAnswer(question.id, a)} />
            ) : (
              <Coding
                key={question.id}
                testId={attempt.testId}
                question={question}
                answer={answers[question.id]}
                onChange={(a) => setAnswer(question.id, a)}
              />
            )}
          </div>
        </main>
      </div>

      {clipboardBlocked && (
        <p
          role="status"
          className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-md border border-border bg-popover px-4 py-2 text-xs font-medium text-popover-foreground shadow-lg"
        >
          Copy and paste are disabled while coding.
        </p>
      )}
    </div>
  )
}

function isAnswered(answer: Answer | undefined): boolean {
  return Boolean(answer?.selected?.length || answer?.code?.trim())
}

function Choices({
  question,
  answer,
  onChange,
}: {
  question: Extract<StudentQuestion, { type: 'mcq' }>
  answer: Answer | undefined
  onChange: (answer: Answer) => void
}) {
  const selected = answer?.selected ?? []
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-xs text-muted-foreground">
        {question.multiple ? 'Choose every correct option.' : 'Choose one option.'}
      </legend>
      {question.options.map((option, i) => (
        <label key={i} className={cn(CARD, 'flex cursor-pointer items-center gap-2.5 p-3 text-xs')}>
          <input
            type={question.multiple ? 'checkbox' : 'radio'}
            name={question.id}
            checked={selected.includes(i)}
            onChange={(e) =>
              onChange({
                selected: !question.multiple ? [i] : e.target.checked ? [...selected, i] : selected.filter((s) => s !== i),
              })
            }
          />
          {option}
        </label>
      ))}
    </fieldset>
  )
}

function Coding({
  testId,
  question,
  answer,
  onChange,
}: {
  testId: string
  question: Extract<StudentQuestion, { type: 'coding' }>
  answer: Answer | undefined
  onChange: (answer: Answer) => void
}) {
  const userId = useAuthStore((s) => s.session?.user.id)
  const [language, setLanguage] = useState<LanguageId>(answer?.language ?? question.languages[0]!)
  const [runs, setRuns] = useState<SampleRun[] | null>(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Code typed in each language, so switching back and forth loses nothing.
  const [drafts, setDrafts] = useState<Partial<Record<LanguageId, string>>>(() =>
    answer?.language && answer.code !== undefined ? { [answer.language]: answer.code } : {},
  )
  const codeFor = (l: LanguageId) => drafts[l] ?? LANGUAGES[l].template

  const edit = (code: string) => {
    setDrafts((d) => ({ ...d, [language]: code }))
    onChange({ language, code })
  }

  function choose(next: LanguageId) {
    setLanguage(next)
    setRuns(null)
    // The language shown is the one that will be marked.
    if (drafts[next] !== undefined || answer?.code !== undefined) onChange({ language: next, code: codeFor(next) })
  }

  async function run() {
    setRunning(true)
    setError(null)
    try {
      setRuns(await services.tests.run(testId, question.id, language, codeFor(language)))
    } catch (e) {
      setError(errorText(e))
    } finally {
      setRunning(false)
    }
  }

  return (
    <>
      <div className="flex items-center gap-2">
        <select
          className={cn(FIELD, 'w-40')}
          aria-label="Language"
          value={language}
          onChange={(e) => choose(e.target.value as LanguageId)}
        >
          {question.languages.map((l) => (
            <option key={l} value={l}>
              {LANGUAGES[l].label}
            </option>
          ))}
        </select>
        <Button variant="success" disabled={running || question.samples.length === 0} onClick={() => void run()}>
          {running ? <Loader2 className="animate-spin" /> : <Play className="fill-current" />}
          Run samples
        </Button>
        <span className="text-xs text-muted-foreground">Your program reads input and prints the answer.</span>
      </div>
      <CodeAnswer
        path={`/tests/${userId}/${testId}/${question.id}/${language}`}
        language={language}
        initialCode={codeFor(language)}
        onChange={edit}
      />
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      {(runs ?? question.samples).map((sample, i) => {
        const result = runs ? (sample as SampleRun) : null
        return (
          <div key={i} className={cn(CARD, 'space-y-1 p-3 font-mono text-xs')}>
            <p className="font-sans font-semibold">
              Sample {i + 1}
              {result && (
                <span className={result.passed ? 'text-emerald-500' : 'text-destructive'}>
                  {result.passed ? ' — passed' : ' — failed'}
                </span>
              )}
            </p>
            <pre className="whitespace-pre-wrap">Input: {sample.input || '(none)'}</pre>
            <pre className="whitespace-pre-wrap">Expected: {sample.expected}</pre>
            {result && <pre className="whitespace-pre-wrap">Your output: {result.output}</pre>}
            {result?.error && <pre className="whitespace-pre-wrap text-destructive">{result.error}</pre>}
          </div>
        )
      })}
    </>
  )
}
