import type { SupabaseClient } from '@supabase/supabase-js'
import { pino } from 'pino'
import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'

import { createApp } from '../src/app.js'
import { loadEnv } from '../../Shared/server/config/env.js'
import { isLocalRequest } from '../../Shared/server/middleware/localOnly.js'
import { createExecutionClient } from '../../Shared/server/services/execution/executionClient.js'

const logger = pino({ level: 'silent' })

function okResult(overrides: Record<string, unknown> = {}) {
  return {
    executionId: '6f1c1f7e-3a9b-4b44-9d59-5d4c1b1a2c3d',
    status: 'success',
    stdout: 'Hello World\n',
    stderr: '',
    exitCode: 0,
    executionTimeMs: 42,
    memoryUsageKb: null,
    errorType: null,
    message: 'Process exited with code 0.',
    outputTruncated: false,
    sandbox: 'docker',
    ...overrides,
  }
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })
}

function setup(fetchImpl: typeof fetch, envOverrides: Record<string, string> = {}) {
  const env = loadEnv({
    NODE_ENV: 'test',
    EXECUTION_SERVICE_TOKEN: 'internal-token-for-tests',
    MAX_CODE_BYTES: '2048',
    MAX_STDIN_BYTES: '1024',
    ...envOverrides,
  })
  const executionClient = createExecutionClient({
    baseUrl: 'http://execution.internal:8001',
    token: env.EXECUTION_SERVICE_TOKEN,
    timeoutMs: 200,
    logger,
    fetchImpl,
  })
  return createApp({ env, logger, executionClient, supabase: fakeSupabase() })
}

const RUN = '/api/v1/execution/run'
const AUTH = { Authorization: 'Bearer token-for-user-1' }

/**
 * Stand-in for the Supabase admin client: "token-for-<id>" is a valid session for
 * that user, "outage" simulates the auth provider being unreachable, anything else is invalid.
 */
function fakeSupabase(): SupabaseClient {
  return {
    auth: {
      async getUser(token: string) {
        if (token === 'outage') return { data: { user: null }, error: { name: 'AuthRetryableFetchError', status: undefined } }
        if (token === 'google-user') {
          return { data: { user: { id: 'g', email: 'g@example.com', app_metadata: { provider: 'google', providers: ['google'] } } }, error: null }
        }
        const match = /^token-for-(.+)$/.exec(token)
        if (!match) return { data: { user: null }, error: { name: 'AuthApiError', status: 401 } }
        return {
          data: { user: { id: match[1], email: match[1] + '@example.com', app_metadata: { provider: 'email', providers: ['email'] } } },
          error: null,
        }
      },
    },
  } as unknown as SupabaseClient
}

describe('POST /api/v1/execution/run', () => {
  it('forwards a valid request to the execution service and returns the result', async () => {
    const fetchImpl = vi.fn(async () => json(okResult()))
    const res = await request(setup(fetchImpl)).post(RUN).set(AUTH).send({ language: 'python', code: 'print("Hello World")' })

    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ status: 'success', stdout: 'Hello World\n', exitCode: 0 })

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [URL, RequestInit]
    expect(String(url)).toBe('http://execution.internal:8001/internal/v1/executions')
    const headers = new Headers(init.headers)
    expect(headers.get('X-Internal-Token')).toBe('internal-token-for-tests')
    const sent = JSON.parse(String(init.body))
    expect(sent).toMatchObject({ language: 'python', code: 'print("Hello World")', stdin: '' })
    expect(sent.executionId).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('does not leak the internal service URL or token to the client', async () => {
    const res = await request(setup(async () => json(okResult()))).post(RUN).set(AUTH).send({ language: 'python', code: 'x' })
    const raw = JSON.stringify(res.body) + JSON.stringify(res.headers)
    expect(raw).not.toContain('execution.internal')
    expect(raw).not.toContain('internal-token-for-tests')
  })

  it.each([
    [{ language: 'ruby', code: 'puts 1' }, 400, 'INVALID_REQUEST'],
    [{ language: 'python', code: '' }, 400, 'INVALID_REQUEST'],
    [{ language: 'python', code: '   \n' }, 400, 'INVALID_REQUEST'],
    [{ language: 'python' }, 400, 'INVALID_REQUEST'],
    [{ language: 'python', code: 'x', shell: 'rm -rf /' }, 400, 'INVALID_REQUEST'],
    [{ language: 'python', code: 1 }, 400, 'INVALID_REQUEST'],
    [{ language: 'python', code: 'x'.repeat(3000) }, 413, 'PAYLOAD_TOO_LARGE'],
    [{ language: 'python', code: 'x', stdin: 'y'.repeat(2000) }, 413, 'PAYLOAD_TOO_LARGE'],
  ])('rejects invalid input %j before it reaches the execution service', async (body, status, code) => {
    const fetchImpl = vi.fn(async () => json(okResult()))
    const res = await request(setup(fetchImpl)).post(RUN).set(AUTH).send(body)
    expect(res.status).toBe(status)
    expect(res.body.error.code).toBe(code)
    expect(res.body.error.requestId).toBeTruthy()
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('rejects oversized bodies with 413', async () => {
    const res = await request(setup(vi.fn())).post(RUN).set(AUTH).set('Content-Type', 'application/json')
      .send(JSON.stringify({ language: 'python', code: 'x'.repeat(40_000) }))
    expect(res.status).toBe(413)
  })

  it('rejects malformed JSON with 400', async () => {
    const res = await request(setup(vi.fn())).post(RUN).set(AUTH).set('Content-Type', 'application/json').send('{"language":')
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('INVALID_REQUEST')
  })

  it('maps an unreachable execution service to 503', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } })
    })
    const res = await request(setup(fetchImpl)).post(RUN).set(AUTH).send({ language: 'python', code: 'x' })
    expect(res.status).toBe(503)
    expect(res.body.error.code).toBe('EXECUTION_SERVICE_UNAVAILABLE')
    expect(res.headers['retry-after']).toBeDefined()
    expect(JSON.stringify(res.body)).not.toContain('ECONNREFUSED')
  })

  it('maps an execution service timeout to 504', async () => {
    const fetchImpl = vi.fn(async (_url: URL, init?: RequestInit) => {
      await new Promise((resolve, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)))
      return json(okResult())
    })
    const res = await request(setup(fetchImpl as unknown as typeof fetch)).post(RUN).set(AUTH).send({ language: 'python', code: 'x' })
    expect(res.status).toBe(504)
    expect(res.body.error.code).toBe('EXECUTION_SERVICE_TIMEOUT')
  })

  it('maps upstream 5xx to 502 without exposing details', async () => {
    const fetchImpl = vi.fn(async () => json({ error: { code: 'SYSTEM_ERROR', message: 'Traceback /srv/app.py' } }, 500))
    const res = await request(setup(fetchImpl)).post(RUN).set(AUTH).send({ language: 'python', code: 'x' })
    expect(res.status).toBe(502)
    expect(JSON.stringify(res.body)).not.toContain('Traceback')
  })

  it('maps an internal-token mismatch (upstream 401) to 502, not 401', async () => {
    const fetchImpl = vi.fn(async () => json({ error: { code: 'UNAUTHORIZED', message: 'Unauthorized' } }, 401))
    const res = await request(setup(fetchImpl)).post(RUN).set(AUTH).send({ language: 'python', code: 'x' })
    expect(res.status).toBe(502)
  })

  it('passes through safe upstream errors (language unavailable → 503)', async () => {
    const fetchImpl = vi.fn(async () =>
      json({ error: { code: 'LANGUAGE_UNAVAILABLE', message: 'gcc is not installed on this execution server.' } }, 503, {
        'Retry-After': '5',
      }),
    )
    const res = await request(setup(fetchImpl)).post(RUN).set(AUTH).send({ language: 'c', code: 'int main(){}' })
    expect(res.status).toBe(503)
    expect(res.body.error).toMatchObject({ code: 'LANGUAGE_UNAVAILABLE', message: 'gcc is not installed on this execution server.' })
  })

  it('rejects malformed upstream responses with 502', async () => {
    const res = await request(setup(async () => json({ status: 'weird' }))).post(RUN).set(AUTH).send({ language: 'python', code: 'x' })
    expect(res.status).toBe(502)
  })

  it('returns program failures (timeout, compile error) as 200 results', async () => {
    const fetchImpl = vi.fn(async () =>
      json(okResult({ status: 'timeout', errorType: 'TIMEOUT', exitCode: null, stdout: '', message: 'Program exceeded the 5 second limit.' })),
    )
    const res = await request(setup(fetchImpl)).post(RUN).set(AUTH).send({ language: 'python', code: 'while True: pass' })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ status: 'timeout', errorType: 'TIMEOUT' })
  })

  it('rate limits runs per client with 429 and Retry-After', async () => {
    const app = setup(async () => json(okResult()), { RATE_LIMIT_MAX_RUNS: '2' })
    await request(app).post(RUN).set(AUTH).send({ language: 'python', code: 'x' }).expect(200)
    await request(app).post(RUN).set(AUTH).send({ language: 'python', code: 'x' }).expect(200)
    const res = await request(app).post(RUN).set(AUTH).send({ language: 'python', code: 'x' })
    expect(res.status).toBe(429)
    expect(res.body.error.code).toBe('RATE_LIMITED')
    expect(res.headers['retry-after']).toBeDefined()
  })

  it('caps concurrent runs per client (server-side double-submit guard)', async () => {
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const fetchImpl = vi.fn(async () => {
      await gate
      return json(okResult())
    })
    const app = setup(fetchImpl, { RATE_LIMIT_MAX_CONCURRENT: '1' })
    const first = request(app).post(RUN).set(AUTH).send({ language: 'python', code: 'x' }).then((r) => r)
    await new Promise((r) => setTimeout(r, 50))
    const second = await request(app).post(RUN).set(AUTH).send({ language: 'python', code: 'x' })
    expect(second.status).toBe(429)
    expect(second.body.error.code).toBe('RUN_IN_PROGRESS')
    release()
    expect((await first).status).toBe(200)
  })
})

describe('authentication (no guest access)', () => {
  const body = { language: 'python', code: 'print(1)' }

  it('rejects a run without a token and never reaches the execution service', async () => {
    const fetchImpl = vi.fn(async () => json(okResult()))
    const res = await request(setup(fetchImpl)).post(RUN).send(body)
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('UNAUTHORIZED')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it.each(['Bearer not-a-real-token', 'Bearer ', 'Basic dXNlcjpwYXNz', 'token-for-user-1'])(
    'rejects an invalid Authorization header %j',
    async (header) => {
      const fetchImpl = vi.fn(async () => json(okResult()))
      const res = await request(setup(fetchImpl)).post(RUN).set('Authorization', header).send(body)
      expect(res.status).toBe(401)
      expect(fetchImpl).not.toHaveBeenCalled()
    },
  )

  it('refuses accounts that did not sign in with an allowed provider (403)', async () => {
    const fetchImpl = vi.fn(async () => json(okResult()))
    const res = await request(setup(fetchImpl)).post(RUN).set('Authorization', 'Bearer google-user').send(body)
    expect(res.status).toBe(403)
    expect(res.body.error.code).toBe('FORBIDDEN')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('allows other providers only when configured', async () => {
    const app = setup(async () => json(okResult()), { AUTH_ALLOWED_PROVIDERS: 'google, email' })
    await request(app).post(RUN).set('Authorization', 'Bearer google-user').send(body).expect(200)
  })

  it('also protects the runtimes endpoint', async () => {
    const res = await request(setup(vi.fn())).get('/api/v1/execution/runtimes')
    expect(res.status).toBe(401)
  })

  it('answers 503, not 401, when the auth provider cannot be reached', async () => {
    const res = await request(setup(vi.fn())).post(RUN).set('Authorization', 'Bearer outage').send(body)
    expect(res.status).toBe(503)
    expect(res.body.error.code).toBe('AUTH_UNAVAILABLE')
  })

  it('rejects everyone when Supabase is not configured (no open fallback)', async () => {
    const env = loadEnv({ NODE_ENV: 'test' })
    const fetchImpl = vi.fn(async () => json(okResult()))
    const executionClient = createExecutionClient({ baseUrl: 'http://x.internal', timeoutMs: 200, logger, fetchImpl })
    const app = createApp({ env, logger, executionClient, supabase: null })
    expect((await request(app).post(RUN).send(body)).status).toBe(401)
    expect((await request(app).post(RUN).set(AUTH).send(body)).status).toBe(503)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('rate limits per user, not per IP address', async () => {
    const app = setup(async () => json(okResult()), { RATE_LIMIT_MAX_RUNS: '1' })
    const as = (user: string) => request(app).post(RUN).set('Authorization', 'Bearer token-for-' + user).send(body)
    expect((await as('alice')).status).toBe(200)
    expect((await as('alice')).status).toBe(429)
    expect((await as('bob')).status).toBe(200) // same IP, different user: own budget
  })

  it('unauthenticated requests do not consume rate-limit budget', async () => {
    const app = setup(async () => json(okResult()), { RATE_LIMIT_MAX_RUNS: '1' })
    for (let i = 0; i < 5; i++) await request(app).post(RUN).send(body).expect(401)
    await request(app).post(RUN).set(AUTH).send(body).expect(200)
  })
})

describe('local access only', () => {
  const body = { language: 'python', code: 'print(1)' }

  it('refuses a signed-in request addressed to another host name', async () => {
    const fetchImpl = vi.fn(async () => json(okResult()))
    const res = await request(setup(fetchImpl)).post(RUN).set(AUTH).set('Host', 'attacker.example').send(body)
    expect(res.status).toBe(403)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it.each(['/api/v1/admin/candidates', '/api/v1/admin/live', '/api/v1/health'])('also guards %s', async (path) => {
    await request(setup(vi.fn())).get(path).set('Host', '192.168.1.5:4000').expect(403)
  })

  it('accepts only loopback callers using a local host name', () => {
    expect(isLocalRequest('127.0.0.1', 'localhost:5173')).toBe(true)
    expect(isLocalRequest('::1', '[::1]:5173')).toBe(true)
    expect(isLocalRequest('::ffff:127.0.0.1', '127.0.0.1:4000')).toBe(true)
    expect(isLocalRequest('192.168.1.20', 'localhost:4000')).toBe(false)
    expect(isLocalRequest('127.0.0.1', '192.168.1.5:5173')).toBe(false)
    expect(isLocalRequest(undefined, 'localhost')).toBe(false)
  })
})

describe('GET /api/v1/execution/runtimes', () => {
  it('passes per-language sandbox routing through to the client', async () => {
    const runtimes = {
      sandbox: 'mixed',
      isolated: false,
      languages: {
        c: { available: false, reason: 'The isolated sandbox for this language is not available.', sandbox: 'docker', isolated: true },
        python: { available: true, reason: null, sandbox: 'unsafe-local', isolated: false },
      },
      limits: { runTimeoutS: 5 },
    }
    const res = await request(setup(async () => json(runtimes))).get('/api/v1/execution/runtimes').set(AUTH)
    expect(res.status).toBe(200)
    expect(res.body).toEqual(runtimes)
  })
})

describe('other routes', () => {
  it('returns 404 JSON for unknown routes', async () => {
    const res = await request(setup(vi.fn())).get('/api/v1/nope')
    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('NOT_FOUND')
  })

  it('reports execution service health', async () => {
    const res = await request(setup(async () => new Response('{"status":"ok"}'))).get('/api/v1/health')
    expect(res.body).toEqual({ status: 'ok', executionService: 'up' })
  })

  it('sets security headers and hides the framework', async () => {
    const res = await request(setup(vi.fn())).get('/api/v1/nope')
    expect(res.headers['x-powered-by']).toBeUndefined()
    expect(res.headers['x-content-type-options']).toBe('nosniff')
    expect(res.headers['cache-control']).toBe('no-store')
  })
})
