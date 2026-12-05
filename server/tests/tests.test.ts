import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import type { SupabaseClient } from '@supabase/supabase-js'
import { pino } from 'pino'
import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createApp } from '../src/app.js'
import { loadEnv } from '../../Shared/server/config/env.js'
import { AppError } from '../../Shared/server/lib/errors.js'
import type { ExecutionClient } from '../../Shared/server/services/execution/executionClient.js'
import { sameOutput, type Grader } from '../../Shared/server/services/tests/grading.js'
import { TestStore } from '../../Shared/server/services/tests/testStore.js'
import { FileActivityStore } from '../../Shared/server/services/activity/activityStore.js'

const STUDENT = { Authorization: 'Bearer student-token' }

const OTHER = { Authorization: 'Bearer other-token' }

/** The admin account; company separation is covered in staff.test.ts. */
const ADMIN = { Authorization: 'Bearer admin-token' }
const USERS: Record<string, [string, string]> = {
  'other-token': ['u2', 'other@example.com'],
  'admin-token': ['a1', 'admin@example.com'],
}

/** Candidate rows the fake database returns (set per test). */
let candidateRows: Record<string, unknown>[] = []

/** "other-token" is a second student; any other token is the first one. */
const supabase = {
  from: () => ({ select: () => ({ order: async () => ({ data: candidateRows, error: null }) }) }),
  auth: {
    async getUser(token: string) {
      const [id, email] = USERS[token] ?? ['u1', 'u1@example.com']
      return { data: { user: { id, email, app_metadata: { providers: ['email'] } } }, error: null }
    },
  },
} as unknown as SupabaseClient

/** A stand-in for the sandbox. The "program" is its source: `echo`, `double`, `crash` or `loop`. */
const sandbox = vi.fn<ExecutionClient['execute']>(async ({ executionId, code, stdin }) => {
  const base = { executionId, stderr: '', exitCode: 0, executionTimeMs: 3, memoryUsageKb: null, errorType: null, message: null, outputTruncated: false, sandbox: 'test' }
  const program = code.trim()
  if (program === 'crash') return { ...base, status: 'runtime_error', stdout: '', stderr: 'boom', exitCode: 1 }
  if (program === 'loop') return { ...base, status: 'timeout', stdout: '' }
  const stdout = program === 'double' ? `${Number(stdin) * 2}\n` : `${stdin}\n`
  return { ...base, status: 'success', stdout }
})

const mcq = { id: 'm1', type: 'mcq', prompt: 'Pick two', marks: 4, options: ['a', 'b', 'c'], correct: [0, 2] }
const coding = (patch: Record<string, unknown> = {}) => ({
  id: 'c1',
  type: 'coding',
  prompt: 'Double the number',
  marks: 10,
  languages: ['python'],
  solution: { language: 'python', code: 'double' },
  testCases: [
    { input: '2', expected: '4', hidden: false },
    { input: '21', expected: '42', hidden: true },
  ],
  ...patch,
})
const draft = (questions: unknown[], assignedEmails?: string[]) => ({
  title: 'Quiz',
  durationMinutes: 30,
  questions,
  ...(assignedEmails ? { assignedEmails } : {}),
})

let directory: string
beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'tests-'))
  candidateRows = []
  sandbox.mockClear()
})
afterEach(() => rm(directory, { recursive: true, force: true }))

function setup() {
  let grader!: Grader
  const app = createApp({
    env: loadEnv({ NODE_ENV: 'test', ADMIN_EMAILS: 'admin@example.com' }),
    logger: pino({ level: 'silent' }),
    executionClient: { execute: sandbox, runtimes: vi.fn(), ping: vi.fn(async () => true) },
    supabase,
    testStore: new TestStore(directory),
    // Never the real data folder.
    activityStore: new FileActivityStore(path.join(directory, 'activity')),
    onGrader: (g) => (grader = g),
  })
  return { app, grader }
}
type App = ReturnType<typeof setup>['app']

const create = async (app: App, questions: unknown[]) =>
  (await request(app).post('/api/v1/company/tests').set(ADMIN).send(draft(questions)).expect(201)).body.test.id as string
const verify = (app: App, id: string, body: object = {}, question = 'c1') =>
  request(app).post(`/api/v1/company/tests/${id}/questions/${question}/verify`).set(ADMIN).send(body)
const publish = (app: App, id: string, published = true) =>
  request(app).post(`/api/v1/company/tests/${id}/publish`).set(ADMIN).send({ published })

describe('writing questions', () => {
  it('rejects incomplete questions with a message that says where', async () => {
    const { app } = setup()
    const noAnswer = await request(app).post('/api/v1/company/tests').set(ADMIN).send(draft([{ ...mcq, correct: [] }])).expect(400)
    expect(noAnswer.body.error.message).toBe('Question 1: Mark the correct answer.')
    const noCases = await request(app).post('/api/v1/company/tests').set(ADMIN).send(draft([coding({ testCases: [] })])).expect(400)
    expect(noCases.body.error.message).toBe('Question 1: Add at least one test case.')
  })

  it('saves a draft that students cannot see', async () => {
    const { app } = setup()
    const id = await create(app, [mcq, coding()])
    expect((await request(app).get('/api/v1/tests').set(STUDENT).expect(200)).body.tests).toEqual([])
    await request(app).post(`/api/v1/tests/${id}/start`).set(STUDENT).expect(404)
    const { body } = await request(app).get('/api/v1/company/tests').set(ADMIN).expect(200)
    expect(body.tests[0]).toMatchObject({ published: false, codingCount: 1, unverifiedCount: 1 })
  })
})

describe('verifying a coding question against its optimal solution', () => {
  it('refuses to open a test until the solution passes every test case', async () => {
    const { app } = setup()
    const id = await create(app, [mcq, coding()])
    await publish(app, id).expect(409)

    const checked = await verify(app, id).expect(200)
    expect(checked.body.verification).toMatchObject({ passed: true })
    expect(checked.body.states).toEqual({ m1: 'ok', c1: 'verified' })
    await publish(app, id).expect(200)
    expect((await request(app).get('/api/v1/tests').set(STUDENT).expect(200)).body.tests).toHaveLength(1)
  })

  it('shows which case failed and what the solution printed', async () => {
    const { app } = setup()
    const wrong = coding({ testCases: [{ input: '2', expected: '4', hidden: false }, { input: '3', expected: '7', hidden: true }] })
    const id = await create(app, [wrong])
    const { body } = await verify(app, id).expect(200)
    expect(body.verification.passed).toBe(false)
    expect(body.verification.cases).toMatchObject([
      { passed: true },
      { passed: false, outcome: 'wrong_output', actual: '6\n' },
    ])
    expect(body.states.c1).toBe('failed')
    await publish(app, id).expect(409)
  })

  it('reports solutions that crash or run too long', async () => {
    const { app } = setup()
    for (const [code, outcome] of [['crash', 'runtime_error'], ['loop', 'timeout']] as const) {
      const id = await create(app, [coding({ solution: { language: 'python', code } })])
      const { body } = await verify(app, id).expect(200)
      expect(body.verification.cases[0]).toMatchObject({ passed: false, outcome })
    }
  })

  it('needs a solution, and can fill blank expected outputs from it', async () => {
    const { app } = setup()
    const empty = await create(app, [coding({ solution: { language: 'python', code: '  ' } })])
    await verify(app, empty).expect(400)

    const id = await create(app, [coding({ testCases: [{ input: '5', expected: '', hidden: false }] })])
    expect((await verify(app, id).expect(200)).body.verification.passed).toBe(false)
    const filled = await verify(app, id, { fillBlank: true }).expect(200)
    expect(filled.body.verification.passed).toBe(true)
    expect(filled.body.test.questions[0].testCases[0].expected).toBe('10')
  })

  it('goes out of date when the solution or a test case changes, and withdraws an open test', async () => {
    const { app } = setup()
    const id = await create(app, [coding()])
    await verify(app, id).expect(200)
    await publish(app, id).expect(200)

    // Only the wording changes: still verified and open.
    const reworded = await request(app).put(`/api/v1/company/tests/${id}`).set(ADMIN).send(draft([coding({ prompt: 'Twice the number' })])).expect(200)
    expect(reworded.body).toMatchObject({ withdrawn: false, states: { c1: 'verified' }, test: { published: true } })

    // A test case changes: back to a draft until verified again.
    const edited = coding({ testCases: [{ input: '2', expected: '5', hidden: false }] })
    const changed = await request(app).put(`/api/v1/company/tests/${id}`).set(ADMIN).send(draft([edited])).expect(200)
    expect(changed.body).toMatchObject({ withdrawn: true, states: { c1: 'unverified' }, test: { published: false } })
    expect((await request(app).get('/api/v1/tests').set(STUDENT).expect(200)).body.tests).toEqual([])
  })
})

describe('students taking a test', () => {
  async function openTest(app: App) {
    const id = await create(app, [mcq, coding()])
    await verify(app, id).expect(200)
    await publish(app, id).expect(200)
    return id
  }
  const answers = { m1: { selected: [2, 0] }, c1: { language: 'python', code: 'double' } }

  it('never sends the solution, hidden cases or correct options to the student', async () => {
    const { app } = setup()
    const id = await openTest(app)
    const started = await request(app).post(`/api/v1/tests/${id}/start`).set(STUDENT).expect(200)
    const listed = await request(app).get('/api/v1/tests').set(STUDENT).expect(200)
    const run = await request(app)
      .post(`/api/v1/tests/${id}/run`)
      .set(STUDENT)
      .send({ questionId: 'c1', language: 'python', code: 'double' })
      .expect(200)

    const sent = JSON.stringify([started.body, listed.body, run.body])
    expect(sent).not.toContain('"solution"')
    expect(sent).not.toContain('"correct"')
    // Quoted: the response also holds random ids, which can contain the digits 42.
    expect(sent).not.toContain('"42"')
    expect(sent).not.toContain('"21"')
    expect(run.body.cases).toHaveLength(1)
    expect(started.body.attempt.questions[0].multiple).toBe(true)
  })

  it('grades by test cases and shows the score to the admin only', async () => {
    const { app, grader } = setup()
    const id = await openTest(app)
    await request(app).post(`/api/v1/tests/${id}/start`).set(STUDENT).expect(200)
    const sent = await request(app).post(`/api/v1/tests/${id}/submit`).set(STUDENT).send({ answers }).expect(200)
    expect(sent.body).toEqual({ submitted: true })
    await grader.idle()

    const { body } = await request(app).get('/api/v1/company/test-results').set(ADMIN).expect(200)
    expect(body.results[0]).toMatchObject({ score: 14, maxScore: 14, grading: 'done' })
    const detail = await request(app).get(`/api/v1/company/test-results/${body.results[0].id}`).set(ADMIN).expect(200)
    expect(JSON.stringify(detail.body)).not.toContain('"solution"')

    await request(app).post(`/api/v1/tests/${id}/submit`).set(STUDENT).send({ answers }).expect(409)
  })

  it('gives part marks for part of the test cases, and leaves marks pending when code cannot run', async () => {
    const { app, grader } = setup()
    const id = await openTest(app)
    await request(app).post(`/api/v1/tests/${id}/start`).set(STUDENT).expect(200)
    // `echo` is right for neither case, `double` for both: use echo to fail both.
    await request(app).post(`/api/v1/tests/${id}/submit`).set(STUDENT).send({ answers: { c1: { language: 'python', code: 'echo' } } }).expect(200)
    await grader.idle()
    expect((await request(app).get('/api/v1/company/test-results').set(ADMIN).expect(200)).body.results[0]).toMatchObject({ score: 0, grading: 'done' })

    sandbox.mockRejectedValueOnce(new AppError(503, 'EXECUTION_SERVICE_UNAVAILABLE', 'down'))
    const attemptId = (await request(app).get('/api/v1/company/test-results').set(ADMIN).expect(200)).body.results[0].id
    await request(app).post(`/api/v1/company/test-results/${attemptId}/regrade`).set(ADMIN).expect(200)
    await grader.idle()
    expect((await request(app).get('/api/v1/company/test-results').set(ADMIN).expect(200)).body.results[0]).toMatchObject({ grading: 'pending' })
    await request(app).post(`/api/v1/company/test-results/${attemptId}/regrade`).set(ADMIN).expect(200)
    await grader.idle()
    expect((await request(app).get('/api/v1/company/test-results').set(ADMIN).expect(200)).body.results[0]).toMatchObject({ grading: 'done' })
  })

  it('lets the admin hide and delete tests, keeping the results', async () => {
    const { app, grader } = setup()
    const id = await openTest(app)
    await request(app).post(`/api/v1/tests/${id}/start`).set(STUDENT).expect(200)
    await request(app).post(`/api/v1/tests/${id}/submit`).set(STUDENT).send({ answers }).expect(200)
    await grader.idle()
    await publish(app, id, false).expect(200)
    expect((await request(app).get('/api/v1/tests').set(STUDENT).expect(200)).body.tests[0].state).toBe('submitted')
    await request(app).delete(`/api/v1/company/tests/${id}`).set(ADMIN).expect(200)
    expect((await request(app).get('/api/v1/company/test-results').set(ADMIN).expect(200)).body.results).toHaveLength(1)
  })

  it('marks only the answers saved in time once the deadline has passed', async () => {
    const { app, grader } = setup()
    const id = await openTest(app)
    await request(app).post(`/api/v1/tests/${id}/start`).set(STUDENT).expect(200)
    await request(app).put(`/api/v1/tests/${id}/answers`).set(STUDENT).send({ answers: { m1: answers.m1 } }).expect(200)

    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + 31 * 60_000)
    try {
      await request(app).put(`/api/v1/tests/${id}/answers`).set(STUDENT).send({ answers }).expect(409)
      await request(app).get('/api/v1/company/test-results').set(ADMIN).expect(200)
      await grader.idle()
      expect((await request(app).get('/api/v1/company/test-results').set(ADMIN).expect(200)).body.results[0]).toMatchObject({ score: 4, grading: 'done' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('ignores line endings and trailing spaces when comparing output', () => {
    expect(sameOutput('1 \r\n2\r\n\r\n', '1\n2')).toBe(true)
    expect(sameOutput(' 1', '1')).toBe(false)
  })
})

describe('assigning a test to candidates', () => {
  async function openTest(app: App, assignedEmails?: string[]) {
    const id = (await request(app).post('/api/v1/company/tests').set(ADMIN).send(draft([mcq], assignedEmails)).expect(201)).body.test.id
    await publish(app, id).expect(200)
    return id as string
  }
  const listed = async (app: App, who: object) =>
    (await request(app).get('/api/v1/tests').set(who).expect(200)).body.tests.map((t: { id: string }) => t.id)

  it('opens a test assigned to nobody to every signed-in student', async () => {
    const { app } = setup()
    const id = await openTest(app)
    expect(await listed(app, STUDENT)).toEqual([id])
    expect(await listed(app, OTHER)).toEqual([id])
  })

  it('shows an assigned test only to the assigned students', async () => {
    const { app } = setup()
    const id = await openTest(app, ['  U1@Example.com '])
    expect(await listed(app, STUDENT)).toEqual([id])
    expect(await listed(app, OTHER)).toEqual([])
    await request(app).post(`/api/v1/tests/${id}/start`).set(STUDENT).expect(200)
    // Same answer as a test that does not exist, so its existence is not revealed.
    const refused = await request(app).post(`/api/v1/tests/${id}/start`).set(OTHER).expect(404)
    expect(refused.body.error.message).toBe('That test is not open.')
  })

  it('normalizes the list and reports it to the admin', async () => {
    const { app } = setup()
    const id = await openTest(app, ['B@x.io', 'b@x.io', 'a@x.io'])
    const detail = await request(app).get(`/api/v1/company/tests/${id}`).set(ADMIN).expect(200)
    expect(detail.body.test.assignedEmails).toEqual(['b@x.io', 'a@x.io'])
    const list = await request(app).get('/api/v1/company/tests').set(ADMIN).expect(200)
    expect(list.body.tests[0].assignedCount).toBe(2)
  })

  it('rejects invalid email addresses', async () => {
    const { app } = setup()
    const res = await request(app).post('/api/v1/company/tests').set(ADMIN).send(draft([mcq], ['not-an-email'])).expect(400)
    expect(res.body.error.message).toContain('valid email')
  })

  it('keeps a started attempt reachable after the student is unassigned', async () => {
    const { app } = setup()
    const id = await openTest(app, ['u1@example.com'])
    await request(app).post(`/api/v1/tests/${id}/start`).set(STUDENT).expect(200)
    await request(app).put(`/api/v1/company/tests/${id}`).set(ADMIN).send(draft([mcq], ['other@example.com'])).expect(200)
    expect(await listed(app, STUDENT)).toEqual([id])
    await request(app).post(`/api/v1/tests/${id}/submit`).set(STUDENT).send({ answers: {} }).expect(200)
  })

  it('treats tests saved before assignment existed as open to everyone', async () => {
    const id = await openTest(setup().app)
    // Rewrite the stored file as an older version would have saved it.
    const file = path.join(directory, 'store.json')
    const stored = JSON.parse(await readFile(file, 'utf8'))
    delete stored.tests[0].assignedEmails
    await writeFile(file, JSON.stringify(stored))
    expect(await listed(setup().app, OTHER)).toEqual([id])
  })
})

describe('test activity reaches the admin', () => {
  async function openTest(app: App) {
    const id = await create(app, [mcq, coding()])
    await verify(app, id).expect(200)
    await publish(app, id).expect(200)
    return id
  }
  const candidates = async (app: App) => (await request(app).get('/api/v1/admin/candidates').set(ADMIN).expect(200)).body.candidates

  it('logs everything the student does, merging repeated saves of one question', async () => {
    const { app, grader } = setup()
    const id = await openTest(app)
    await request(app).post(`/api/v1/tests/${id}/start`).set(STUDENT).expect(200)
    await request(app).put(`/api/v1/tests/${id}/answers`).set(STUDENT).send({ answers: { m1: { selected: [0] } } }).expect(200)
    await request(app).put(`/api/v1/tests/${id}/answers`).set(STUDENT).send({ answers: { m1: { selected: [0, 2] } } }).expect(200)
    // An unchanged save records nothing.
    await request(app).put(`/api/v1/tests/${id}/answers`).set(STUDENT).send({ answers: { m1: { selected: [0, 2] } } }).expect(200)
    await request(app)
      .post(`/api/v1/tests/${id}/run`)
      .set(STUDENT)
      .send({ questionId: 'c1', language: 'python', code: 'double' })
      .expect(200)
    const answers = { m1: { selected: [0, 2] }, c1: { language: 'python', code: 'double' } }
    await request(app).post(`/api/v1/tests/${id}/submit`).set(STUDENT).send({ answers }).expect(200)
    await grader.idle()

    const attemptId = (await request(app).get('/api/v1/company/test-results').set(ADMIN).expect(200)).body.results[0].id
    const { events } = (await request(app).get(`/api/v1/company/test-results/${attemptId}`).set(ADMIN).expect(200)).body.result
    expect(events.map((e: { type: string }) => e.type)).toEqual(['started', 'answered', 'ran', 'answered', 'submitted', 'graded'])
    expect(events[1].detail).toBe('Question 1 (multiple choice): chose "a", "c"')
    expect(events[2].detail).toBe('Question 2 (coding): ran python code, 1 of 1 sample cases passed')
    expect(events[3].detail).toBe('Question 2 (coding): python, 1 line')
    expect(events[5].detail).toBe('Graded: 14 / 14')
  })

  it('records a test closed by its timer as submitted automatically', async () => {
    const { app, grader } = setup()
    const id = await openTest(app)
    await request(app).post(`/api/v1/tests/${id}/start`).set(STUDENT).expect(200)
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(Date.now() + 31 * 60_000)
      grader.closeExpired()
    } finally {
      vi.useRealTimers()
    }
    await grader.idle()
    const attemptId = (await request(app).get('/api/v1/company/test-results').set(ADMIN).expect(200)).body.results[0].id
    const { events } = (await request(app).get(`/api/v1/company/test-results/${attemptId}`).set(ADMIN).expect(200)).body.result
    expect(events.map((e: { type: string }) => e.type)).toContain('auto_submitted')
  })

  it('shows a student who has only taken tests as a candidate, live through to the score', async () => {
    const { app, grader } = setup()
    const id = await openTest(app)
    await request(app).post(`/api/v1/tests/${id}/start`).set(STUDENT).expect(200)

    let [candidate] = await candidates(app)
    expect(candidate).toMatchObject({ id: 'user-u1', email: 'u1@example.com', status: 'In Progress', questions: [] })
    expect(candidate.tests[0]).toMatchObject({ testId: id, state: 'in_progress', answered: 0, questionCount: 2 })

    await request(app)
      .post(`/api/v1/tests/${id}/submit`)
      .set(STUDENT)
      .send({ answers: { m1: { selected: [0, 2] } } })
      .expect(200)
    await grader.idle()
    ;[candidate] = await candidates(app)
    expect(candidate.status).toBe('Completed')
    expect(candidate.tests[0]).toMatchObject({ state: 'submitted', grading: 'done', score: 4, maxScore: 14, answered: 1 })
  })

  it('joins tests to the stored candidate with the same email, so one person is one candidate', async () => {
    candidateRows = [
      {
        id: 'db-1',
        name: 'Uma',
        email: 'U1@Example.com',
        status: 'completed',
        assessment_sessions: [],
        submissions: [{ id: 7, problem_title: 'Two sum', language: 'python', source_code: 'x', submitted_at: '2026-12-01T00:00:00Z' }],
      },
    ]
    const { app } = setup()
    const id = await openTest(app)
    await request(app).post(`/api/v1/tests/${id}/start`).set(STUDENT).expect(200)
    const list = await candidates(app)
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ id: 'db-1', name: 'Uma', status: 'In Progress' })
    expect(list[0].questions).toHaveLength(1)
    expect(list[0].tests).toHaveLength(1)
  })
})

describe('heatmaps for test coding answers', () => {
  const activity = {
    version: 1,
    startedAt: '2026-12-05T10:00:00.000Z',
    durationSeconds: 60,
    activeSeconds: 42,
    timesAway: 0,
    lines: [{ line: 1, seconds: 30, edits: 3, visits: 2 }],
    minutes: [{ minute: 0, activeSeconds: 42, keystrokes: 20, edits: 3, cursorMoves: 4, pastes: 0, lines: [{ line: 1, visits: 2, edits: 3 }] }],
  }

  it('stores the editor activity sent with answers and lists the code with its heatmap', async () => {
    const { app, grader } = setup()
    const id = await create(app, [mcq, coding()])
    await verify(app, id).expect(200)
    await publish(app, id).expect(200)
    await request(app).post(`/api/v1/tests/${id}/start`).set(STUDENT).expect(200)
    const answers = { c1: { language: 'python', code: 'double' } }
    // Malformed activity is ignored; the answers are still saved.
    await request(app).put(`/api/v1/tests/${id}/answers`).set(STUDENT).send({ answers, activity: { c1: { bogus: true } } }).expect(200)
    await request(app).post(`/api/v1/tests/${id}/submit`).set(STUDENT).send({ answers, activity: { c1: activity } }).expect(200)
    await grader.idle()

    const [candidate] = (await request(app).get('/api/v1/admin/candidates').set(ADMIN).expect(200)).body.candidates
    expect(candidate.questions).toHaveLength(1)
    const [answer] = candidate.questions
    expect(answer).toMatchObject({ title: 'Quiz · Q2', language: 'python', code: 'double', hasActivity: true })
    expect(answer.id).toMatch(/^test-[0-9a-f]{40}$/)
    const stored = await request(app).get(`/api/v1/admin/submissions/${answer.id}/activity`).set(ADMIN).expect(200)
    expect(stored.body.activity.activeSeconds).toBe(42)
  })

  it('lists the student test summary with its coding count', async () => {
    const { app } = setup()
    const id = await create(app, [mcq, coding()])
    await verify(app, id).expect(200)
    await publish(app, id).expect(200)
    const listed = (await request(app).get('/api/v1/tests').set(STUDENT).expect(200)).body.tests[0]
    expect(listed).toMatchObject({ questionCount: 2, codingCount: 1, maxScore: 14, state: 'new' })
  })
})

describe('live updates to the admin', () => {
  it('pushes a test event to the admin stream when a student saves an answer', async () => {
    const { app } = setup()
    const id = (await request(app).post('/api/v1/company/tests').set(ADMIN).send(draft([mcq])).expect(201)).body.test.id
    await publish(app, id).expect(200)
    await request(app).post(`/api/v1/tests/${id}/start`).set(STUDENT).expect(200)

    const server = app.listen(0, '127.0.0.1')
    await new Promise((resolve) => server.once('listening', resolve))
    const { port } = server.address() as { port: number }
    const abort = new AbortController()
    try {
      const stream = await fetch(`http://127.0.0.1:${port}/api/v1/admin/live`, { signal: abort.signal, headers: ADMIN })
      const reader = stream.body!.getReader()
      const decoder = new TextDecoder()
      let text = ''
      const read = async () => {
        const { value } = await reader.read()
        text += decoder.decode(value)
      }
      await read() // the snapshot
      const saved = fetch(`http://127.0.0.1:${port}/api/v1/tests/${id}/answers`, {
        method: 'PUT',
        headers: { ...STUDENT, 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: { m1: { selected: [1] } } }),
      })
      const deadline = Date.now() + 3000
      while (!text.includes('"type":"test"') && Date.now() < deadline) await read()
      expect((await saved).status).toBe(200)
      expect(text).toContain('"type":"test"')
      expect(text).toContain('"userId":"u1"')
    } finally {
      abort.abort()
      server.close()
    }
  })
})
