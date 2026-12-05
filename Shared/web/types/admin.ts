import type { AttemptEvent, GradingState } from '@shared/types/tests'

export type CandidateStatus = 'Completed' | 'In Progress'

/** One stored code submission. Submissions are not graded. */
export interface QuestionAnswer {
  id: string
  title: string
  language: string
  /** ISO date-time. */
  submittedAt: string | null
  code: string
  /** Whether activity was recorded, so a heatmap can be generated. */
  hasActivity: boolean
}

/** A test attempt on a candidate's record (from the tests store, joined by email). */
export interface CandidateTest {
  attemptId: string
  testId: string
  title: string
  state: 'in_progress' | 'submitted'
  startedAt: string
  deadline: string
  submittedAt: string | null
  grading: GradingState
  score: number
  maxScore: number
  answered: number
  questionCount: number
  lastActivityAt: string
  events: AttemptEvent[]
}

export interface Candidate {
  id: string
  name: string
  email: string
  avatarUrl?: string | null
  assessmentName: string | null
  assessmentDuration: string | null
  /** ISO date-time. */
  submissionTime: string | null
  status: CandidateStatus
  questions: QuestionAnswer[]
  /** Test attempts, newest first. */
  tests: CandidateTest[]
}

export type AdminNavTab =
  | 'live'
  | 'dashboard'
  | 'candidates'
  | 'candidate-details'
  | 'coding-answers'
  | 'generate-heatmap'
  | 'tests'
  | 'test-results'

// --- Heatmaps, built from recorded activity (data/heatmapTelemetry.ts) ---
export type LineActivityLevel = 'none' | 'low' | 'medium' | 'high'

export interface LineActivityTelemetry {
  lineNumber: number
  code: string
  activityLevel: LineActivityLevel
  timeSpentSeconds: number
  timeSpentFormatted: string
  editsCount: number
  visitsCount: number
}

/** Lines of code (rows) against time (columns). */
export interface MatrixHeatmapData {
  /** 'seconds' of cursor time; 'events' (edits and visits) for recordings without line timing. */
  metric: 'seconds' | 'events'
  intervals: { label: string; range: string }[]
  rows: { lineNumber: number; text: string; values: number[] }[]
  /** The highest value in any cell: the darkest colour. */
  max: number
  peak: { lineNumber: number; range: string; value: number } | null
  /** Cursor seconds that cannot be placed in a column. */
  untimedSeconds: number
}

export interface SessionTimelineInterval {
  timeRange: string
  minuteRange: string
  activityLevel: 'High' | 'Medium' | 'Low' | 'Idle'
  activityPercentage: number // 0-100
  description: string
  keystrokes: number
  edits: number
  cursorMoves: number
  keyAction?: string
}

export interface QuestionHeatmapData {
  questionId: string
  questionTitle: string
  candidateId: string
  candidateName: string
  sessionDurationMinutes: number
  intervalMinutes: number
  lineActivity: LineActivityTelemetry[]
  matrix: MatrixHeatmapData
  timeline: SessionTimelineInterval[]
  summary: {
    totalCursorVisits: number
    mostTimeLine: string
    highActivityLinesCount: number
    totalKeystrokes: number
    activeTime: string
    pastes: number
    timesAway: number
  }
}
