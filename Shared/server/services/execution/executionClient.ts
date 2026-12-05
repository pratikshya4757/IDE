import type { Logger } from 'pino'
import { z } from 'zod'

import { AppError, type ErrorCode } from '../../lib/errors.js'
import {
  ExecutionResultSchema,
  RuntimesSchema,
  type ExecutionResult,
  type Language,
  type Runtimes,
} from '../../types/execution.js'

/**
 * Internal client for the Python/FastAPI execution service.
 *
 * The only place in the system that knows the execution service's address and
 * credentials. Upstream failures are mapped to safe AppErrors; raw upstream
 * responses, URLs and error details never reach the browser.
 */
export interface ExecutionClient {
  execute(input: { executionId: string; language: Language; code: string; stdin: string }, requestId: string): Promise<ExecutionResult>
  runtimes(requestId: string): Promise<Runtimes>
  ping(): Promise<boolean>
}

export interface ExecutionClientOptions {
  baseUrl: string
  token?: string
  timeoutMs: number
  logger: Logger
  fetchImpl?: typeof fetch
}

const UpstreamErrorSchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) })

/** Upstream error codes whose messages are authored by us and safe to pass through. */
const PASSTHROUGH: Record<string, { status: number; code: ErrorCode }> = {
  INVALID_REQUEST: { status: 400, code: 'INVALID_REQUEST' },
  PAYLOAD_TOO_LARGE: { status: 413, code: 'PAYLOAD_TOO_LARGE' },
  LANGUAGE_UNAVAILABLE: { status: 503, code: 'LANGUAGE_UNAVAILABLE' },
  EXECUTION_BUSY: { status: 503, code: 'EXECUTION_BUSY' },
}

export function createExecutionClient(options: ExecutionClientOptions): ExecutionClient {
  const { baseUrl, token, timeoutMs, logger } = options
  const doFetch = options.fetchImpl ?? fetch

  async function call<T>(
    path: string,
    init: RequestInit,
    schema: z.ZodType<T>,
    requestId: string,
    timeout = timeoutMs,
  ): Promise<T> {
    const headers = new Headers(init.headers)
    headers.set('Accept', 'application/json')
    headers.set('X-Request-Id', requestId)
    if (token) headers.set('X-Internal-Token', token)

    let response: Response
    try {
      response = await doFetch(new URL(path, baseUrl), { ...init, headers, signal: AbortSignal.timeout(timeout) })
    } catch (error) {
      const timedOut = error instanceof DOMException && error.name === 'TimeoutError'
      logger.error({ requestId, err: errorName(error), timedOut }, 'execution_service.request_failed')
      throw timedOut
        ? new AppError(504, 'EXECUTION_SERVICE_TIMEOUT', 'The execution service did not respond in time.', { cause: error })
        : new AppError(503, 'EXECUTION_SERVICE_UNAVAILABLE', 'The execution service is unavailable. Please try again shortly.', {
            cause: error,
            retryAfterSeconds: 5,
          })
    }

    const body: unknown = await response.json().catch(() => null)

    if (!response.ok) {
      const parsed = UpstreamErrorSchema.safeParse(body)
      const upstreamCode = parsed.success ? parsed.data.error.code : 'UNKNOWN'
      const mapped = PASSTHROUGH[upstreamCode]
      if (mapped && parsed.success) {
        const retryAfter = Number(response.headers.get('Retry-After'))
        throw new AppError(mapped.status, mapped.code, parsed.data.error.message, {
          retryAfterSeconds: retryAfter > 0 ? retryAfter : undefined,
        })
      }
      // 401 here means Express and FastAPI disagree on the internal token: an
      // operator problem, never reported to the browser as an auth failure.
      logger.error({ requestId, upstreamStatus: response.status, upstreamCode }, 'execution_service.error_response')
      throw new AppError(502, 'EXECUTION_SERVICE_ERROR', 'The execution service returned an error.')
    }

    const parsed = schema.safeParse(body)
    if (!parsed.success) {
      logger.error({ requestId }, 'execution_service.invalid_response')
      throw new AppError(502, 'EXECUTION_SERVICE_ERROR', 'The execution service returned an invalid response.')
    }
    return parsed.data
  }

  return {
    execute(input, requestId) {
      return call(
        '/internal/v1/executions',
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) },
        ExecutionResultSchema,
        requestId,
      )
    },
    runtimes(requestId) {
      return call('/internal/v1/runtimes', { method: 'GET' }, RuntimesSchema, requestId, 15_000)
    },
    async ping() {
      try {
        const response = await doFetch(new URL('/health', baseUrl), { signal: AbortSignal.timeout(2000) })
        return response.ok
      } catch {
        return false
      }
    },
  }
}

function errorName(error: unknown): string {
  if (error instanceof Error) {
    const cause = (error as Error & { cause?: { code?: string } }).cause
    return cause?.code ?? error.name
  }
  return 'unknown'
}
