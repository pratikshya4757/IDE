import type { User } from '@supabase/supabase-js'
import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'

import { AppError } from '../../Shared/server/lib/errors.js'
import type { LiveEvent, LiveHub, StudentIdentity } from '../../Shared/server/services/live/liveHub.js'
import { LANGUAGES } from '../../Shared/server/types/execution.js'

const MAX_STREAMS = 20
/** Streams are closed periodically so the client reconnects and is authorized again. */
const STREAM_LIFETIME_MS = 10 * 60_000
const KEEPALIVE_MS = 15_000
const MAX_BUFFERED_BYTES = 2 * 1024 * 1024

/** Identity always comes from the verified token, never from the request body. */
export function identityOf(user: User): StudentIdentity {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>
  const email = user.email ?? ''
  const name = typeof meta.full_name === 'string' && meta.full_name ? meta.full_name : (email.split('@')[0] || 'Student')
  return { userId: user.id, name, email }
}

export function createLiveController(hub: LiveHub, limits: { maxCodeBytes: number }) {
  const schema = z.strictObject({
    fileName: z.string().min(1).max(200).nullable(),
    language: z.enum(LANGUAGES).nullable(),
    code: z
      .string()
      .refine((s) => Buffer.byteLength(s, 'utf8') <= limits.maxCodeBytes)
      .optional(),
  })

  return {
    activity(req: Request, res: Response, next: NextFunction) {
      const parsed = schema.safeParse(req.body)
      if (!parsed.success) return next(new AppError(400, 'INVALID_REQUEST', 'Invalid activity report.'))
      res.json({ ok: true, ...hub.report(identityOf(req.user!), parsed.data) })
    },

    /** Server-Sent Events: a snapshot, then every change as it happens. */
    stream(_req: Request, res: Response, next: NextFunction) {
      if (hub.subscriberCount >= MAX_STREAMS) {
        return next(new AppError(429, 'RATE_LIMITED', 'Too many live viewers are connected.', { retryAfterSeconds: 10 }))
      }
      res.status(200)
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store, no-transform')
      res.setHeader('X-Accel-Buffering', 'no')
      res.flushHeaders()

      const send = (event: LiveEvent) => {
        // A viewer that cannot keep up is dropped; it reconnects and gets a fresh snapshot.
        if (res.writableLength > MAX_BUFFERED_BYTES) return res.destroy()
        res.write(`data: ${JSON.stringify(event)}\n\n`)
      }
      send({ type: 'snapshot', students: hub.snapshot() })
      const unsubscribe = hub.subscribe(send)

      const keepalive = setInterval(() => {
        hub.sweep()
        res.write(': keepalive\n\n')
      }, KEEPALIVE_MS)
      const lifetime = setTimeout(() => res.end(), STREAM_LIFETIME_MS)

      res.on('close', () => {
        unsubscribe()
        clearInterval(keepalive)
        clearTimeout(lifetime)
      })
    },
  }
}
