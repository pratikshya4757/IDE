/**
 * Application errors. `message` is always safe to show to end users; internal
 * details go to `cause` and are only logged server-side.
 */
export type ErrorCode =
  | 'INVALID_REQUEST'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'AUTH_UNAVAILABLE'
  | 'DATABASE_ERROR'
  | 'SERVICE_UNAVAILABLE'
  | 'NOT_FOUND'
  | 'REQUEST_TIMEOUT'
  | 'PAYLOAD_TOO_LARGE'
  | 'RATE_LIMITED'
  | 'RUN_IN_PROGRESS'
  | 'INTERNAL_ERROR'
  | 'EXECUTION_SERVICE_ERROR'
  | 'EXECUTION_SERVICE_UNAVAILABLE'
  | 'LANGUAGE_UNAVAILABLE'
  | 'EXECUTION_BUSY'
  | 'EXECUTION_SERVICE_TIMEOUT'
  | 'EMAIL_DELIVERY_FAILED'

export class AppError extends Error {
  readonly status: number
  readonly code: ErrorCode
  readonly retryAfterSeconds?: number

  constructor(
    status: number,
    code: ErrorCode,
    message: string,
    options: { cause?: unknown; retryAfterSeconds?: number } = {},
  ) {
    super(message, { cause: options.cause })
    this.name = 'AppError'
    this.status = status
    this.code = code
    this.retryAfterSeconds = options.retryAfterSeconds
  }
}
