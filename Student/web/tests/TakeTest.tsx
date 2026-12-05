import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Clock, Code2, ListChecks, Loader2, Play, Send } from 'lucide-react'

import { CARD, FIELD, errorText } from '@shared/tests/ui'
import { CodeAnswer } from '@shared/tests/CodeAnswer'
import { Button } from '@shared/ui/button'
import { LANGUAGES, type LanguageId } from '@shared/config/languages'
import { useClipboardGuard } from '@student/hooks/useClipboardGuard'
import { cn } from '@shared/lib/utils'
import { services } from '@/services'
import type { TestActivity } from '@student/services/testService'
import { useAuthStore } from '@shared/store/authStore'
import { activityFor } from '@shared/telemetry/trackEditor'
import type { Answer, Answers, SampleRun, StudentAttempt, StudentQuestion, StudentTest } from '@shared/types/tests'

const AUTOSAVE_MS = 1500
/** Editor activity (for the admin's heatmaps) is sent at least this often, so a timed-out test keeps it. */
const ACTIVITY_EVERY_MS = 30_000

/** Where a coding answer's editor model and activity recording live. */
const answerPath = (userId: string | undefined, testId: string, questionId: string, language: LanguageId) =>
  `/tests/${userId}/${testId}/${questionId}/${language}`

type Stage =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'intro'; test: StudentTest }
  | { kind: 'starting' }
  | { kind: 'taking'; attempt: StudentAttempt }
  | { kind: 'done'; message: string }

/**
 * A test from the student's side: a start screen first (the timer starts only
 * when the student presses Start), then the questions with a numbered list on
 * the left, and one Submit for every answer.
 */
export function TakeTest() {
  const { id = '' } = useParams()
  const [stage, setStage] = useState<Stage>({ kind: 'loading' })

  const begin = useCallback(() => {
    setStage({ kind: 'starting' })
    services.tests.start(id).then(
      (attempt) =>
        setStage(
          attempt.submitted ? { kind: 'done', message: 'You have submitted this test.' } : { kind: 'taking', attempt },
        ),
      (e) => setStage({ kind: 'error', message: errorText(e) }),
    )
  }, [id])

  useEffect(() => {
    services.tests.list().then(
      (tests) => {
        const test = tests.find((t) => t.id === id)
        if (!test) setStage({ kind: 'error', message: 'This test is not open to you.' })
        else if (test.state === 'submitted') setStage({ kind: 'done', message: 'You have submitted this test.' })
        // Already started: the timer is running, so go straight back in.
        else if (test.state === 'in_progress') begin()
        else setStage({ kind: 'intro', test })
      },
      (e) => setStage({ kind: 'error', message: errorText(e) }),
    )
  }, [id, begin])

  switch (stage.kind) {
    case 'loading':
    case 'starting':
      return <Notice text={stage.kind === 'starting' ? 'Starting your test…' : 'Loading…'} />
    case 'error':
    case 'done':
      return <Notice text={stage.message} />
    case 'intro':
      return <StartScreen test={stage.test} onStart={begin} />
    case 'taking':
      return <Paper key={stage.attempt.testId} attempt={stage.attempt} />
  }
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

function StartScreen({ test, onStart }: { test: StudentTest; onStart: () => void }) {
  const mcqCount = test.questionCount - test.codingCount
  return (
    <div data-no-ide-shortcuts className="flex h-full items-center justify-center overflow-y-auto bg-background p-6 text-foreground">
      <div className={cn(CARD, 'w-full max-w-lg space-y-5 p-6')}>
        <div>
          <p className="text-xs font-medium text-muted-foreground">Test</p>
          <h1 className="mt-1 text-xl font-bold tracking-tight">{test.title}</h1>
        </div>
        <dl className="grid grid-cols-3 gap-3 text-center">
          <Fact icon={<Clock className="size-4" />} label="Duration" value={`${test.durationMinutes} min`} />
          <Fact
            icon={<ListChecks className="size-4" />}
            label="Questions"
            value={`${test.questionCount}`}
            note={[test.codingCount && `${test.codingCount} coding`, mcqCount && `${mcqCount} MCQ`].filter(Boolean).join(' · ')}
          />
          <Fact icon={<Code2 className="size-4" />} label="Total marks" value={`${test.maxScore}`} />
        </dl>
        <ul className="list-disc space-y-1.5 pl-5 text-xs text-muted-foreground">
          <li>The timer starts when you press Start and keeps running if you leave the page.</li>
          <li>Move between questions with the numbers on the left. Your answers are saved as you go.</li>
          <li>Coding questions: choose a language, run the sample cases, and edit until they pass. Hidden cases are used for marking.</li>
          <li>Copy and paste are disabled. Typing and editing are recorded for the reviewers.</li>
          <li>Press Submit when you finish. When the time runs out, your saved answers are submitted automatically.</li>
        </ul>
        <div className="flex items-center gap-3">
          <Button onClick={onStart}>
            <Play className="fill-current" />
            Start test
          </Button>
          <Button variant="outline" asChild>
            <Link to="/student/tests">Not now</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}

function Fact({ icon, label, value, note }: { icon: React.ReactNode; label: string; value: string; note?: string }) {
  return (
    <div className="rounded-lg border border-border px-2 py-3">
      <div className="flex justify-center text-muted-foreground">{icon}</div>
      <dd className="mt-1 text-lg font-bold">{value}</dd>
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      {note && <p className="text-[11px] text-muted-foreground">{note}</p>}
    </div>
  )
}

function Paper({ attempt }: { attempt: StudentAttempt }) {
  const clipboardBlocked = useClipboardGuard()
  const userId = useAuthStore((s) => s.session?.user.id)
  const [answers, setAnswers] = useState<Answers>(attempt.answers)
  const [current, setCurrent] = useState(0)
  const [secondsLeft, setSecondsLeft] = useState(attempt.secondsLeft)
  const [deadline] = useState(() => Date.now() + attempt.secondsLeft * 1000)
  const [status, setStatus] = useState<'open' | 'submitting' | 'submitted'>('open')
  const [reviewing, setReviewing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const latest = useRef(answers)
  const unsaved = useRef(false)
  const sending = useRef(false)
  const lastActivitySent = useRef(0)

  /** Editor activity for each coding question, in the language being answered. */
  const collectActivity = useCallback((): TestActivity | undefined => {
    const activity: TestActivity = {}
    for (const question of attempt.questions) {
      const language = latest.current[question.id]?.language
      if (question.type !== 'coding' || !language) continue
      const recorded = activityFor(answerPath(userId, attempt.testId, question.id, language))
      if (recorded) activity[question.id] = recorded
    }
    return Object.keys(activity).length ? activity : undefined
  }, [attempt, userId])

  const setAnswer = (questionId: string, answer: Answer) => {
    latest.current = { ...latest.current, [questionId]: answer }
    unsaved.current = true
    setAnswers(latest.current)
  }

  const save = useCallback(
    (force = false) => {
      if ((!unsaved.current && !force) || sending.current) return
      unsaved.current = false
      const withActivity = Date.now() - lastActivitySent.current >= ACTIVITY_EVERY_MS
      const activity = withActivity ? collectActivity() : undefined
      if (withActivity) lastActivitySent.current = Date.now()
      services.tests.save(attempt.testId, latest.current, activity).then(
        () => setError(null),
        (e) => {
          unsaved.current = true
          setError(`Your answers could not be saved: ${errorText(e)}`)
        },
      )
    },
    [attempt.testId, collectActivity],
  )

  // Saved shortly after each change, and when leaving the page.
  useEffect(() => {
    const timer = setTimeout(save, AUTOSAVE_MS)
    return () => clearTimeout(timer)
  }, [answers, save])
  useEffect(() => () => save(), [save])
  // Activity keeps being recorded while the student only reads or moves the cursor.
  useEffect(() => {
    const timer = setInterval(() => save(true), ACTIVITY_EVERY_MS)
    return () => clearInterval(timer)
  }, [save])

  /** Submits every answer, multiple choice and code alike, with the editor activity. */
  const submit = useCallback(async () => {
    if (sending.current) return
    sending.current = true
    setStatus('submitting')
    try {
      await services.tests.submit(attempt.testId, latest.current, collectActivity())
      setStatus('submitted')
    } catch (e) {
      sending.current = false
      setStatus('open')
      setError(`Submit failed: ${errorText(e)}`)
    }
  }, [attempt.testId, collectActivity])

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

  if (status === 'submitted') return <Notice text="Your test has been submitted. All your answers were sent." />

  const question = attempt.questions[current]!
  const last = attempt.questions.length - 1
  const answeredCount = attempt.questions.filter((q) => isAnswered(answers[q.id])).length
  const minutes = Math.floor(secondsLeft / 60)

  return (
    <div data-no-ide-shortcuts className="flex h-full flex-col bg-background text-foreground">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border bg-chrome px-4">
        <h1 className="truncate text-sm font-semibold">{attempt.title}</h1>
        <span className="text-xs text-muted-foreground">
          {answeredCount} of {attempt.questions.length} answered
        </span>
        <span
          className={cn(
            'ml-auto flex items-center gap-1.5 font-mono text-sm font-bold',
            secondsLeft < 60 && 'text-destructive',
          )}
          role="timer"
          aria-label="Time left"
        >
          <Clock className="size-4" />
          {minutes}:{String(secondsLeft % 60).padStart(2, '0')}
        </span>
        <Button disabled={status === 'submitting'} onClick={() => setReviewing(true)}>
          {status === 'submitting' ? <Loader2 className="animate-spin" /> : <Send />}
          {status === 'submitting' ? 'Submitting…' : 'Submit test'}
        </Button>
      </header>

      <div className="flex min-h-0 flex-1">
        <nav className="w-24 shrink-0 space-y-1.5 overflow-y-auto border-r border-border p-2" aria-label="Questions">
          {attempt.questions.map((q, i) => {
            const answered = isAnswered(answers[q.id])
            return (
              <button
                key={q.id}
                type="button"
                aria-current={i === current}
                aria-label={`Question ${i + 1}, ${q.type === 'coding' ? 'coding' : 'multiple choice'}, ${q.marks} marks${answered ? ', answered' : ''}`}
                onClick={() => setCurrent(i)}
                className={cn(
                  'flex w-full flex-col items-center rounded-md border py-1.5 text-xs font-semibold transition-colors',
                  i === current
                    ? 'border-primary bg-primary text-primary-foreground'
                    : answered
                      ? 'border-emerald-500/50 text-emerald-500 hover:bg-emerald-500/10'
                      : 'border-border text-muted-foreground hover:bg-accent',
                )}
              >
                <span className="text-sm">{i + 1}</span>
                <span className="text-[10px] font-medium opacity-80">
                  {q.type === 'coding' ? 'Code' : 'MCQ'} · {q.marks}
                </span>
              </button>
            )
          })}
          <p className="pt-2 text-center text-[10px] leading-tight text-muted-foreground">
            <span className="text-emerald-500">Green</span> = answered
          </p>
        </nav>

        <main className="flex min-w-0 flex-1 flex-col">
          {error && (
            <p role="alert" className="border-b border-destructive/30 bg-destructive/10 px-4 py-1.5 text-xs text-destructive">
              {error}
            </p>
          )}
          <div className="min-h-0 flex-1">
            {question.type === 'mcq' ? (
              <div className="h-full overflow-y-auto">
                <div className="mx-auto max-w-3xl space-y-3 p-5">
                  <QuestionHeading number={current + 1} question={question} />
                  <Choices question={question} answer={answers[question.id]} onChange={(a) => setAnswer(question.id, a)} />
                </div>
              </div>
            ) : (
              <Coding
                key={question.id}
                number={current + 1}
                testId={attempt.testId}
                userId={userId}
                question={question}
                answer={answers[question.id]}
                onChange={(a) => setAnswer(question.id, a)}
              />
            )}
          </div>
          <footer className="flex shrink-0 items-center gap-2 border-t border-border px-4 py-2">
            <Button variant="outline" disabled={current === 0} onClick={() => setCurrent(current - 1)}>
              <ChevronLeft />
              Previous
            </Button>
            <span className="text-xs text-muted-foreground">
              Question {current + 1} of {attempt.questions.length}
            </span>
            <div className="ml-auto">
              {current < last ? (
                <Button variant="outline" onClick={() => setCurrent(current + 1)}>
                  Next
                  <ChevronRight />
                </Button>
              ) : (
                <Button onClick={() => setReviewing(true)}>
                  <Send />
                  Review &amp; submit
                </Button>
              )}
            </div>
          </footer>
        </main>
      </div>

      {reviewing && (
        <SubmitReview
          questions={attempt.questions}
          answers={answers}
          submitting={status === 'submitting'}
          onGoTo={(i) => {
            setCurrent(i)
            setReviewing(false)
          }}
          onCancel={() => setReviewing(false)}
          onSubmit={() => void submit().finally(() => setReviewing(false))}
        />
      )}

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

/** The confirmation before submitting: which questions are still unanswered. */
function SubmitReview({
  questions,
  answers,
  submitting,
  onGoTo,
  onCancel,
  onSubmit,
}: {
  questions: StudentQuestion[]
  answers: Answers
  submitting: boolean
  onGoTo: (index: number) => void
  onCancel: () => void
  onSubmit: () => void
}) {
  const unanswered = questions.map((q, i) => ({ q, i })).filter(({ q }) => !isAnswered(answers[q.id]))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="submit-title" className={cn(CARD, 'w-full max-w-md space-y-4 p-5')}>
        <h2 id="submit-title" className="text-base font-bold">
          Submit your test?
        </h2>
        <p className="text-xs text-muted-foreground">
          This submits all your answers, multiple choice and code together. You cannot change them afterwards.
        </p>
        <p className="text-sm">
          You answered <strong>{questions.length - unanswered.length}</strong> of <strong>{questions.length}</strong>{' '}
          questions.
        </p>
        {unanswered.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-amber-500">Not answered yet:</p>
            <div className="flex flex-wrap gap-1.5">
              {unanswered.map(({ q, i }) => (
                <Button key={q.id} variant="outline" size="sm" onClick={() => onGoTo(i)}>
                  {i + 1} · {q.type === 'coding' ? 'Code' : 'MCQ'}
                </Button>
              ))}
            </div>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="outline" disabled={submitting} onClick={onCancel}>
            Keep working
          </Button>
          <Button disabled={submitting} onClick={onSubmit}>
            {submitting ? <Loader2 className="animate-spin" /> : <Send />}
            Submit all answers
          </Button>
        </div>
      </div>
    </div>
  )
}

function QuestionHeading({ number, question }: { number: number; question: StudentQuestion }) {
  return (
    <div className="flex items-start gap-3">
      <p className="flex-1 text-sm whitespace-pre-wrap">
        <strong>{number}. </strong>
        {question.prompt}
      </p>
      <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">
        {question.marks} marks
      </span>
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

/** A coding question: the problem and sample cases on the left, the editor on the right. */
function Coding({
  number,
  testId,
  userId,
  question,
  answer,
  onChange,
}: {
  number: number
  testId: string
  userId: string | undefined
  question: Extract<StudentQuestion, { type: 'coding' }>
  answer: Answer | undefined
  onChange: (answer: Answer) => void
}) {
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
    <div className="flex h-full min-h-0">
      <section className="w-[42%] min-w-72 shrink-0 space-y-3 overflow-y-auto border-r border-border p-4" aria-label="Problem">
        <QuestionHeading number={number} question={question} />
        <p className="text-xs text-muted-foreground">Your program reads the input and prints the answer.</p>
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
      </section>

      <section className="flex min-w-0 flex-1 flex-col" aria-label="Code editor">
        <div className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-2">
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
        </div>
        <CodeAnswer
          path={answerPath(userId, testId, question.id, language)}
          language={language}
          initialCode={codeFor(language)}
          onChange={edit}
          recordActivity
          className="h-auto min-h-0 flex-1 rounded-none border-0"
        />
      </section>
    </div>
  )
}
