import type { NextFunction, Request, Response } from 'express'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import type { Logger } from 'pino'

import { AppError } from '../lib/errors.js'

/**
 * - authenticated: a valid access token was presented; `req.user` is set
 * - anonymous:     no token, or the token is invalid/expired
 * - forbidden:     a valid token, but the account did not sign in with an allowed provider
 * - unavailable:   the token could not be checked (auth provider unreachable or not configured)
 */
type AuthState = 'authenticated' | 'anonymous' | 'forbidden' | 'unavailable'

declare module 'express-serve-static-core' {
  interface Request {
    user?: User | null
    authState?: AuthState
  }
}

/**
 * Identifies the caller from `Authorization: Bearer <Supabase access token>`.
 * It never rejects by itself — routes opt in to enforcement with `requireAuth()`.
 * On success `req.clientKey` becomes the user id, so throttling is per user.
 */
export function authenticate(
  supabase: SupabaseClient | null,
  logger: Logger,
  allowedProviders: readonly string[],
) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    req.authState = 'anonymous'

    const header = req.get('authorization')
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : ''
    if (!token) return next()

    if (!supabase) {
      req.authState = 'unavailable'
      return next()
    }

    try {
      const { data, error } = await supabase.auth.getUser(token)
      if (!error && data.user && !usesAllowedProvider(data.user, allowedProviders)) {
        // Signed in, but not through a permitted method (e.g. email/password when only Google is allowed).
        req.authState = 'forbidden'
        logger.warn({ requestId: req.requestId, userId: data.user.id }, 'auth.provider_not_allowed')
      } else if (!error && data.user) {
        req.user = data.user
        req.authState = 'authenticated'
        req.clientKey = `user:${data.user.id}`
      } else if (error && (error.status === undefined || error.status >= 500)) {
        // Network failure or provider error: not the caller's fault.
        req.authState = 'unavailable'
        logger.error({ requestId: req.requestId, err: error.name }, 'auth.provider_unavailable')
      }
      // Otherwise the token is invalid or expired → anonymous.
    } catch (error) {
      req.authState = 'unavailable'
      logger.error({ requestId: req.requestId, err: error instanceof Error ? error.name : 'unknown' }, 'auth.provider_unavailable')
    }
    next()
  }
}

/** Rejects requests that do not come from a signed-in user. There is no guest access. */
export function requireAuth() {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (req.user) return next()
    if (req.authState === 'unavailable') {
      return next(
        new AppError(503, 'AUTH_UNAVAILABLE', 'Sign-in could not be verified right now. Please try again shortly.', {
          retryAfterSeconds: 5,
        }),
      )
    }
    if (req.authState === 'forbidden') {
      return next(new AppError(403, 'FORBIDDEN', 'This account cannot be used here. Please sign in with your email address.'))
    }
    next(new AppError(401, 'UNAUTHORIZED', 'Please sign in to continue.'))
  }
}

/** Supabase records every provider linked to an account in `app_metadata.providers`. */
function usesAllowedProvider(user: User, allowed: readonly string[]): boolean {
  const meta = user.app_metadata ?? {}
  const providers = Array.isArray(meta.providers) ? (meta.providers as unknown[]) : [meta.provider]
  return providers.some((p) => typeof p === 'string' && allowed.includes(p.toLowerCase()))
}
