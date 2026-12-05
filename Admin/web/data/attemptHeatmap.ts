/**
 * ============================================================================
 * ADMIN PORTAL · Data for the "whole test" heatmap of one test result
 * ============================================================================
 *
 * Every test attempt keeps a log of what the student did (see AttemptEvent):
 *   started · answered (a save of one question) · ran (ran sample tests)
 *   submitted · auto_submitted (timer ran out) · graded
 *
 * This file turns that log into a grid:
 *   rows    = the questions of the test (every type: multiple choice and coding)
 *   columns = equal slices of time, from "started" to "submitted"
 *             (or to now while the test is still open)
 *   value   = how many saves and runs that question had in that slice
 *
 * So the admin can see, for each student, the order they worked in, where they
 * spent their time, and which questions they changed again and again.
 * It is pure (no React, no server calls), so it is easy to read and test.
 */
import type { AttemptEvent, ResultDetail } from '@shared/types/tests'

export interface AttemptHeatmapData {
  /** Column headings, e.g. "0:00", "2:30". */
  intervals: { label: string; range: string }[]
  rows: {
    questionId: string
    /** "Q1 · Multiple choice" */
    label: string
    prompt: string
    /** One number per interval: saves + runs of this question then. */
    values: number[]
    saves: number
    runs: number
  }[]
  /** Largest cell value (the darkest colour). */
  max: number
  /** Minutes covered by the whole grid. */
  spanMinutes: number
}

/** "m:ss" from milliseconds since the start. */
function clock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/** Short tests get 1-minute columns; longer ones are cut into about 12 columns. */
const COLUMNS = 12

export function buildAttemptHeatmap(result: ResultDetail, now = Date.now()): AttemptHeatmapData {
  const start = Date.parse(result.startedAt)

  // ---- Where the grid ends ---------------------------------------------------
  // Submitted: at the submission. Still open: now (the server closes an attempt
  // automatically when its time runs out, so "open" always means "within time").
  const lastEvent = result.events.at(-1)?.at
  const end = Math.max(
    start + 60_000, // at least one minute, so a very quick test still draws a grid
    result.submittedAt ? Date.parse(result.submittedAt) : now,
    lastEvent ? Date.parse(lastEvent) : start,
  )
  const span = end - start
  const minutes = span / 60_000
  const columns = minutes <= COLUMNS ? Math.ceil(minutes) : COLUMNS
  const slice = span / columns

  const intervals = Array.from({ length: columns }, (_, i) => ({
    label: clock(i * slice),
    range: `${clock(i * slice)}–${clock((i + 1) * slice)}`,
  }))

  // ---- One row per question, counting its saves and runs per column ----------
  const counted = (e: AttemptEvent) => e.type === 'answered' || e.type === 'ran'
  const rows = result.questions.map((question, index) => {
    const values = new Array<number>(columns).fill(0)
    let saves = 0
    let runs = 0
    for (const event of result.events) {
      if (event.questionId !== question.id || !counted(event)) continue
      const column = Math.min(columns - 1, Math.max(0, Math.floor((Date.parse(event.at) - start) / slice)))
      values[column]! += 1
      if (event.type === 'ran') runs += 1
      else saves += 1
    }
    return {
      questionId: question.id,
      label: `Q${index + 1} · ${question.type === 'coding' ? 'Coding' : 'Multiple choice'}`,
      prompt: question.prompt,
      values,
      saves,
      runs,
    }
  })

  return {
    intervals,
    rows,
    max: Math.max(0, ...rows.flatMap((r) => r.values)),
    spanMinutes: Math.round(minutes * 10) / 10,
  }
}
