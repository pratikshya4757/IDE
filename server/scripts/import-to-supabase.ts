/**
 * ============================================================================
 * One-time copy: local files (server/data) → Supabase tables
 * ============================================================================
 *
 * Run once, after creating the tables with supabase/storage.sql:
 *   cd server && npm run import:supabase
 *
 * Copies every test, attempt and typing recording. Safe to run again: rows with
 * the same id are overwritten with the file's version, nothing is deleted, and
 * the local files are left as they are (keep them as a backup).
 */
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

import { loadEnv } from '../../Shared/server/config/env.js'
import { createSupabaseAdmin } from '../../Shared/server/lib/supabase.js'
import { DEFAULT_ACTIVITY_DIR } from '../../Shared/server/services/activity/activityStore.js'
import { TestStore } from '../../Shared/server/services/tests/testStore.js'

const env = loadEnv()
const supabase = createSupabaseAdmin(env)
if (!supabase) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in server/.env first.')
const now = new Date().toISOString()

// ---- Tests and attempts (server/data/tests/store.json) ----
const { tests, attempts } = new TestStore().read()
if (tests.length) {
  const { error } = await supabase
    .from('exam_tests')
    .upsert(tests.map((t) => ({ id: t.id, owner_email: t.ownerEmail ?? null, data: t, updated_at: now })))
  if (error) throw new Error(`exam_tests: ${error.message}`)
}
for (let i = 0; i < attempts.length; i += 200) {
  const { error } = await supabase.from('exam_attempts').upsert(
    attempts.slice(i, i + 200).map((a) => ({
      id: a.id,
      test_id: a.testId,
      owner_email: a.ownerEmail ?? null,
      student_email: a.student.email || null,
      data: a,
      updated_at: now,
    })),
  )
  if (error) throw new Error(`exam_attempts: ${error.message}`)
}
console.log(`Copied ${tests.length} tests and ${attempts.length} attempts.`)

// ---- Typing recordings (server/data/activity/*.json), one at a time: they can be large ----
const files = (await readdir(DEFAULT_ACTIVITY_DIR).catch(() => [] as string[])).filter((f) => f.endsWith('.json'))
for (const file of files) {
  const data: unknown = JSON.parse(await readFile(path.join(DEFAULT_ACTIVITY_DIR, file), 'utf8'))
  const { error } = await supabase.from('coding_activity').upsert({ id: file.slice(0, -5), data, updated_at: now })
  if (error) throw new Error(`coding_activity (${file}): ${error.message}`)
}
console.log(`Copied ${files.length} typing recordings. Now set STORAGE=supabase in server/.env and restart.`)
