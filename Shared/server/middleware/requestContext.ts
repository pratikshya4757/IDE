import { randomUUID } from 'node:crypto'

import type { NextFunction, Request, Response } from 'express'
import type { Logger } from 'pino'

declare module 'express-serve-static-core' {
  interface Request {
    requestId: string
    /** Identity used for throttling. Phase 2+: the authenticated user id; now the client IP. */
    clientKey: string
  }
}

const REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/

/** Assigns a request id (accepting a well-formed upstream one) and logs one line per request. */
export function requestContext(logger: Logger) {
  return (req: Request, res: Response, next: NextFunction) => {
    const incoming = req.get('x-request-id')
    req.requestId = incoming && REQUEST_ID.test(incoming) ? incoming : randomUUID()
    req.clientKey = req.ip ?? 'unknown'
    res.setHeader('X-Request-Id', req.requestId)

    const started = performance.now()
    res.on('finish', () => {
      logger.info(
        {
          requestId: req.requestId,
          method: req.method,
          path: req.path, // path only: query strings are not logged
          status: res.statusCode,
          durationMs: Math.round(performance.now() - started),
        },
        'http.request',
      )
    })
    next()
  }
}
