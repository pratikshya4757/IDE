import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import type { Attempt, Test } from '../../types/company.js'

export interface CompanyData {
  tests: Test[]
  attempts: Attempt[]
}

/** `server/data/company`, whether running from `src` or `dist`. */
export const DEFAULT_COMPANY_DIR = fileURLToPath(new URL('../../../data/company', import.meta.url))

/**
 * Tests and attempts in one JSON file on this computer, so no database change is
 * needed. Reads and writes are synchronous, so updates cannot interleave.
 * Replace with database tables before running more than one server.
 */
export class CompanyStore {
  private data: CompanyData | null = null

  constructor(private readonly directory: string = DEFAULT_COMPANY_DIR) {}

  read(): CompanyData {
    if (!this.data) {
      const file = this.file()
      // A damaged file throws here rather than being replaced with an empty one.
      this.data = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as CompanyData) : { tests: [], attempts: [] }
    }
    return this.data
  }

  update<T>(change: (data: CompanyData) => T): T {
    const result = change(this.read())
    mkdirSync(this.directory, { recursive: true })
    const temporary = `${this.file()}.tmp`
    writeFileSync(temporary, JSON.stringify(this.data), 'utf8')
    renameSync(temporary, this.file())
    return result
  }

  private file(): string {
    return path.join(this.directory, 'store.json')
  }
}
