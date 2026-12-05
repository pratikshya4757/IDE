import { ApiError, type HttpClient } from '@shared/services/api/httpClient'
import type { ExecutionRuntimes, RunRequest, RunResult } from '@shared/services/contracts'

/**
 * Runs code via the Node/Express API (`POST /api/v1/execution/run`).
 * The browser never knows where or how code is executed beyond that endpoint.
 */
export interface ExecutionService {
  run(request: RunRequest, signal?: AbortSignal): Promise<RunResult>
  runtimes(signal?: AbortSignal): Promise<ExecutionRuntimes>
}

/** A request-level failure (not a program failure) with a message safe to show. */
export class ExecutionRequestError extends Error {
  readonly status: number
  readonly code: string | null
  readonly retryAfterSeconds: number | null

  constructor(status: number, message: string, code: string | null, retryAfterSeconds: number | null) {
    super(message)
    this.name = 'ExecutionRequestError'
    this.status = status
    this.code = code
    this.retryAfterSeconds = retryAfterSeconds
  }
}

const CLIENT_TIMEOUT_MS = 60_000

export function createHttpExecutionService(http: HttpClient): ExecutionService {
  return {
    async run(request, signal) {
      const timeout = AbortSignal.timeout(CLIENT_TIMEOUT_MS)
      try {
        return await http.post<RunResult>('/execution/run', request, {
          signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        })
      } catch (error) {
        throw toExecutionError(error)
      }
    },
    async runtimes(signal) {
      try {
        return await http.get<ExecutionRuntimes>('/execution/runtimes', { signal })
      } catch (error) {
        throw toExecutionError(error)
      }
    },
  }
}

function toExecutionError(error: unknown): unknown {
  if (error instanceof DOMException && error.name === 'AbortError') return error
  if (error instanceof DOMException && error.name === 'TimeoutError') {
    return new ExecutionRequestError(408, 'The run request timed out. Please try again.', null, null)
  }
  if (!(error instanceof ApiError)) {
    return new ExecutionRequestError(0, 'Unexpected client error.', null, null)
  }
  const serverMessage = error.body?.message
  const code = error.body?.code ?? null
  const retry = error.retryAfterSeconds
  const withRetry = (m: string) => (retry ? `${m} Retry in ${retry}s.` : m)

  // Express always answers with a JSON error envelope. A 5xx without one came
  // from something in front of it (dev proxy, gateway) — the API is unreachable.
  const status = error.body === null && error.status >= 500 ? 0 : error.status

  switch (status) {
    case 0:
      return new ExecutionRequestError(0, 'Cannot reach the API server. Check that it is running.', code, retry)
    case 400:
      return new ExecutionRequestError(400, serverMessage ?? 'The run request was invalid.', code, retry)
    case 401:
      return new ExecutionRequestError(401, 'Your session has expired. Please sign in again.', code, retry)
    case 403:
      return new ExecutionRequestError(403, serverMessage ?? 'This account is not allowed to run code.', code, retry)
    case 404:
      return new ExecutionRequestError(404, 'The execution API was not found on the server.', code, retry)
    case 408:
    case 504:
      return new ExecutionRequestError(error.status, 'The execution request timed out. Please try again.', code, retry)
    case 413:
      return new ExecutionRequestError(413, serverMessage ?? 'The code or input is too large.', code, retry)
    case 429:
      return new ExecutionRequestError(429, withRetry(serverMessage ?? 'Too many runs.'), code, retry)
    case 502:
      return new ExecutionRequestError(502, 'The execution service returned an error. Please try again.', code, retry)
    case 503:
      return new ExecutionRequestError(503, withRetry(serverMessage ?? 'The execution service is unavailable.'), code, retry)
    default:
      return new ExecutionRequestError(error.status, 'The server encountered an error. Please try again.', code, retry)
  }
}
