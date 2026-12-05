import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import type { SupabaseClient } from '@supabase/supabase-js'
import { pino } from 'pino'
import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createApp } from '../src/app.js'
import { loadEnv } from '../../Shared/server/config/env.js'
import type { ExecutionClient } from '../../Shared/server/services/execution/executionClient.js'
import { FileActivityStore } from '../../Shared/server/services/activity/activityStore.js'
import { TestStore } from '../../Shared/server/services/tests/testStore.js'
import { roleOf } from '../../Shared/server/middleware/staff.js'

const as = (who: string) => ({ Authorization: `Bearer ${who}` })
const ADMIN = as('boss@example.com')
const ACME = as('hr@acme.example')
const RIVAL = as('hr@rival.example')
const STUDENT = as('student@example.com')

/** The token is the account's email. */
const supabase = {
  from: () => ({ select: () => ({ order: async () => ({ data: [], error: null }) }) }),
  auth: {
    async getUser(token: string) {
      return { data: { user: { id: `id-${token}`, email: token, app_metadata: { providers: ['email'] } } }, error: null }
    },
  },
} as unknown as SupabaseClient

const sandbox = vi.fn<ExecutionClient['execute']>(async ({ executionId }) => ({
  executionId, status: 'success', stdout: '1\n', stderr: '', exitCode: 0, executionTimeMs: 1,
  memoryUsageKb: null, errorType: null, message: null, outputTruncated: false, sandbox: 'test',
}))

let directory: string
beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'staff-'))
})
afterEach(() => rm(directory, { recursive: true, force: true }))

function setup(sendInvite = vi.fn(async (_email: string): Promise<string | null> => null)) {
  const app = createApp({
    env: loadEnv({
      NODE_ENV: 'test',
      ADMIN_EMAILS: ' Boss@Example.com ',
      COMPANY_EMAILS: 'hr@acme.example,hr@rival.example',
    }),
    logger: pino({ level: 'silent' }),
    executionClient: { execute: sandbox, runtimes: vi.fn(), ping: vi.fn(async () => true) },
    supabase,
    testStore: new TestStore(directory),
    activityStore: new FileActivityStore(path.join(directory, 'activity')),
    sendInvite,
  })
  return { app, sendInvite }
}

const quiz = (title: string, assignedEmails: string[] = []) => ({
  title,
  durationMinutes: 30,
  assignedEmails,
  questions: [{ id: 'm1', type: 'mcq', prompt: 'Pick', marks: 2, options: ['a', 'b'], correct: [0] }],
})

type App = ReturnType<typeof setup>['app']
async function publishedTest(app: App, who: Record<string, string>, title: string, assigned: string[] = []) {
  const id = (await request(app).post('/api/v1/company/tests').set(who).send(quiz(title, assigned)).expect(201)).body.test.id
  await request(app).post(`/api/v1/company/tests/${id}/publish`).set(who).send({ published: true }).expect(200)
  return id as string
}
async function takeTest(app: App, id: string, who: Record<string, string> = STUDENT) {
  await request(app).post(`/api/v1/tests/${id}/start`).set(who).expect(200)
  await request(app).post(`/api/v1/tests/${id}/submit`).set(who).send({ answers: { m1: { selected: [0] } } }).expect(200)
}

describe('who may open the admin portal', () => {
  it('turns away visitors who are not signed in, and students', async () => {
    const { app } = setup()
    await request(app).get('/api/v1/company/tests').expect(401)
    const refused = await request(app).get('/api/v1/company/tests').set(STUDENT).expect(403)
    expect(refused.body.error.message).toBe('This account does not have access to the admin portal.')
    await request(app).get('/api/v1/staff/me').set(STUDENT).expect(403)
  })

  it('tells each staff account its role, matching emails without regard to case', async () => {
    const { app } = setup()
    expect((await request(app).get('/api/v1/staff/me').set(as('BOSS@example.com')).expect(200)).body).toEqual({
      role: 'admin',
      email: 'boss@example.com',
    })
    expect((await request(app).get('/api/v1/staff/me').set(ACME).expect(200)).body.role).toBe('company')
  })

  it('keeps companies out of the pages about every student', async () => {
    const { app } = setup()
    for (const page of ['/api/v1/admin/candidates', '/api/v1/admin/live', '/api/v1/admin/submissions/x/activity']) {
      await request(app).get(page).set(ACME).expect(403)
    }
    await request(app).get('/api/v1/admin/candidates').set(ADMIN).expect(200)
  })

  it('lets nobody in while no emails are listed', () => {
    expect(roleOf('boss@example.com', { ADMIN_EMAILS: [], COMPANY_EMAILS: [] })).toBeNull()
    expect(roleOf('both@example.com', { ADMIN_EMAILS: ['both@example.com'], COMPANY_EMAILS: ['both@example.com'] })).toBe('admin')
  })
})

describe('each company sees only its own tests', () => {
  it('hides other companies\' tests and results, while the admin sees all', async () => {
    const { app } = setup()
    const acme = await publishedTest(app, ACME, 'Acme quiz')
    const rival = await publishedTest(app, RIVAL, 'Rival quiz')
    await takeTest(app, acme)
    await takeTest(app, rival)

    const titles = async (who: Record<string, string>) =>
      (await request(app).get('/api/v1/company/tests').set(who).expect(200)).body.tests.map((t: { title: string }) => t.title)
    expect(await titles(ACME)).toEqual(['Acme quiz'])
    expect(await titles(RIVAL)).toEqual(['Rival quiz'])
    expect((await titles(ADMIN)).sort()).toEqual(['Acme quiz', 'Rival quiz'])

    // Another company's test reads as missing, for every action.
    await request(app).get(`/api/v1/company/tests/${rival}`).set(ACME).expect(404)
    await request(app).put(`/api/v1/company/tests/${rival}`).set(ACME).send(quiz('Taken over')).expect(404)
    await request(app).post(`/api/v1/company/tests/${rival}/publish`).set(ACME).send({ published: false }).expect(404)
    await request(app).delete(`/api/v1/company/tests/${rival}`).set(ACME).expect(404)

    const results = async (who: Record<string, string>) =>
      (await request(app).get('/api/v1/company/test-results').set(who).expect(200)).body.results
    const acmeResults = await results(ACME)
    expect(acmeResults.map((r: { testTitle: string }) => r.testTitle)).toEqual(['Acme quiz'])
    expect(await results(ADMIN)).toHaveLength(2)
    const rivalResult = (await results(RIVAL))[0].id
    await request(app).get(`/api/v1/company/test-results/${rivalResult}`).set(ACME).expect(404)
    await request(app).post(`/api/v1/company/test-results/${rivalResult}/regrade`).set(ACME).expect(404)
  })

  it('keeps a company\'s results after it deletes the test', async () => {
    const { app } = setup()
    const id = await publishedTest(app, ACME, 'Acme quiz')
    await takeTest(app, id)
    await request(app).delete(`/api/v1/company/tests/${id}`).set(ACME).expect(200)
    expect((await request(app).get('/api/v1/company/test-results').set(ACME).expect(200)).body.results).toHaveLength(1)
  })
})

describe('exporting results', () => {
  it('downloads the visible results as a spreadsheet', async () => {
    const { app } = setup()
    const id = await publishedTest(app, ACME, 'Acme, "final" round')
    await publishedTest(app, RIVAL, 'Rival quiz')
    await takeTest(app, id)

    const res = await request(app).get('/api/v1/company/test-results.csv').set(ACME).expect(200)
    expect(res.headers['content-type']).toContain('text/csv')
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="test-results-\d{4}-\d{2}-\d{2}\.csv"/)
    const lines = res.text.replace(/^﻿/, '').trim().split('\r\n')
    expect(lines[0]).toBe('Student,Email,Test,Started,Submitted,Score,Out of,Percent,Status')
    expect(lines).toHaveLength(2)
    expect(lines[1]).toContain('student@example.com,"Acme, ""final"" round",')
    expect(lines[1]).toMatch(/,2,2,100,Graded$/)
    expect(res.text).not.toContain('Rival quiz')
  })

  it('stops a spreadsheet from running a student\'s name as a formula', async () => {
    const { app } = setup()
    const id = await publishedTest(app, ADMIN, 'Quiz')
    await takeTest(app, id, as('=cmd@example.com'))
    const res = await request(app).get('/api/v1/company/test-results.csv').set(ADMIN).expect(200)
    expect(res.text).toContain(",'=cmd@example.com,")
    expect(res.text).not.toMatch(/,=cmd/)
  })
})

describe('inviting assigned students', () => {
  it('emails every assigned student once the test is published, and records it', async () => {
    const { app, sendInvite } = setup()
    const draft = (await request(app).post('/api/v1/company/tests').set(ACME).send(quiz('Quiz', ['a@x.example', 'b@x.example'])).expect(201)).body.test.id
    await request(app).post(`/api/v1/company/tests/${draft}/invite`).set(ACME).expect(409)
    await request(app).post(`/api/v1/company/tests/${draft}/publish`).set(ACME).send({ published: true }).expect(200)

    const res = await request(app).post(`/api/v1/company/tests/${draft}/invite`).set(ACME).expect(200)
    expect(res.body.sent).toEqual(['a@x.example', 'b@x.example'])
    expect(res.body.failed).toEqual([])
    expect(sendInvite.mock.calls.map(([email]) => email)).toEqual(['a@x.example', 'b@x.example'])
    expect(Object.keys(res.body.test.invitations)).toEqual(['a@x.example', 'b@x.example'])
  })

  it('sends only to the chosen assigned emails, and reports the ones that failed', async () => {
    const send = vi.fn(async (email: string) => (email.startsWith('b') ? 'Too many emails sent recently. Try again later.' : null))
    const { app } = setup(send)
    const id = await publishedTest(app, ACME, 'Quiz', ['a@x.example', 'b@x.example', 'c@x.example'])
    const res = await request(app)
      .post(`/api/v1/company/tests/${id}/invite`)
      .set(ACME)
      .send({ emails: ['B@x.example', 'a@x.example', 'stranger@x.example'] })
      .expect(200)
    expect(res.body.sent).toEqual(['a@x.example'])
    expect(res.body.failed).toEqual([{ email: 'b@x.example', reason: 'Too many emails sent recently. Try again later.' }])
    expect(send).toHaveBeenCalledTimes(2)
    expect(Object.keys(res.body.test.invitations)).toEqual(['a@x.example'])
  })

  it('refuses a test open to everyone, and another company\'s test', async () => {
    const { app, sendInvite } = setup()
    const open = await publishedTest(app, ACME, 'Open quiz')
    const refused = await request(app).post(`/api/v1/company/tests/${open}/invite`).set(ACME).expect(400)
    expect(refused.body.error.message).toBe('This test is open to every student. Assign emails to send invitations.')
    const rival = await publishedTest(app, RIVAL, 'Rival quiz', ['a@x.example'])
    await request(app).post(`/api/v1/company/tests/${rival}/invite`).set(ACME).expect(404)
    expect(sendInvite).not.toHaveBeenCalled()
  })
})
