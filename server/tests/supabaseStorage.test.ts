/**
 * The Supabase stores, against a small in-memory stand-in for Supabase:
 * loading at startup, saving only what changed, deleting, and retrying a failed save.
 */
import pino from 'pino'
import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

import { SupabaseActivityStore } from '../../Shared/server/services/activity/activityStore.js'
import { SupabaseTestStore } from '../../Shared/server/services/tests/testStore.js'
import type { Attempt, Test } from '../../Shared/server/types/tests.js'

type Row = { id: string; data: unknown; [k: string]: unknown }

/** Just the calls the stores make: select/order/range, eq/maybeSingle, upsert, delete().in(). */
function fakeSupabase(tables: Record<string, Row[]>) {
  const calls: string[] = []
  let failNext = false
  const client = {
    from(table: string) {
      const rows = (tables[table] ??= [])
      return {
        select: (cols: string) => ({
          order: () => ({
            range: async (from: number, to: number) => ({
              data: rows.slice(from, to + 1).map((r) => (cols === 'id' ? { id: r.id } : { data: r.data })),
              error: null,
            }),
          }),
          eq: (_: string, id: string) => ({
            maybeSingle: async () => ({ data: rows.find((r) => r.id === id) ?? null, error: null }),
          }),
        }),
        upsert: async (input: Row | Row[]) => {
          if (failNext) {
            failNext = false
            return { error: { message: 'offline' } }
          }
          for (const row of Array.isArray(input) ? input : [input]) {
            calls.push(`upsert ${table} ${row.id}`)
            const i = rows.findIndex((r) => r.id === row.id)
            if (i >= 0) rows[i] = row
            else rows.push(row)
          }
          return { error: null }
        },
        delete: () => ({
          in: async (_: string, ids: string[]) => {
            for (const id of ids) {
              calls.push(`delete ${table} ${id}`)
              rows.splice(rows.findIndex((r) => r.id === id), 1)
            }
            return { error: null }
          },
        }),
      }
    },
  }
  return { client: client as unknown as SupabaseClient, calls, tables, failOnce: () => (failNext = true) }
}

const logger = pino({ level: 'silent' })
const test = (id: string, title = 'T') => ({ id, title, ownerEmail: 'co@example.com' }) as unknown as Test
const attempt = (id: string) =>
  ({ id, testId: 't1', student: { id: 's', name: 'S', email: 's@example.com' } }) as unknown as Attempt

describe('Supabase storage', () => {
  it('loads every row when the server starts', async () => {
    const db = fakeSupabase({ exam_tests: [{ id: 't1', data: test('t1') }], exam_attempts: [{ id: 'a1', data: attempt('a1') }] })
    const store = await SupabaseTestStore.open(db.client, logger)
    expect(store.read().tests.map((t) => t.id)).toEqual(['t1'])
    expect(store.read().attempts.map((a) => a.id)).toEqual(['a1'])
  })

  it('saves only the rows that changed, and deletes removed tests', async () => {
    const db = fakeSupabase({ exam_tests: [{ id: 't1', data: test('t1') }, { id: 't2', data: test('t2') }] })
    const store = await SupabaseTestStore.open(db.client, logger)

    store.update((d) => {
      d.tests[0]!.title = 'Renamed'
      d.attempts.push(attempt('a1'))
    })
    await store.flush()
    expect(db.calls).toEqual(['upsert exam_tests t1', 'upsert exam_attempts a1'])
    expect(db.tables.exam_attempts![0]).toMatchObject({ test_id: 't1', student_email: 's@example.com' })

    db.calls.length = 0
    store.update((d) => {
      d.tests = d.tests.filter((t) => t.id !== 't2')
    })
    await store.flush()
    expect(db.calls).toEqual(['delete exam_tests t2'])
  })

  it('keeps a failed save and sends it with the next change', async () => {
    const db = fakeSupabase({})
    const store = await SupabaseTestStore.open(db.client, logger)
    db.failOnce()
    store.update((d) => d.tests.push(test('t1')))
    await store.flush()
    expect(db.tables.exam_tests).toEqual([])

    store.update((d) => d.attempts.push(attempt('a1')))
    await store.flush()
    expect(db.calls).toEqual(['upsert exam_tests t1', 'upsert exam_attempts a1'])
  })

  it('stores typing recordings and knows which exist', async () => {
    const db = fakeSupabase({ coding_activity: [{ id: 'old', data: {} }] })
    const store = await SupabaseActivityStore.open(db.client)
    expect(store.has('old')).toBe(true)
    expect(store.has('new')).toBe(false)
    await expect(store.save('../etc', {} as never)).rejects.toThrow()
    expect(await store.load('missing')).toBeNull()
  })
})
