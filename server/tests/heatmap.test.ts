import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import type { SupabaseClient } from '@supabase/supabase-js'
import { pino } from 'pino'
import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createApp } from '../src/app.js'
import { loadEnv } from '../../Shared/server/config/env.js'
import { FileActivityStore } from '../../Shared/server/services/activity/activityStore.js'
import type { ExecutionClient } from '../../Shared/server/services/execution/executionClient.js'

const executionClient: ExecutionClient = { execute: vi.fn(), runtimes: vi.fn(), ping: vi.fn(async () => true) }
const STUDENT = { Authorization: 'Bearer student-token' }

/** Just enough of Supabase for one submission: every lookup finds a row, the insert returns `sub-1`. */
function fakeSupabase(inserted: Record<string, unknown>[]) {
  const table = (name: string) => {
    let row: Record<string, unknown> = { id: `${name}-1`, auth_user_id: 'u1' }
    const query = {
      select: () => query,
      or: () => query,
      eq: () => query,
      limit: () => query,
      update: () => query,
      insert: (values: Record<string, unknown>) => {
        if (name === 'submissions') inserted.push(values)
        row = { id: 'sub-1', ...values }
        return query
      },
      maybeSingle: async () => ({ data: row, error: null }),
      single: async () => ({ data: { ...row, id: name === 'submissions' ? 'sub-1' : row.id }, error: null }),
      then: (resolve: (v: unknown) => void) => resolve({ data: null, error: null }),
    }
    return query
  }
  return {
    from: table,
    auth: {
      async getUser() {
        return { data: { user: { id: 'u1', email: 'u1@example.com', app_metadata: { providers: ['email'] } } }, error: null }
      },
    },
  } as unknown as SupabaseClient
}

const activity = {
  version: 1,
  durationSeconds: 90,
  activeSeconds: 70,
  startedAt: '2026-12-01T10:00:00.000Z',
  timesAway: 1,
  lines: [{ line: 1, seconds: 70, edits: 3, visits: 2, slots: [{ slot: 0, seconds: 10 }, { slot: 8, seconds: 60 }] }],
  minutes: [
    { minute: 0, activeSeconds: 55, keystrokes: 20, edits: 3, cursorMoves: 2, pastes: 0, lines: [{ line: 1, visits: 2, edits: 3 }] },
    { minute: 1, activeSeconds: 15, keystrokes: 4, edits: 0, cursorMoves: 0, pastes: 1, lines: [] },
  ],
}
const submission = { language: 'python', fileName: 'main.py', source: 'print(1)' }

let directory: string
beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'activity-'))
})
afterEach(() => rm(directory, { recursive: true, force: true }))

function setup() {
  const inserted: Record<string, unknown>[] = []
  const app = createApp({
    env: loadEnv({ NODE_ENV: 'test', ADMIN_EMAILS: 'u1@example.com' }),
    logger: pino({ level: 'silent' }),
    executionClient,
    supabase: fakeSupabase(inserted),
    activityStore: new FileActivityStore(directory),
  })
  return { app, inserted }
}

describe('recorded activity', () => {
  it('is saved with a submission and returned to the admin portal', async () => {
    const { app, inserted } = setup()
    const res = await request(app).post('/api/v1/submissions').set(STUDENT).send({ ...submission, activity }).expect(200)
    expect(res.body.activityRecorded).toBe(true)
    expect(inserted[0]).toMatchObject({ keystrokes_count: 24, time_spent_secs: 70 })

    const stored = await request(app).get('/api/v1/admin/submissions/sub-1/activity').set({ Authorization: 'Bearer t' }).expect(200)
    expect(stored.body.activity).toEqual(activity)
  })

  it.each([
    ['none', undefined],
    ['malformed', { ...activity, activeSeconds: -1 }],
    ['unexpected fields', { ...activity, score: 100 }],
    ['an impossible time slot', { ...activity, lines: [{ ...activity.lines[0], slots: [{ slot: -1, seconds: 1 }] }] }],
  ])('still accepts a submission with %s activity, without inventing any', async (_name, value) => {
    const { app, inserted } = setup()
    const res = await request(app).post('/api/v1/submissions').set(STUDENT).send({ ...submission, activity: value }).expect(200)
    expect(res.body.activityRecorded).toBe(false)
    expect(inserted[0]).toMatchObject({ keystrokes_count: 0, time_spent_secs: 0 })
    await request(app).get('/api/v1/admin/submissions/sub-1/activity').set({ Authorization: 'Bearer t' }).expect(404)
  })

  it('accepts activity larger than the ordinary request limit', async () => {
    const lines = Array.from({ length: 5000 }, (_, i) => ({ line: i + 1, seconds: 100000, edits: 100000, visits: 100000 }))
    const res = await request(setup().app).post('/api/v1/submissions').set(STUDENT).send({ ...submission, activity: { ...activity, lines } })
    expect(res.status).toBe(200)
    expect(res.body.activityRecorded).toBe(true)
  })

  it('requires sign-in to submit', async () => {
    await request(setup().app).post('/api/v1/submissions').send(submission).expect(401)
  })

  it.each(['..%2F..%2F.env', 'a.b', 'x'.repeat(65)])('rejects the id %s', async (id) => {
    await request(setup().app).get(`/api/v1/admin/submissions/${id}/activity`).set({ Authorization: 'Bearer t' }).expect(404)
  })
})
