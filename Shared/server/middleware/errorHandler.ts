import type { NextFunction, Request, Response } from 'express'
import type { Logger } from 'pino'

import { AppError } from '../lib/errors.js'

interface BodyParserError extends Error {
  type?: string
  status?: number
}

export function notFound(req: Request, _res: Response, next: NextFunction) {
  next(new AppError(404, 'NOT_FOUND', `No route for ${req.method} ${req.path}.`))
}

/**
 * Single exit point for errors. Clients get `{ error: { code, message, requestId } }`
 * — never stack traces, upstream URLs, paths or environment details.
 */
export function errorHandler(logger: Logger) {
  // Express recognises error handlers by arity, so all four parameters are required.
  return (error: unknown, req: Request, res: Response, _next: NextFunction) => {
    const appError = toAppError(error)

    if (appError.status >= 500) {
      logger.error({ requestId: req.requestId, errorCode: appError.code, err: error }, 'http.error')
    } else {
      logger.warn({ requestId: req.requestId, errorCode: appError.code, status: appError.status }, 'http.client_error')
    }

    if (res.headersSent) return
    if (appError.retryAfterSeconds) res.setHeader('Retry-After', String(appError.retryAfterSeconds))
    res.status(appError.status).json({
      error: { code: appError.code, message: appError.message, requestId: req.requestId },
    })
  }
}

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error
  const bp = error as BodyParserError
  if (bp?.type === 'entity.too.large') {
    return new AppError(413, 'PAYLOAD_TOO_LARGE', 'The request is too large.')
  }
  if (bp?.type === 'entity.parse.failed') {
    return new AppError(400, 'INVALID_REQUEST', 'The request body is not valid JSON.')
  }
  if (bp?.type === 'encoding.unsupported' || bp?.type === 'charset.unsupported') {
    return new AppError(400, 'INVALID_REQUEST', 'Unsupported request encoding.')
  }
  return new AppError(500, 'INTERNAL_ERROR', 'An unexpected error occurred.', { cause: error })
}
