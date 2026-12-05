/**
 * Frontend ↔ Express API contracts.
 *
 * These DTOs describe what the browser will send to / receive from the
 * Node/Express application layer. The browser never talks to Python/FastAPI —
 * Express owns authentication and persistence and forwards execution /
 * analysis work to FastAPI with its own internal contract.
 */

import type { LanguageId } from '@shared/config/languages'

/* ------------------------------------------------------------------ */
/* Workspace                                                          */
/* ------------------------------------------------------------------ */

export interface WorkspaceFile {
  /** Stable identifier; also used as the Monaco model path (e.g. `/workspace/main.cpp`). */
  id: string
  name: string
  language: LanguageId
}

export interface WorkspaceSnapshot {
  files: WorkspaceFile[]
  openFileIds: string[]
  activeFileId: string | null
}

/* ------------------------------------------------------------------ */
/* Execution: POST /api/v1/execution/run (Express → FastAPI sandbox)   */
/* ------------------------------------------------------------------ */

/**
 * Mirrors the Express request schema. Later phases add optional fields
 * (sessionId, problemId, testCases, …) without changing these.
 */
export interface RunRequest {
  language: LanguageId
  code: string
  stdin: string
}

export type RunStatus =
  | 'success'
  | 'compile_error'
  | 'runtime_error'
  | 'timeout'
  | 'memory_limit'
  | 'output_limit'
  | 'system_error'

export type RunErrorType =
  | 'COMPILATION_ERROR'
  | 'RUNTIME_ERROR'
  | 'TIMEOUT'
  | 'MEMORY_LIMIT'
  | 'OUTPUT_LIMIT_EXCEEDED'
  | 'INVALID_REQUEST'
  | 'SYSTEM_ERROR'

export interface RunResult {
  executionId: string
  status: RunStatus
  stdout: string
  stderr: string
  exitCode: number | null
  executionTimeMs: number | null
  memoryUsageKb: number | null
  errorType: RunErrorType | null
  /** User-safe summary authored by the execution service. */
  message: string | null
  outputTruncated: boolean
  /** "docker" (isolated) or "unsafe-local" (development only, not isolated). */
  sandbox: string
}

export interface LanguageRuntime {
  available: boolean
  reason: string | null
  /** "docker" (isolated) or "unsafe-local" (development only, not isolated). */
  sandbox: string
  isolated: boolean
}

export interface ExecutionRuntimes {
  /** "docker", "unsafe-local", or "mixed" when languages are routed to different sandboxes. */
  sandbox: string
  /** True only when every language runs isolated. */
  isolated: boolean
  languages: Partial<Record<LanguageId, LanguageRuntime>>
  limits: Record<string, number>
}

/* ------------------------------------------------------------------ */
/* Submission (Phase 2/3: Express persists, FastAPI grades)           */
/* ------------------------------------------------------------------ */

export interface SubmissionRequest {
  /** Assessment / problem context — supplied by the assessment session in Phase 2. */
  problemId: string | null
  language: LanguageId
  fileName: string
  source: string
  /** How the file was written, recorded by the editor. */
  activity?: CodingActivity | null
}

/** Mirrors the server's schema in `server/src/types/activity.ts`. */
export interface CodingActivity {
  version: 1
  startedAt: string
  /** Seconds the file was open and the page visible. */
  durationSeconds: number
  /** Of those, seconds within a minute of the last interaction. */
  activeSeconds: number
  /** Times the student left the page while the file was open. */
  timesAway: number
  lines: {
    line: number
    seconds: number
    edits: number
    visits: number
    /** When the cursor was on the line: seconds per 10-second slot. */
    slots?: { slot: number; seconds: number }[]
  }[]
  minutes: {
    minute: number
    activeSeconds: number
    keystrokes: number
    edits: number
    cursorMoves: number
    pastes: number
    lines: { line: number; visits: number; edits: number }[]
  }[]
}

export type SubmissionStatus = 'queued' | 'accepted' | 'rejected' | 'unavailable'

export interface SubmissionResult {
  status: SubmissionStatus
  submissionId: string | null
  message: string
}
