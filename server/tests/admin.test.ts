import type { SupabaseClient } from '@supabase/supabase-js'
import { pino } from 'pino'
import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'

import { createApp } from '../src/app.js'
import { loadEnv } from '../../Shared/server/config/env.js'
import type { ExecutionClient } from '../../Shared/server/services/execution/executionClient.js'

const executionClient: ExecutionClient = { execute: vi.fn(), runtimes: vi.fn(), ping: vi.fn(async () => true) }

/** The admin list with the database answering `rows`. */
async function candidatesFor(rows: unknown[]) {
  const supabase = {
    from: () => ({ select: () => ({ order: async () => ({ data: rows, error: null }) }) }),
    auth: {
      getUser: async () => ({ data: { user: { id: 'a1', email: 'admin@example.com', app_metadata: { providers: ['email'] } } }, error: null }),
    },
  } as unknown as SupabaseClient
  const app = createApp({ env: loadEnv({ NODE_ENV: 'test', ADMIN_EMAILS: 'admin@example.com' }), logger: pino({ level: 'silent' }), executionClient, supabase, activityStore: { save: async () => undefined, load: async () => null, has: (id) => id === 'new' } })
  const res = await request(app).get('/api/v1/admin/candidates').set({ Authorization: 'Bearer admin-token' }).expect(200)
  return res.body.candidates
}

describe('GET /api/v1/admin/candidates', () => {
  it('leaves missing facts empty instead of inventing them', async () => {
    const [candidate] = await candidatesFor([{ id: 'c1', name: 'Una', email: 'u@example.com', status: 'invited' }])
    expect(candidate).toEqual({
      id: 'c1',
      name: 'Una',
      email: 'u@example.com',
      assessmentName: null,
      assessmentDuration: null,
      submissionTime: null,
      status: 'In Progress',
      questions: [],
      tests: [],
    })
  })

  it('returns stored submissions, newest first, without scores or measurements', async () => {
    const submission = (id: string, day: number) => ({
      id,
      problem_id: null,
      problem_title: 'main.py',
      language: 'python',
      source_code: 'print(1)',
      // Values older versions stored although nothing was graded or measured.
      score: 100,
      test_cases_passed: 10,
      test_cases_total: 10,
      keystrokes_count: 0,
      submitted_at: `2026-11-${day}T10:00:00Z`,
    })
    const [candidate] = await candidatesFor([
      { id: 'c1', name: 'Una', email: 'u@example.com', status: 'completed', submissions: [submission('old', 10), submission('new', 20)] },
    ])
    expect(candidate.status).toBe('Completed')
    expect(candidate.submissionTime).toBe('2026-11-20T10:00:00Z')
    expect(candidate.questions.map((q: { id: string }) => q.id)).toEqual(['new', 'old'])
    expect(Object.keys(candidate.questions[0]).sort()).toEqual(['code', 'hasActivity', 'id', 'language', 'submittedAt', 'title'])
    expect(candidate.questions.map((q: { hasActivity: boolean }) => q.hasActivity)).toEqual([true, false])
    expect(JSON.stringify(candidate)).not.toMatch(/score|testCases|keystroke|timeSpent|heatmap/i)
  })
})
