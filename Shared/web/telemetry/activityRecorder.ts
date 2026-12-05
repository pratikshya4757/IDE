/**
 * Records how one file was written: where the cursor dwelt, what was edited and
 * when. Pure logic with no editor or browser dependencies (see trackEditor.ts
 * for the wiring). Nothing here is estimated: every number counts an event.
 */

import type { CodingActivity } from '@shared/services/contracts'

/** Time counts as active (and as spent on a line) this long after the last interaction. */
export const IDLE_AFTER_SECONDS = 60
/** Limits the server accepts. */
const MAX_LINE = 5000
const MAX_MINUTES = 1440
const MAX_LINES_PER_MINUTE = 500
/** Cursor time on a line is timed in slots of this many seconds. */
export const SLOT_SECONDS = 10
const MAX_SLOTS = 8640
const MAX_SLOTS_PER_LINE = 2000

interface LineStats {
  seconds: number
  edits: number
  visits: number
  /** Cursor visits and edits on this line, by minute of the session. */
  minutes: Record<number, { visits: number; edits: number }>
  /** Seconds the cursor was on this line, by slot. Absent in older recordings. */
  slots?: Record<number, number>
}

interface MinuteStats {
  activeSeconds: number
  keystrokes: number
  edits: number
  cursorMoves: number
  pastes: number
}

export interface RecorderState {
  startedAt: string
  clock: number
  activeSeconds: number
  timesAway: number
  /** Index 0 is line 1. Entries move with their lines as text is inserted or removed. */
  lines: (LineStats | null)[]
  minutes: Record<number, MinuteStats>
}

/** The parts of a Monaco content change that matter here. */
export interface TextChange {
  range: { startLineNumber: number; startColumn: number; endLineNumber: number; endColumn: number }
  text: string
}

export class ActivityRecorder {
  private state: RecorderState
  private cursorLine: number | null = null
  private lastInteraction: number | null = null

  constructor(state?: RecorderState, now: () => Date = () => new Date()) {
    this.state = state ?? {
      startedAt: now().toISOString(),
      clock: 0,
      activeSeconds: 0,
      timesAway: 0,
      lines: [],
      minutes: {},
    }
  }

  /** Where the cursor is, without counting a visit (the file was just opened). */
  placeCursor(line: number): void {
    this.cursorLine = line
  }

  cursor(line: number): void {
    if (line === this.cursorLine) return
    this.cursorLine = line
    this.interact()
    const minute = this.minute()
    if (!minute) return
    minute.cursorMoves += 1
    const stats = this.line(line)
    if (!stats) return
    stats.visits += 1
    this.lineMinute(stats).visits += 1
  }

  /** Changes must be ordered from the end of the document to its start, as Monaco reports them. */
  change(changes: readonly TextChange[]): void {
    for (const { range, text } of changes) {
      const removed = range.endLineNumber - range.startLineNumber
      const added = text.split('\n').length - 1
      const first = range.startLineNumber
      let editedFrom = first

      if (removed === 0 && added > 0 && range.startColumn === 1 && range.endColumn === 1 && text.endsWith('\n')) {
        // Whole lines inserted above: the existing line moves down with its history.
        this.insert(first - 1, added)
      } else {
        // The replaced lines collapse into the first one, then any new lines follow it.
        for (let i = 0; i < removed; i++) this.mergeNextInto(first)
        if (added > 0) this.insert(first, added)
        editedFrom = first
      }

      this.interact()
      const minute = this.minute()
      if (!minute) continue
      minute.edits += 1
      const lastEdited = Math.min(editedFrom + added - (text.endsWith('\n') ? 1 : 0), MAX_LINE)
      for (let n = editedFrom; n <= Math.max(editedFrom, lastEdited); n++) {
        const stats = this.line(n)
        if (!stats) break
        stats.edits += 1
        this.lineMinute(stats).edits += 1
      }
    }
  }

  keystroke(): void {
    this.interact()
    const minute = this.minute()
    if (minute) minute.keystrokes += 1
  }

  paste(): void {
    this.interact()
    const minute = this.minute()
    if (minute) minute.pastes += 1
  }

  /** One second passed with the file open and the page visible. */
  tick(): void {
    this.state.clock += 1
    if (this.lastInteraction === null || this.state.clock - this.lastInteraction > IDLE_AFTER_SECONDS) return
    const minute = this.minute(this.state.clock - 1)
    if (!minute) return
    this.state.activeSeconds += 1
    minute.activeSeconds += 1
    const stats = this.cursorLine === null ? null : this.line(this.cursorLine)
    if (!stats) return
    stats.seconds += 1
    const slot = Math.floor((this.state.clock - 1) / SLOT_SECONDS)
    if (slot >= MAX_SLOTS) return
    const slots = (stats.slots ??= {})
    slots[slot] = (slots[slot] ?? 0) + 1
  }

  leftPage(): void {
    this.state.timesAway += 1
  }

  serialize(): RecorderState {
    return this.state
  }

  /** The summary sent with a submission. */
  snapshot(): CodingActivity {
    const { startedAt, clock, activeSeconds, timesAway, lines, minutes } = this.state
    const perMinute = new Map<number, CodingActivity['minutes'][number]['lines']>()
    const lineRecords: CodingActivity['lines'] = []

    lines.slice(0, MAX_LINE).forEach((stats, index) => {
      if (!stats) return
      const line = index + 1
      const slots = Object.entries(stats.slots ?? {})
        .slice(0, MAX_SLOTS_PER_LINE)
        .map(([slot, seconds]) => ({ slot: Number(slot), seconds }))
      lineRecords.push({
        line,
        seconds: stats.seconds,
        edits: stats.edits,
        visits: stats.visits,
        ...(slots.length ? { slots } : {}),
      })
      for (const [minute, counts] of Object.entries(stats.minutes)) {
        const list = perMinute.get(Number(minute)) ?? []
        if (list.length < MAX_LINES_PER_MINUTE) list.push({ line, ...counts })
        perMinute.set(Number(minute), list)
      }
    })

    return {
      version: 1,
      startedAt,
      durationSeconds: clock,
      activeSeconds,
      timesAway,
      lines: lineRecords,
      minutes: Object.entries(minutes)
        .map(([minute, stats]) => ({ minute: Number(minute), ...stats, lines: perMinute.get(Number(minute)) ?? [] }))
        .sort((a, b) => a.minute - b.minute),
    }
  }

  private interact(): void {
    this.lastInteraction = this.state.clock
  }

  private minute(second = this.state.clock): MinuteStats | null {
    const index = Math.floor(second / 60)
    if (index >= MAX_MINUTES) return null
    return (this.state.minutes[index] ??= { activeSeconds: 0, keystrokes: 0, edits: 0, cursorMoves: 0, pastes: 0 })
  }

  private line(line: number): LineStats | null {
    if (line < 1 || line > MAX_LINE) return null
    while (this.state.lines.length < line) this.state.lines.push(null)
    return (this.state.lines[line - 1] ??= { seconds: 0, edits: 0, visits: 0, minutes: {} })
  }

  private lineMinute(stats: LineStats) {
    const index = Math.min(Math.floor(this.state.clock / 60), MAX_MINUTES - 1)
    return (stats.minutes[index] ??= { visits: 0, edits: 0 })
  }

  /** Inserts `count` untouched lines at array position `index`. */
  private insert(index: number, count: number): void {
    if (index >= this.state.lines.length) return
    this.state.lines.splice(index, 0, ...Array<null>(Math.min(count, MAX_LINE)).fill(null))
    if (this.cursorLine !== null && this.cursorLine > index) this.cursorLine += count
  }

  /** Removes the line after `line`, adding its history to `line`. */
  private mergeNextInto(line: number): void {
    if (line >= this.state.lines.length) return
    const [removed] = this.state.lines.splice(line, 1)
    if (!removed) return
    const target = this.line(line)
    if (!target) return
    target.seconds += removed.seconds
    target.edits += removed.edits
    target.visits += removed.visits
    for (const [slot, seconds] of Object.entries(removed.slots ?? {})) {
      const slots = (target.slots ??= {})
      slots[Number(slot)] = (slots[Number(slot)] ?? 0) + seconds
    }
    for (const [minute, counts] of Object.entries(removed.minutes)) {
      const into = (target.minutes[Number(minute)] ??= { visits: 0, edits: 0 })
      into.visits += counts.visits
      into.edits += counts.edits
    }
  }
}
