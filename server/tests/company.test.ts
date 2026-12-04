import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import type { SupabaseClient } from '@supabase/supabase-js'
import { pino } from 'pino'
import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createApp } from '../src/app.js'
import { loadEnv } from '../src/config/env.js'
import { AppError } from '../src/lib/errors.js'
import { CompanyStore } from '../src/services/company/companyStore.js'
import { sameOutput, type Grader } from '../src/services/company/grading.js'
import { hashPassword } from '../src/services/company/password.js'
import type { ExecutionClient } from '../src/services/execution/executionClient.js'

const USERNAME = 'boss@example.com'
const PASSWORD = 'test-password'
const STUDENT = { Authorization: 'Bearer student-token' }

const supabase = {
  auth: {
    async getUser() {
      return { data: { user: { id: 'u1', email: 'u1@example.com', app_metadata: { providers: ['email'] } } }, error: null }
    },
  },
} as unknown as SupabaseClient

/** "Runs" a program by echoing its input, so a test case passes when expected equals input. */
const echo = vi.fn<ExecutionClient['execute']>(async ({ executionId, stdin }) => ({
  executionId,
  status: 'success',
  stdout: `${stdin}\n`,
  stderr: '',
  exitCode: 0,
  executionTimeMs: 1,
  memoryUsageKb: null,
  errorType: null,
  message: null,
  outputTruncated: false,
  sandbox: 'test',
}))

const quiz = {
  title: 'Quiz',
  durationMinutes: 30,
  questions: [
    { id: 'm1', type: 'mcq', prompt: 'Pick two', marks: 4, options: ['a', 'b', 'c'], correct: [0, 2] },
    {
      id: 'c1',
      type: 'coding',
      prompt: 'Echo the input',
      marks: 10,
      languages: ['python'],
      testCases: [
        { input: 'visible', expected: 'visible', hidden: false },
        { input: 'secret-input', expected: 'secret-expected', hidden: true },
      ],
    },
  ],
}
const answers = { m1: { selected: [2, 0] }, c1: { language: 'python', code: 'print(input())' } }

let directory: string
beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'company-'))
  echo.mockClear()
})
afterEach(() => rm(directory, { recursive: true, force: true }))

function setup() {
  let grader!: Grader
  const app = createApp({
    env: loadEnv({ NODE_ENV: 'test', COMPANY_USERNAME: USERNAME, COMPANY_PASSWORD_HASH: hashPassword(PASSWORD) }),
    logger: pino({ level: 'silent' }),
    executionClient: { execute: echo, runtimes: vi.fn(), ping: vi.fn(async () => true) },
    supabase,
    companyStore: new CompanyStore(directory),
    onGrader: (g) => (grader = g),
  })
  return { app, grader }
}

async function signIn(app: ReturnType<typeof setup>['app']) {
  const agent = request.agent(app)
  await agent.post('/api/v1/company/login').send({ username: USERNAME, password: PASSWORD }).expect(200)
  return agent
}

async function publishedQuiz(app: ReturnType<typeof setup>['app']) {
  const company = await signIn(app)
  const { body } = await company.post('/api/v1/company/tests').send(quiz).expect(201)
  const id = body.test.id as string
  await company.post(`/api/v1/company/tests/${id}/publish`).send({ published: true }).expect(200)
  return { company, id }
}

describe('company sign-in', () => {
  it('keeps every company route closed without it, including to students', async () => {
    const { app } = setup()
    await request(app).get('/api/v1/company/tests').expect(401)
    await request(app).get('/api/v1/company/results').set(STUDENT).expect(401)
    await request(app).post('/api/v1/company/tests').send(quiz).expect(401)
    await request(app).get('/api/v1/company/tests').set('Cookie', 'company_session=made-up').expect(401)
  })

  it('opens only for the right username and password, and closes on sign-out', async () => {
    const { app } = setup()
    for (const attempt of [
      { username: USERNAME, password: 'wrong' },
      { username: 'wrong', password: PASSWORD },
      {},
    ]) {
      await request(app).post('/api/v1/company/login').send(attempt).expect(401)
    }
    const res = await request(app).post('/api/v1/company/login').send({ username: USERNAME, password: PASSWORD }).expect(200)
    expect(res.headers['set-cookie']?.[0]).toMatch(/HttpOnly; SameSite=Strict/)

    const agent = await signIn(app)
    await agent.get('/api/v1/company/tests').expect(200)
    await agent.post('/api/v1/company/logout').expect(200)
    await agent.get('/api/v1/company/tests').expect(401)
  })

  it('stops password guessing', async () => {
    const { app } = setup()
    for (let i = 0; i < 5; i++) {
      await request(app).post('/api/v1/company/login').send({ username: USERNAME, password: 'no' }).expect(401)
    }
    await request(app).post('/api/v1/company/login').send({ username: USERNAME, password: PASSWORD }).expect(429)
  })
})

describe('taking a test', () => {
  it('rejects a question with no correct option', async () => {
    const company = await signIn(setup().app)
    const broken = { ...quiz, questions: [{ ...quiz.questions[0], correct: [] }] }
    const res = await company.post('/api/v1/company/tests').send(broken).expect(400)
    expect(res.body.error.message).toBe('Question 1: Mark the correct answer.')
  })

  it('never sends the correct options or hidden test cases to the student', async () => {
    const { app } = setup()
    const { id } = await publishedQuiz(app)
    const started = await request(app).post(`/api/v1/tests/${id}/start`).set(STUDENT).expect(200)
    const listed = await request(app).get('/api/v1/tests').set(STUDENT).expect(200)
    const run = await request(app)
      .post(`/api/v1/tests/${id}/run`)
      .set(STUDENT)
      .send({ questionId: 'c1', language: 'python', code: 'x' })
      .expect(200)

    const sent = JSON.stringify([started.body, listed.body, run.body])
    expect(sent).not.toContain('secret')
    expect(sent).not.toContain('"correct"')
    expect(started.body.attempt.questions[0].multiple).toBe(true)
    expect(run.body.cases).toHaveLength(1)
    expect(echo).toHaveBeenCalledTimes(1)
  })

  it('grades on the server and shows the score to the company only', async () => {
    const { app, grader } = setup()
    const { company, id } = await publishedQuiz(app)
    await request(app).post(`/api/v1/tests/${id}/start`).set(STUDENT).expect(200)
    const submitted = await request(app).post(`/api/v1/tests/${id}/submit`).set(STUDENT).send({ answers }).expect(200)
    expect(submitted.body).toEqual({ submitted: true })
    await grader.idle()

    const { body } = await company.get('/api/v1/company/results').expect(200)
    // MCQ exactly right (4) plus one of two test cases (5).
    expect(body.results[0]).toMatchObject({ score: 9, maxScore: 14, grading: 'done', testTitle: 'Quiz' })
    const detail = await company.get(`/api/v1/company/results/${body.results[0].id}`).expect(200)
    expect(detail.body.result.marks[1].cases).toEqual([
      { passed: true, hidden: false, outcome: 'passed' },
      { passed: false, hidden: true, outcome: 'wrong_output' },
    ])

    // One attempt only.
    await request(app).post(`/api/v1/tests/${id}/submit`).set(STUDENT).send({ answers }).expect(409)
    const again = await request(app).post(`/api/v1/tests/${id}/start`).set(STUDENT).expect(200)
    expect(again.body.attempt).toMatchObject({ submitted: true, questions: [] })
  })

  it('leaves marks pending when code cannot be run, and grades it on retry', async () => {
    const { app, grader } = setup()
    const { company, id } = await publishedQuiz(app)
    await request(app).post(`/api/v1/tests/${id}/start`).set(STUDENT).expect(200)
    echo.mockRejectedValueOnce(new AppError(503, 'EXECUTION_SERVICE_UNAVAILABLE', 'down'))
    await request(app).post(`/api/v1/tests/${id}/submit`).set(STUDENT).send({ answers }).expect(200)
    await grader.idle()

    const first = (await company.get('/api/v1/company/results').expect(200)).body.results[0]
    expect(first).toMatchObject({ grading: 'pending', score: 4 })
    await company.post(`/api/v1/company/results/${first.id}/regrade`).expect(200)
    await grader.idle()
    const second = (await company.get('/api/v1/company/results').expect(200)).body.results[0]
    expect(second).toMatchObject({ grading: 'done', score: 9 })
  })

  it('marks only the answers saved in time once the deadline has passed', async () => {
    const { app, grader } = setup()
    const { id } = await publishedQuiz(app)
    await request(app).post(`/api/v1/tests/${id}/start`).set(STUDENT).expect(200)
    await request(app).put(`/api/v1/tests/${id}/answers`).set(STUDENT).send({ answers: { m1: answers.m1 } }).expect(200)

    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + 31 * 60_000)
    try {
      await request(app).put(`/api/v1/tests/${id}/answers`).set(STUDENT).send({ answers }).expect(409)
      const after = await signIn(app)
      await after.get('/api/v1/company/results').expect(200)
      await grader.idle()
      const { body } = await after.get('/api/v1/company/results').expect(200)
      expect(body.results[0]).toMatchObject({ score: 4, grading: 'done' })
      expect(body.results[0].submittedAt).not.toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('ignores line endings and trailing spaces when comparing output', () => {
    expect(sameOutput('1 \r\n2\r\n\r\n', '1\n2')).toBe(true)
    expect(sameOutput(' 1', '1')).toBe(false)
  })
})
