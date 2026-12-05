/**
 * Builds the three heatmaps from the activity recorded while a candidate wrote
 * a submission. It only counts and groups recorded events; colours compare each
 * line, cell or window with the highest one in the same session.
 */

import type { CodingActivity } from '@shared/services/contracts'
import type {
  Candidate,
  LineActivityLevel,
  LineActivityTelemetry,
  MatrixHeatmapData,
  QuestionAnswer,
  QuestionHeatmapData,
  SessionTimelineInterval,
} from '@shared/types/admin'

/** The recorder times cursor positions in slots of this many seconds. */
const SLOT_SECONDS = 10
/** The matrix uses the shortest of these column widths (seconds) that keeps it to a dozen columns. */
const COLUMN_WIDTHS = [10, 20, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200]
const MAX_MATRIX_COLUMNS = 12

export function formatSeconds(total: number): string {
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return minutes ? `${minutes}m ${seconds}s` : `${seconds}s`
}

/** Short sessions get one-minute windows; long ones stay around a dozen windows. */
function intervalSize(durationMinutes: number): number {
  if (durationMinutes <= 6) return 1
  if (durationMinutes <= 60) return 5
  return Math.ceil(durationMinutes / 60) * 5
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

const clockLabel = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

function buildMatrix(codeLines: string[], activity: CodingActivity): MatrixHeatmapData {
  // Time on lines that are no longer in the submitted code has no row.
  const recorded = activity.lines.filter((l) => l.line <= codeLines.length)
  const timed = recorded.some((l) => l.slots?.length) || !recorded.some((l) => l.seconds)
  const duration = Math.max(1, activity.durationSeconds)
  // Older recordings only counted events per minute, so their columns are whole minutes.
  const widths = timed ? COLUMN_WIDTHS : COLUMN_WIDTHS.filter((w) => w % 60 === 0)
  const width = widths.find((w) => Math.ceil(duration / w) <= MAX_MATRIX_COLUMNS) ?? widths.at(-1)!
  const columns = Math.ceil(duration / width)
  const columnAt = (second: number) => Math.min(Math.floor(second / width), columns - 1)

  const intervals = Array.from({ length: columns }, (_, i) => ({
    label: clockLabel(i * width),
    range: `${clockLabel(i * width)}–${clockLabel((i + 1) * width)}`,
  }))
  const rows = codeLines.map((text, i) => ({ lineNumber: i + 1, text, values: Array<number>(columns).fill(0) }))

  let untimedSeconds = 0
  if (timed) {
    for (const entry of recorded) {
      let placed = 0
      for (const { slot, seconds } of entry.slots ?? []) {
        rows[entry.line - 1]!.values[columnAt(slot * SLOT_SECONDS)]! += seconds
        placed += seconds
      }
      untimedSeconds += Math.max(0, entry.seconds - placed)
    }
  } else {
    for (const minute of activity.minutes) {
      for (const entry of minute.lines) {
        const row = rows[entry.line - 1]
        if (row) row.values[columnAt(minute.minute * 60)]! += entry.visits + entry.edits
      }
    }
  }

  let peak: MatrixHeatmapData['peak'] = null
  for (const row of rows) {
    for (const [i, value] of row.values.entries()) {
      if (value > (peak?.value ?? 0)) peak = { lineNumber: row.lineNumber, range: intervals[i]!.range, value }
    }
  }

  return { metric: timed ? 'seconds' : 'events', intervals, rows, max: peak?.value ?? 0, peak, untimedSeconds }
}

export function buildHeatmap(
  candidate: Candidate,
  question: QuestionAnswer,
  activity: CodingActivity,
): QuestionHeatmapData {
  const codeLines = question.code.split('\n')
  const durationMinutes = Math.max(1, Math.ceil(activity.durationSeconds / 60))
  const size = intervalSize(durationMinutes)
  const intervalCount = Math.ceil(durationMinutes / size)

  /* ------------------------ A. Line-wise activity ------------------------ */
  const recorded = new Map(activity.lines.map((l) => [l.line, l]))
  const weight = (l: { seconds: number; edits: number; visits: number }) => l.seconds + l.edits * 5 + l.visits * 2
  const busiest = Math.max(0, ...activity.lines.filter((l) => l.line <= codeLines.length).map(weight))

  const lineActivity: LineActivityTelemetry[] = codeLines.map((code, index) => {
    const stats = recorded.get(index + 1) ?? { seconds: 0, edits: 0, visits: 0 }
    const share = busiest ? weight(stats) / busiest : 0
    const activityLevel: LineActivityLevel = share >= 0.66 ? 'high' : share >= 0.33 ? 'medium' : share > 0 ? 'low' : 'none'
    return {
      lineNumber: index + 1,
      code,
      activityLevel,
      timeSpentSeconds: stats.seconds,
      timeSpentFormatted: formatSeconds(stats.seconds),
      editsCount: stats.edits,
      visitsCount: stats.visits,
    }
  })

  /* --------------------------- B. Time matrix --------------------------- */
  const matrix = buildMatrix(codeLines, activity)
  const mostTime = lineActivity.reduce<LineActivityTelemetry | null>(
    (best, l) => (l.timeSpentSeconds > (best?.timeSpentSeconds ?? 0) ? l : best),
    null,
  )
  const intervals = Array.from({ length: intervalCount }, (_, i) => ({
    intervalLabel: `${i * size}–${(i + 1) * size}`,
    startMinute: i * size,
    endMinute: (i + 1) * size,
  }))

  /* ------------------------- C. Session timeline ------------------------ */
  const timeline: SessionTimelineInterval[] = intervals.map((interval) => {
    const minutes = activity.minutes.filter((m) => m.minute >= interval.startMinute && m.minute < interval.endMinute)
    const sum = (key: 'activeSeconds' | 'keystrokes' | 'edits' | 'cursorMoves' | 'pastes') =>
      minutes.reduce((acc, m) => acc + m[key], 0)
    // The last window is usually only partly used.
    const length = Math.max(1, Math.min(size * 60, activity.durationSeconds - interval.startMinute * 60))
    const activeSeconds = sum('activeSeconds')
    const percent = Math.min(100, Math.round((activeSeconds / length) * 100))
    const pastes = sum('pastes')
    return {
      timeRange: `${interval.intervalLabel} min`,
      minuteRange: `${percent}% active`,
      activityLevel: percent >= 60 ? 'High' : percent >= 30 ? 'Medium' : percent > 0 ? 'Low' : 'Idle',
      activityPercentage: percent,
      description: `Active for ${formatSeconds(activeSeconds)} of ${formatSeconds(length)}`,
      keystrokes: sum('keystrokes'),
      edits: sum('edits'),
      cursorMoves: sum('cursorMoves'),
      keyAction: pastes ? `Pasted ${plural(pastes, 'time')}` : undefined,
    }
  })

  return {
    questionId: question.id,
    questionTitle: question.title,
    candidateId: candidate.id,
    candidateName: candidate.name,
    sessionDurationMinutes: durationMinutes,
    intervalMinutes: size,
    lineActivity,
    matrix,
    timeline,
    summary: {
      totalCursorVisits: lineActivity.reduce((sum, l) => sum + l.visitsCount, 0),
      mostTimeLine: mostTime ? `Line ${mostTime.lineNumber}` : '—',
      highActivityLinesCount: lineActivity.filter((l) => l.activityLevel === 'high').length,
      totalKeystrokes: activity.minutes.reduce((sum, m) => sum + m.keystrokes, 0),
      activeTime: formatSeconds(activity.activeSeconds),
      pastes: activity.minutes.reduce((sum, m) => sum + m.pastes, 0),
      timesAway: activity.timesAway,
    },
  }
}
