import type { Answer, Attempt, AttemptEvent, AttemptQuestion } from '../../types/tests.js'

const MAX_EVENTS = 500
/** Autosave fires every couple of seconds while typing: edits to one question within this window are one entry. */
const MERGE_ANSWER_MS = 60_000

/**
 * Appends to an attempt's activity log. Must run inside `store.update` so it is persisted.
 * Consecutive edits to the same question are merged, keeping the log readable.
 */
export function logEvent(attempt: Attempt, event: Omit<AttemptEvent, 'at'>, now: number = Date.now()): void {
  const events = (attempt.events ??= [])
  const at = new Date(now).toISOString()
  const last = events.at(-1)
  if (
    event.type === 'answered' &&
    last?.type === 'answered' &&
    last.questionId === event.questionId &&
    now - Date.parse(last.at) < MERGE_ANSWER_MS
  ) {
    last.at = at
    last.detail = event.detail
    return
  }
  events.push({ ...event, at })
  if (events.length > MAX_EVENTS) events.splice(0, events.length - MAX_EVENTS)
}

/** "Question 2 (coding)" — the admin knows questions by position. */
export function questionLabel(attempt: Attempt, questionId: string): string {
  const index = attempt.questions.findIndex((q) => q.id === questionId)
  const question = attempt.questions[index]
  return question ? `Question ${index + 1} (${question.type === 'mcq' ? 'multiple choice' : 'coding'})` : 'A question'
}

/** What an answer now says, in words. */
export function describeAnswer(question: AttemptQuestion, answer: Answer | undefined): string {
  if (question.type === 'mcq') {
    const chosen = (answer?.selected ?? []).map((i) => question.options[i]).filter((o) => o !== undefined)
    return chosen.length ? `chose ${chosen.map((o) => `"${truncate(o, 40)}"`).join(', ')}` : 'cleared the answer'
  }
  const code = answer?.code ?? ''
  if (!code.trim()) return 'cleared the code'
  const lines = code.split('\n').length
  return `${answer?.language ?? 'code'}, ${lines} ${lines === 1 ? 'line' : 'lines'}`
}

/** Ids of the questions whose answer differs between two saves. */
export function changedQuestions(
  questions: AttemptQuestion[],
  before: Record<string, Answer>,
  after: Record<string, Answer>,
): string[] {
  return questions.filter((q) => JSON.stringify(before[q.id] ?? null) !== JSON.stringify(after[q.id] ?? null)).map((q) => q.id)
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}
