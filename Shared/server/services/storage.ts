/**
 * ============================================================================
 * SHARED · Choosing where data is saved (STORAGE in server/.env)
 * ============================================================================
 *
 *   STORAGE=files     server/data/... on this computer. For local development.
 *                     Lost when a cloud server restarts or is redeployed.
 *   STORAGE=supabase  Supabase tables exam_tests, exam_attempts, coding_activity.
 *                     For anything online. Create the tables first with
 *                     server/supabase/storage.sql.
 *
 * With STORAGE=supabase the server refuses to start if the tables cannot be
 * read, instead of quietly falling back to files and losing data later.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Logger } from 'pino'

import type { Env } from '../config/env.js'
import { FileActivityStore, SupabaseActivityStore, type ActivityStore } from './activity/activityStore.js'
import { SupabaseTestStore, TestStore } from './tests/testStore.js'

export interface Stores {
  testStore: TestStore
  activityStore: ActivityStore
}

export async function createStores(env: Pick<Env, 'STORAGE'>, supabase: SupabaseClient | null, logger: Logger): Promise<Stores> {
  if (env.STORAGE === 'files') {
    logger.info('storage.files: tests and recordings are saved in server/data')
    return { testStore: new TestStore(), activityStore: new FileActivityStore() }
  }
  if (!supabase) throw new Error('STORAGE=supabase needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in server/.env.')
  try {
    const [testStore, activityStore] = await Promise.all([
      SupabaseTestStore.open(supabase, logger),
      SupabaseActivityStore.open(supabase),
    ])
    logger.info({ recordings: activityStore.size }, 'storage.supabase: tests and recordings are saved in Supabase')
    return { testStore, activityStore }
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err)
    throw new Error(`${reason}\nHave you run server/supabase/storage.sql in the Supabase SQL Editor?`)
  }
}
