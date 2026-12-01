import type { SupabaseClient } from '@supabase/supabase-js'
import { pino } from 'pino'
import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'

import { createApp } from '../src/app.js'
import { loadEnv } from '../src/config/env.js'
import type { ExecutionClient } from '../src/services/execution/executionClient.js'

const executionClient: ExecutionClient = { execute: vi.fn(), runtimes: vi.fn(), ping: vi.fn(async () => true) }

function setup({ linkError = null as null | { status: number; message: string }, sendError = null as null | Error } = {}) {
  const generateLink = vi.fn(async () =>
    linkError ? { data: { properties: null, user: null }, error: linkError } : { data: { properties: { action_link: 'https://x.supabase.co/verify?token=t&type=magiclink' }, user: {} }, error: null },
  )
  const send = vi.fn(async (_mail: unknown) => {
    if (sendError) throw sendError
    return { messageId: 'm1' }
  })
  const supabase = { auth: { admin: { generateLink } } } as unknown as SupabaseClient
  const mailer = { sendMail: send } as never
  const app = createApp({
    env: loadEnv({ NODE_ENV: 'test', MAIL_FROM: 'IDE <login@example.com>' }),
    logger: pino({ level: 'silent' }),
    executionClient,
    supabase,
    mailer,
  })
  return { app, generateLink, send }
}

const post = (app: ReturnType<typeof setup>['app'], body: unknown) => request(app).post('/api/v1/auth/magic-link').send(body)

describe('POST /api/v1/auth/magic-link', () => {
  it('generates the link with Supabase and emails it over SMTP', async () => {
    const { app, generateLink, send } = setup()
    await post(app, { email: ' Una@Example.com ', redirectTo: 'http://localhost:5173' }).expect(202, { sent: true })
    expect(generateLink).toHaveBeenCalledWith({ type: 'magiclink', email: 'una@example.com', options: { redirectTo: 'http://localhost:5173' } })
    const mail = (send.mock.calls[0] as unknown[])[0] as { to: string; from: string; html: string }
    expect(mail).toMatchObject({ to: 'una@example.com', from: 'IDE <login@example.com>' })
    expect(mail.html).toContain('token=t&amp;type=magiclink')
  })

  it('rejects an invalid email before calling anything', async () => {
    const { app, generateLink } = setup()
    await post(app, { email: 'nope' }).expect(400)
    expect(generateLink).not.toHaveBeenCalled()
  })

  it('allows one link per address per minute', async () => {
    const { app, send } = setup()
    await post(app, { email: 'a@example.com' }).expect(202)
    const res = await post(app, { email: 'a@example.com' }).expect(429)
    expect(res.headers['retry-after']).toBeDefined()
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('reports link-generation and delivery failures', async () => {
    await post(setup({ linkError: { status: 500, message: 'x' } }).app, { email: 'a@example.com' }).expect(502)
    await post(setup({ linkError: { status: 422, message: 'x' } }).app, { email: 'a@example.com' }).expect(400)
    const res = await post(setup({ sendError: new Error('535 Authentication failed') }).app, { email: 'a@example.com' }).expect(502)
    expect(res.body.error.code).toBe('EMAIL_DELIVERY_FAILED')
  })

  it('is unavailable when SMTP is not configured', async () => {
    const app = createApp({ env: loadEnv({ NODE_ENV: 'test' }), logger: pino({ level: 'silent' }), executionClient, supabase: {} as SupabaseClient })
    await post(app, { email: 'a@example.com' }).expect(503)
  })
})
