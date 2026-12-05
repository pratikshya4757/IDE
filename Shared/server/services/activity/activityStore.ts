import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

import { serverDataDir } from '../../config/paths.js'
import type { SupabaseClient } from '@supabase/supabase-js'

import { codingActivitySchema, type CodingActivity } from '../../types/activity.js'

/**
 * ============================================================================
 * SHARED · Where typing recordings (for the admin's heatmaps) are kept
 * ============================================================================
 *
 * One recording per editor submission, and one per coding answer of a test.
 *   FileActivityStore      → server/data/activity/<id>.json  (local development)
 *   SupabaseActivityStore  → Supabase table coding_activity  (anything online)
 * Chosen by STORAGE in server/.env (see shared/services/storage.ts).
 */

/** Recorded activity, one entry per submission. */
export interface ActivityStore {
  save(submissionId: string, activity: CodingActivity): Promise<void>
  load(submissionId: string): Promise<CodingActivity | null>
  has(submissionId: string): boolean
}

/** `server/data/activity`, whether running from `src` or `dist`. */
export const DEFAULT_ACTIVITY_DIR = serverDataDir('activity')

const SAFE_ID = /^[A-Za-z0-9-]{1,64}$/

/**
 * Keeps each submission's activity as a JSON file on this computer, so no
 * database change is needed. Replace with a database table before running more
 * than one server.
 */
export class FileActivityStore implements ActivityStore {
  constructor(private readonly directory: string = DEFAULT_ACTIVITY_DIR) {}

  async save(submissionId: string, activity: CodingActivity): Promise<void> {
    const file = this.fileFor(submissionId)
    if (!file) throw new Error('Unsupported submission id')
    await mkdir(this.directory, { recursive: true })
    await writeFile(file, JSON.stringify(activity), 'utf8')
  }

  async load(submissionId: string): Promise<CodingActivity | null> {
    const file = this.fileFor(submissionId)
    if (!file || !existsSync(file)) return null
    const parsed = codingActivitySchema.safeParse(JSON.parse(await readFile(file, 'utf8')))
    return parsed.success ? parsed.data : null
  }

  has(submissionId: string): boolean {
    const file = this.fileFor(submissionId)
    return file !== null && existsSync(file)
  }

  /** Null for anything that is not a plain id, so a request can never name another path. */
  private fileFor(submissionId: string): string | null {
    return SAFE_ID.test(submissionId) ? path.join(this.directory, `${submissionId}.json`) : null
  }
}

/**
 * SUPABASE VERSION
 *
 * Recordings can be large, so only their ids are kept in memory (loaded when
 * the server starts); has() answers from that list instantly, and load() fetches
 * one recording from Supabase when the admin opens its heatmap.
 */
export class SupabaseActivityStore implements ActivityStore {
  private constructor(
    private readonly supabase: SupabaseClient,
    private readonly ids: Set<string>,
  ) {}

  /** Loads the ids of every stored recording, page by page (1000 rows per request). */
  static async open(supabase: SupabaseClient): Promise<SupabaseActivityStore> {
    const ids = new Set<string>()
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from('coding_activity').select('id').order('id').range(from, from + 999)
      if (error) throw new Error(`Could not read coding_activity from Supabase: ${error.message}`)
      for (const row of data as { id: string }[]) ids.add(row.id)
      if (data.length < 1000) break
    }
    return new SupabaseActivityStore(supabase, ids)
  }

  async save(submissionId: string, activity: CodingActivity): Promise<void> {
    if (!SAFE_ID.test(submissionId)) throw new Error('Unsupported submission id')
    const { error } = await this.supabase
      .from('coding_activity')
      .upsert({ id: submissionId, data: activity, updated_at: new Date().toISOString() })
    if (error) throw new Error(`Could not save activity: ${error.message}`)
    this.ids.add(submissionId)
  }

  async load(submissionId: string): Promise<CodingActivity | null> {
    if (!this.ids.has(submissionId)) return null
    const { data, error } = await this.supabase.from('coding_activity').select('data').eq('id', submissionId).maybeSingle()
    if (error) throw new Error(`Could not read activity: ${error.message}`)
    const parsed = codingActivitySchema.safeParse((data as { data: unknown } | null)?.data)
    return parsed.success ? parsed.data : null
  }

  has(submissionId: string): boolean {
    return this.ids.has(submissionId)
  }

  /** Number of stored recordings (for the startup log). */
  get size(): number {
    return this.ids.size
  }
}
