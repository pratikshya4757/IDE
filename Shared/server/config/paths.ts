/**
 * SHARED · Where the server keeps local data files (STORAGE=files)
 *
 * Always <project>/server/data/<name>, wherever this code runs from:
 * the source (Shared/server/...) or the compiled build (server/dist/Shared/server/...).
 * It walks up from this file until it finds the project folder (the one holding server/package.json).
 */
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export function serverDataDir(name: string): string {
  let dir = path.dirname(fileURLToPath(import.meta.url))
  while (!existsSync(path.join(dir, 'server', 'package.json'))) {
    const parent = path.dirname(dir)
    if (parent === dir) throw new Error('Could not find the project folder (server/package.json).')
    dir = parent
  }
  return path.join(dir, 'server', 'data', name)
}
