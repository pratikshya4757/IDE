import type { LanguageId } from '@/config/languages'
import { ApiError, type HttpClient } from '@/services/api/httpClient'

/**
 * Real-time link between students and the admin portal.
 *   students: POST /activity            (what I am working on)
 *   admins:   GET  /admin/live (SSE)    (everyone, as it changes)
 */

export interface LiveStudent {
  userId: string
  name: string
  email: string
  online: boolean
  lastSeen: string
  fileName: string | null
  language: LanguageId | null
  code: string
  codeUpdatedAt: string | null
  lastRun: { status: string; executionTimeMs: number | null; at: string } | null
  lastSubmission: { submissionId: string; fileName: string; at: string } | null
}

export type LiveEvent =
  | { type: 'snapshot'; students: LiveStudent[] }
  | { type: 'student'; student: LiveStudent }
  | { type: 'submission'; userId: string; submissionId: string }
  /** A test attempt changed: started, answered, ran, submitted or graded. */
  | { type: 'test'; userId: string; attemptId: string }

export interface ActivityReport {
  fileName: string | null
  language: LanguageId | null
  code?: string
}

export interface LiveService {
  report(activity: ActivityReport): Promise<{ needsCode: boolean }>
  /** Resolves when the stream ends; rejects with ApiError if it cannot be opened. */
  subscribe(onEvent: (event: LiveEvent) => void, signal: AbortSignal): Promise<void>
}

export function createHttpLiveService(
  http: HttpClient,
  { baseUrl }: { baseUrl: string },
): LiveService {
  return {
    report: (activity) => http.post<{ needsCode: boolean }>('/activity', activity),

    async subscribe(onEvent, signal) {
      const response = await fetch(`${baseUrl}/admin/live`, {
        headers: { Accept: 'text/event-stream' },
        signal,
      })
      if (!response.ok || !response.body) {
        throw new ApiError(response.status, 'Could not open the live connection.', null)
      }

      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      let buffer = ''
      for (;;) {
        const { value, done } = await reader.read()
        if (done) return
        buffer += value
        const blocks = buffer.split('\n\n')
        buffer = blocks.pop() ?? ''
        for (const block of blocks) {
          if (!block.startsWith('data: ')) continue // keepalive comment
          onEvent(JSON.parse(block.slice(6)) as LiveEvent)
        }
      }
    },
  }
}
