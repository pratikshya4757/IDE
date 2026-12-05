import type { NextFunction, Request, Response } from 'express'

import type { Env } from '../config/env.js'
import { AppError } from '../lib/errors.js'
import { requireAuth } from './auth.js'

/**
 * - admin:   every page, every test and every student
 * - company: writes its own tests and sees only those tests' results
 */
export type StaffRole = 'admin' | 'company'

export interface Staff {
  role: StaffRole
  email: string
}

declare module 'express-serve-static-core' {
  interface Request {
    staff?: Staff
  }
}

type Lists = Pick<Env, 'ADMIN_EMAILS' | 'COMPANY_EMAILS'>

/** An email on both lists is an admin. */
export function roleOf(email: string | null | undefined, lists: Lists): StaffRole | null {
  const normalized = email?.trim().toLowerCase()
  if (!normalized) return null
  if (lists.ADMIN_EMAILS.includes(normalized)) return 'admin'
  if (lists.COMPANY_EMAILS.includes(normalized)) return 'company'
  return null
}

/** Lets in signed-in users whose email is on an allowed list. Sets `req.staff`. */
export function requireStaff(lists: Lists, roles: readonly StaffRole[] = ['admin', 'company']) {
  const signedIn = requireAuth()
  return (req: Request, res: Response, next: NextFunction) =>
    signedIn(req, res, (error?: unknown) => {
      if (error) return next(error)
      const email = req.user!.email ?? ''
      const role = roleOf(email, lists)
      if (!role) return next(new AppError(403, 'FORBIDDEN', 'This account does not have access to the admin portal.'))
      if (!roles.includes(role)) return next(new AppError(403, 'FORBIDDEN', 'Your account cannot open this page.'))
      req.staff = { role, email: email.trim().toLowerCase() }
      next()
    })
}
