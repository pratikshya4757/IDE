import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

import type { SupabaseClient } from '@supabase/supabase-js'
import { pino } from 'pino'
import request from 'supertest'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createApp } from '../src/app.js'
import { loadEnv } from '../../Shared/server/config/env.js'
import type { ExecutionClient } from '../../Shared/server/services/execution/executionClient.js'
import { LiveHub, OFFLINE_AFTER_MS, type LiveEvent } from '../../Shared/server/services/live/liveHub.js'

const logger = pino({ level: 'silent' })
const ALICE = 'alice'
const as = (user: string) => ({ Authorization: `Bearer token-for-${user}` })

const supabase = {
  auth: {
    async getUser(token: string) {
      const match = /^token-for-(.+)$/.exec(token)
      if (!match) return { data: { user: null }, error: { name: 'AuthApiError', status: 401 } }
      return {
        data: { user: { id: match[1], email: `${match[1]}@example.com`, app_metadata: { providers: ['email'] } } },
        error: null,
      }
    },
  },
} as unknown as SupabaseClient

function makeApp() {
  const executionClient: ExecutionClient = {
    execute: vi.fn(async (input) => ({
      executionId: input.executionId,
      status: 'success' as const,
      stdout: 'ok\n',
      stderr: '',
      exitCode: 0,
      executionTimeMs: 12,
      memoryUsageKb: null,
      errorType: null,
      message: null,
      outputTruncated: false,
      sandbox: 'docker',
    })),
    runtimes: vi.fn(),
    ping: vi.fn(async () => true),
  }
  return createApp({ env: loadEnv({ NODE_ENV: 'test', ADMIN_EMAILS: 'admin@example.com' }), logger, executionClient, supabase })
}

const report = { fileName: 'main.py', language: 'python', code: 'print(1)' }

let server: Server | undefined
afterEach(() => {
  server?.closeAllConnections()
  server?.close()
  server = undefined
})

/** Opens the admin SSE stream and returns a function that waits for a matching event. */
async function openStream(app: ReturnType<typeof makeApp>) {
  server = createServer(app).listen(0)
  const port = (server.address() as AddressInfo).port
  const response = await fetch(`http://127.0.0.1:${port}/api/v1/admin/live`, { headers: as('admin') })
  expect(response.status).toBe(200)
  expect(response.headers.get('content-type')).toContain('text/event-stream')

  const reader = response.body!.getReader()
  const decoder = new TextDecoder()
  const events: LiveEvent[] = []
  let buffer = ''
  const next = async (predicate: (e: LiveEvent) => boolean): Promise<LiveEvent> => {
    for (;;) {
      const found = events.findIndex(predicate)
      if (found >= 0) return events.splice(found, 1)[0]!
      const { value, done } = await reader.read()
      if (done) throw new Error('stream ended')
      buffer += decoder.decode(value, { stream: true })
      const blocks = buffer.split('\n\n')
      buffer = blocks.pop()!
      for (const block of blocks) if (block.startsWith('data: ')) events.push(JSON.parse(block.slice(6)))
    }
  }
  return { next, base: `http://127.0.0.1:${port}/api/v1` }
}

describe('student activity', () => {
  it('requires sign-in', async () => {
    await request(makeApp()).post('/api/v1/activity').send(report).expect(401)
  })

  it.each([
    { ...report, language: 'ruby' },
    { ...report, userId: 'someone-else' },
    { ...report, code: 'x'.repeat(70_000) },
    {},
  ])('rejects an invalid report', async (body) => {
    await request(makeApp()).post('/api/v1/activity').set(as(ALICE)).send(body).expect(400)
  })

  it('asks for the code again when it only has a heartbeat', async () => {
    const res = await request(makeApp())
      .post('/api/v1/activity')
      .set(as(ALICE))
      .send({ fileName: 'main.py', language: 'python' })
      .expect(200)
    expect(res.body.needsCode).toBe(true)
  })

  it('reaches a connected admin in real time: code changes and runs', async () => {
    const app = makeApp()
    const { next, base } = await openStream(app)
    expect(await next((e) => e.type === 'snapshot')).toMatchObject({ students: [] })

    const post = (path: string, body: unknown) =>
      fetch(base + path, { method: 'POST', headers: { ...as(ALICE), 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

    await post('/activity', report)
    expect(await next((e) => e.type === 'student')).toMatchObject({
      student: { userId: ALICE, email: 'alice@example.com', code: 'print(1)', fileName: 'main.py', online: true },
    })

    await post('/activity', { ...report, code: 'print(2)' })
    expect(await next((e) => e.type === 'student')).toMatchObject({ student: { code: 'print(2)' } })

    await post('/execution/run', { language: 'python', code: 'print(2)' })
    expect(await next((e) => e.type === 'student' && e.student.lastRun !== null)).toMatchObject({
      student: { lastRun: { status: 'success', executionTimeMs: 12 } },
    })
  })
})

describe('LiveHub', () => {
  const who = { userId: 'u1', name: 'Una', email: 'u1@example.com' }

  it('marks silent students offline and later forgets them', () => {
    let now = 0
    const hub = new LiveHub(() => now)
    const seen: LiveEvent[] = []
    hub.report(who, report)
    hub.subscribe((e) => seen.push(e))

    now = OFFLINE_AFTER_MS + 1
    hub.sweep()
    expect(seen).toHaveLength(1)
    expect(seen[0]).toMatchObject({ type: 'student', student: { online: false } })

    now += 2 * 60 * 60_000
    expect(hub.snapshot()).toEqual([])
  })

  it('announces submissions so admin lists can refresh', () => {
    const hub = new LiveHub()
    const seen: LiveEvent[] = []
    hub.subscribe((e) => seen.push(e))
    hub.recordSubmission(who, { submissionId: 's1', fileName: 'main.py' })
    expect(seen.map((e) => e.type)).toEqual(['student', 'submission'])
  })
})
