import { randomBytes } from 'node:crypto'

import type { NextFunction, Request, Response } from 'express'

import { AppError } from '../lib/errors.js'
import { sameText, verifyPassword } from '../services/company/password.js'

const COOKIE = 'company_session'
const SESSION_MS = 8 * 60 * 60 * 1000
const MAX_FAILURES = 5
const FAILURE_WINDOW_MS = 60_000

export interface CompanyAuthOptions {
  username?: string
  passwordHash?: string
  /** Send the cookie over HTTPS only. */
  secureCookie: boolean
}

/**
 * The company dashboard's single account. A successful sign-in gets a random
 * session id in a cookie the page's scripts cannot read. Sessions are held in
 * memory, so restarting the server signs the company out.
 */
export function createCompanyAuth({ username, passwordHash, secureCookie }: CompanyAuthOptions) {
  const sessions = new Map<string, number>()
  let failures = { count: 0, resetAt: 0 }

  const sessionId = (req: Request) =>
    req
      .get('cookie')
      ?.split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${COOKIE}=`))
      ?.slice(COOKIE.length + 1)

  const signedIn = (req: Request) => {
    const id = sessionId(req)
    const expires = id ? sessions.get(id) : undefined
    return expires !== undefined && expires > Date.now()
  }

  const setCookie = (res: Response, value: string, maxAgeSeconds: number) =>
    res.setHeader(
      'Set-Cookie',
      `${COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/api/v1/company; Max-Age=${maxAgeSeconds}${secureCookie ? '; Secure' : ''}`,
    )

  return {
    login(req: Request, res: Response, next: NextFunction) {
      if (!username || !passwordHash) {
        return next(new AppError(503, 'SERVICE_UNAVAILABLE', 'Company sign-in is not set up on this server.'))
      }
      const now = Date.now()
      if (failures.resetAt <= now) failures = { count: 0, resetAt: now + FAILURE_WINDOW_MS }
      if (failures.count >= MAX_FAILURES) {
        return next(
          new AppError(429, 'RATE_LIMITED', 'Too many failed attempts. Please wait a minute.', {
            retryAfterSeconds: Math.ceil((failures.resetAt - now) / 1000),
          }),
        )
      }
      const body = (req.body ?? {}) as { username?: unknown; password?: unknown }
      const given = typeof body.username === 'string' ? body.username : ''
      const secret = typeof body.password === 'string' ? body.password.slice(0, 200) : ''
      // Check both, so the response does not reveal which one was wrong.
      const userOk = sameText(given, username)
      const passwordOk = verifyPassword(secret, passwordHash)
      if (!userOk || !passwordOk) {
        failures.count += 1
        return next(new AppError(401, 'UNAUTHORIZED', 'Wrong username or password.'))
      }
      for (const [id, expires] of sessions) if (expires <= now) sessions.delete(id)
      const id = randomBytes(32).toString('hex')
      sessions.set(id, now + SESSION_MS)
      setCookie(res, id, SESSION_MS / 1000)
      res.json({ signedIn: true })
    },

    logout(req: Request, res: Response) {
      const id = sessionId(req)
      if (id) sessions.delete(id)
      setCookie(res, '', 0)
      res.json({ signedIn: false })
    },

    session(req: Request, res: Response) {
      res.json({ signedIn: signedIn(req) })
    },

    require(req: Request, _res: Response, next: NextFunction) {
      next(signedIn(req) ? undefined : new AppError(401, 'UNAUTHORIZED', 'Sign in to the company dashboard.'))
    },
  }
}
