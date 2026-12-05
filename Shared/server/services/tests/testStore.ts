/**
 * ============================================================================
 * SHARED · Where tests and attempts are kept
 * ============================================================================
 *
 * Every portal reads and changes tests through one TestStore:
 *   company portal  writes tests            (store.update)
 *   student portal  saves attempts/answers  (store.update)
 *   grader / admin  read and mark attempts  (store.read / store.update)
 *
 * The whole data set is kept IN MEMORY, so read() is instant and synchronous and
 * two changes can never interleave. What differs is where it is saved:
 *
 *   TestStore          → one JSON file, server/data/tests/store.json
 *                        (local development and the automated tests)
 *   SupabaseTestStore  → Supabase tables exam_tests and exam_attempts
 *                        (anything online: survives restarts/redeploys, backed up)
 *
 * Which one runs is chosen by STORAGE in server/.env (see createStores in
 * shared/services/storage.ts).
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { serverDataDir } from '../../config/paths.js'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Logger } from 'pino'

import type { Attempt, Test } from '../../types/tests.js'

export interface TestData {
  tests: Test[]
  attempts: Attempt[]
}

/** `server/data/tests`, whether running from `src` or `dist`. */
export const DEFAULT_TESTS_DIR = serverDataDir('tests')

/* ============================================================================
 * FILE VERSION
 * ========================================================================== */
export class TestStore {
  protected data: TestData | null = null

  constructor(private readonly directory: string = DEFAULT_TESTS_DIR) {}

  /** Everything, from memory (loaded from the file the first time). */
  read(): TestData {
    if (!this.data) {
      const file = this.file()
      // A damaged file throws here rather than being replaced with an empty one.
      this.data = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as TestData) : { tests: [], attempts: [] }
    }
    return this.data
  }

  /** Changes the data in memory, then saves it. Returns what `change` returns. */
  update<T>(change: (data: TestData) => T): T {
    const result = change(this.read())
    this.persist()
    return result
  }

  /** Waits until every change is saved (used before the server stops). */
  async flush(): Promise<void> {}

  /** File version: write a temporary file, then rename it, so a crash never leaves half a file. */
  protected persist(): void {
    mkdirSync(this.directory, { recursive: true })
    const temporary = `${this.file()}.tmp`
    writeFileSync(temporary, JSON.stringify(this.data), 'utf8')
    renameSync(temporary, this.file())
  }

  private file(): string {
    return path.join(this.directory, 'store.json')
  }
}

/* ============================================================================
 * SUPABASE VERSION
 * ==========================================================================
 *
 * How saving works:
 *   1. When the server starts, open() loads every row into memory.
 *   2. After each update(), persist() compares every test and attempt with what
 *      was last saved, and finds the ones that changed or were deleted.
 *   3. Those rows are upserted / deleted in Supabase, one batch at a time, in
 *      order (a queue), so an older save can never overwrite a newer one.
 *   4. If Supabase cannot be reached, the rows stay marked as unsaved and are
 *      tried again with the next change, or every few seconds.
 *
 * Limit: the memory copy belongs to ONE server process. Run one API server
 * (the normal setup); several servers would not see each other's changes.
 */

/** Row shapes of the two tables (see server/supabase/storage.sql). */
type TestRow = { id: string; owner_email: string | null; data: Test; updated_at: string }
type AttemptRow = {
  id: string
  test_id: string
  owner_email: string | null
  student_email: string | null
  data: Attempt
  updated_at: string
}

const PAGE = 1000 // Supabase returns at most 1000 rows per request
const RETRY_MS = 5000

/** Reads every row of a table, page by page. */
async function loadAll<T>(supabase: SupabaseClient, table: string): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table).select('data').order('id').range(from, from + PAGE - 1)
    if (error) throw new Error(`Could not read ${table} from Supabase: ${error.message}`)
    rows.push(...(data as { data: T }[]).map((r) => r.data))
    if (data.length < PAGE) return rows
  }
}

export class SupabaseTestStore extends TestStore {
  /** What Supabase holds right now, as JSON text, by id: used to spot changes. */
  private savedTests = new Map<string, string>()
  private savedAttempts = new Map<string, string>()
  /** The queue: each save starts after the previous one has finished. */
  private queue: Promise<void> = Promise.resolve()
  private retryTimer: NodeJS.Timeout | null = null

  private constructor(
    private readonly supabase: SupabaseClient,
    private readonly logger: Logger,
    initial: TestData,
  ) {
    super()
    this.data = initial
    for (const t of initial.tests) this.savedTests.set(t.id, JSON.stringify(t))
    for (const a of initial.attempts) this.savedAttempts.set(a.id, JSON.stringify(a))
  }

  /** Step 1 · load everything when the server starts. */
  static async open(supabase: SupabaseClient, logger: Logger): Promise<SupabaseTestStore> {
    const [tests, attempts] = await Promise.all([
      loadAll<Test>(supabase, 'exam_tests'),
      loadAll<Attempt>(supabase, 'exam_attempts'),
    ])
    logger.info({ tests: tests.length, attempts: attempts.length }, 'tests.loaded_from_supabase')
    return new SupabaseTestStore(supabase, logger, { tests, attempts })
  }

  override read(): TestData {
    return this.data!
  }

  /** Steps 2–3 · queue a save of whatever changed. */
  protected override persist(): void {
    this.queue = this.queue.then(() => this.saveChanges())
  }

  override async flush(): Promise<void> {
    await this.queue
  }

  private async saveChanges(): Promise<void> {
    const now = new Date().toISOString()
    const data = this.data!

    // ---- Find what changed since the last successful save ----
    const changedTests: TestRow[] = []
    const liveTests = new Set<string>()
    for (const t of data.tests) {
      liveTests.add(t.id)
      const json = JSON.stringify(t)
      if (this.savedTests.get(t.id) !== json) {
        changedTests.push({ id: t.id, owner_email: t.ownerEmail ?? null, data: JSON.parse(json) as Test, updated_at: now })
      }
    }
    const deletedTests = [...this.savedTests.keys()].filter((id) => !liveTests.has(id))

    const changedAttempts: AttemptRow[] = []
    for (const a of data.attempts) {
      const json = JSON.stringify(a)
      if (this.savedAttempts.get(a.id) !== json) {
        changedAttempts.push({
          id: a.id,
          test_id: a.testId,
          owner_email: a.ownerEmail ?? null,
          student_email: a.student.email || null,
          data: JSON.parse(json) as Attempt,
          updated_at: now,
        })
      }
    }
    if (!changedTests.length && !deletedTests.length && !changedAttempts.length) return

    // ---- Write them; remember them as saved only once Supabase confirms ----
    try {
      if (changedTests.length) {
        const { error } = await this.supabase.from('exam_tests').upsert(changedTests)
        if (error) throw error
        for (const row of changedTests) this.savedTests.set(row.id, JSON.stringify(row.data))
      }
      if (deletedTests.length) {
        const { error } = await this.supabase.from('exam_tests').delete().in('id', deletedTests)
        if (error) throw error
        for (const id of deletedTests) this.savedTests.delete(id)
      }
      if (changedAttempts.length) {
        const { error } = await this.supabase.from('exam_attempts').upsert(changedAttempts)
        if (error) throw error
        for (const row of changedAttempts) this.savedAttempts.set(row.id, JSON.stringify(row.data))
      }
    } catch (err) {
      // Step 4 · nothing is lost: still in memory and still marked unsaved.
      this.logger.error({ err: err instanceof Error ? err.message : err }, 'tests.save_failed')
      this.retryTimer ??= setTimeout(() => {
        this.retryTimer = null
        this.persist()
      }, RETRY_MS)
      this.retryTimer.unref()
    }
  }
}
