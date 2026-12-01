import type { NextFunction, Request, Response } from 'express'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Logger } from 'pino'
import type { Transporter } from 'nodemailer'
import { z } from 'zod'

import { AppError } from '../lib/errors.js'
import type { RateLimitStore } from '../middleware/rateLimit.js'

const MagicLinkBody = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  // Supabase only honours URLs on the project's redirect allow-list.
  redirectTo: z.url({ protocol: /^https?$/ }).optional(),
})

const EMAIL_COOLDOWN_MS = 60_000

/**
 * Sends sign-in links over our own SMTP (Nodemailer): Supabase creates the user and token
 * (generateLink sends no email), so its built-in mailer's 2/hour limit never applies.
 */
export function createAuthController(
  supabase: SupabaseClient | null,
  mailer: Pick<Transporter, 'sendMail'> | null,
  fromEmail: string | undefined,
  store: RateLimitStore,
  logger: Logger,
) {
  return {
    async sendMagicLink(req: Request, res: Response, next: NextFunction) {
      const parsed = MagicLinkBody.safeParse(req.body)
      if (!parsed.success) return next(new AppError(400, 'INVALID_REQUEST', 'Enter a valid email address.'))
      const { email, redirectTo } = parsed.data

      if (!supabase || !mailer || !fromEmail) {
        return next(new AppError(503, 'AUTH_UNAVAILABLE', 'Email sign-in is not configured on this server.'))
      }

      // One link per address per minute, whoever asks for it.
      const { count, resetAt } = store.hit(`magic-link:${email}`, EMAIL_COOLDOWN_MS)
      if (count > 1) {
        const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000))
        return next(
          new AppError(429, 'RATE_LIMITED', `A link was just sent to this address. Try again in ${retryAfterSeconds}s.`, {
            retryAfterSeconds,
          }),
        )
      }

      const { data, error } = await supabase.auth.admin.generateLink({
        type: 'magiclink',
        email,
        options: redirectTo ? { redirectTo } : undefined,
      })
      if (error || !data.properties?.action_link) {
        logger.error({ requestId: req.requestId, status: error?.status, err: error?.message }, 'auth.magic_link_generate_failed')
        if (error?.status === 429) {
          return next(new AppError(429, 'RATE_LIMITED', 'Too many sign-in attempts. Please wait a moment and try again.', { retryAfterSeconds: 60 }))
        }
        if (error?.status && error.status >= 400 && error.status < 500) {
          return next(new AppError(400, 'INVALID_REQUEST', 'This email address cannot be used to sign in.'))
        }
        return next(new AppError(502, 'SERVICE_UNAVAILABLE', 'Could not create a sign-in link. Please try again shortly.'))
      }

      const link = data.properties.action_link
      try {
        await mailer.sendMail({
          from: fromEmail,
          to: email,
          subject: 'Your sign-in link',
          text: `Open this link to sign in:\n\n${link}\n\nIf you did not ask for it, ignore this email.`,
          html: `<p>Open this link to sign in:</p><p><a href="${link.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}">Sign in</a></p><p>If you did not ask for it, ignore this email.</p>`,
        })
      } catch (err) {
        const { code, responseCode } = err as { code?: string; responseCode?: number }
        logger.error({ requestId: req.requestId, code, responseCode, message: (err as Error).message }, 'auth.magic_link_send_failed')
        return next(new AppError(502, 'EMAIL_DELIVERY_FAILED', 'Could not send the sign-in email. Please try again shortly.'))
      }

      logger.info({ requestId: req.requestId }, 'auth.magic_link_sent')
      res.status(202).json({ sent: true })
    },
  }
}
