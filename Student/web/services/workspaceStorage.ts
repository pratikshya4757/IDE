import { languageFromFileName, type LanguageId } from '@shared/config/languages'
import { supabase } from '@shared/lib/supabase'
import type { WorkspaceFile, WorkspaceSnapshot } from '@shared/services/contracts'

/**
 * Persists workspace layout (which files exist / are open) and file contents.
 */
export interface WorkspaceStorage {
  loadWorkspace(): Promise<WorkspaceSnapshot | null>
  saveWorkspace(snapshot: WorkspaceSnapshot): Promise<void>
  loadFileContent(fileId: string): Promise<string | null>
  saveFileContent(fileId: string, content: string): Promise<void>
}

const WORKSPACE_KEY = 'ide.workspace.v1'
const FILE_KEY_PREFIX = 'ide.file.v1:'

/** Supabase-backed storage with localStorage fallback. */
export function createSupabaseWorkspaceStorage(storage: Storage = window.localStorage): WorkspaceStorage {
  return {
    async loadWorkspace() {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        const user = session?.user
        if (user) {
          const { data, error } = await supabase
            .from('user_files')
            .select('file_name, file_path, language')
            .eq('user_id', user.id)

          if (!error && data && data.length > 0) {
            const files: WorkspaceFile[] = data.map((row) => ({
              id: row.file_path,
              name: row.file_name,
              language: row.language as LanguageId,
            }))

            let savedLayout: WorkspaceSnapshot | null = null
            const raw = storage.getItem(WORKSPACE_KEY)
            if (raw) {
              try {
                savedLayout = JSON.parse(raw) as WorkspaceSnapshot
              } catch {
                // Ignore parse errors
              }
            }

            const fileIdSet = new Set(files.map((f) => f.id))
            const openFileIds = savedLayout?.openFileIds?.filter((id) => fileIdSet.has(id)) || files.map((f) => f.id)
            const activeFileId =
              savedLayout?.activeFileId && fileIdSet.has(savedLayout.activeFileId)
                ? savedLayout.activeFileId
                : openFileIds[0] || files[0].id

            return {
              files,
              openFileIds: openFileIds.length > 0 ? openFileIds : [files[0].id],
              activeFileId,
            }
          }
        }
      } catch (err) {
        console.warn('[WorkspaceStorage] Failed to load workspace from Supabase, falling back to local:', err)
      }

      // Local storage fallback
      const raw = storage.getItem(WORKSPACE_KEY)
      if (!raw) return null
      try {
        return JSON.parse(raw) as WorkspaceSnapshot
      } catch {
        return null
      }
    },

    async saveWorkspace(snapshot) {
      storage.setItem(WORKSPACE_KEY, JSON.stringify(snapshot))
    },

    async loadFileContent(fileId) {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        const user = session?.user
        if (user) {
          const { data, error } = await supabase
            .from('user_files')
            .select('code')
            .eq('user_id', user.id)
            .eq('file_path', fileId)
            .maybeSingle()

          if (!error && data && data.code !== undefined && data.code !== null) {
            storage.setItem(FILE_KEY_PREFIX + fileId, data.code)
            return data.code
          }
        }
      } catch (err) {
        console.warn(`[WorkspaceStorage] Failed to load content from Supabase for ${fileId}:`, err)
      }

      return storage.getItem(FILE_KEY_PREFIX + fileId)
    },

    async saveFileContent(fileId, content) {
      // 1. Keep local cache up to date immediately
      storage.setItem(FILE_KEY_PREFIX + fileId, content)

      // 2. Persist to Supabase
      const { data: { session } } = await supabase.auth.getSession()
      const user = session?.user
      if (!user) {
        return
      }

      const fileName = fileId.replace(/^\/workspace\//, '')
      const language = languageFromFileName(fileName) || 'python'

      const { error } = await supabase.from('user_files').upsert(
        {
          user_id: user.id,
          file_name: fileName,
          file_path: fileId,
          language,
          code: content,
        },
        { onConflict: 'user_id,file_path' },
      )

      if (error) {
        console.error('[WorkspaceStorage] Supabase save error:', error)
        throw new Error(error.message)
      }
    },
  }
}

/** LocalStorage-only adapter (legacy/offline). */
export function createLocalWorkspaceStorage(storage: Storage = window.localStorage): WorkspaceStorage {
  return {
    async loadWorkspace() {
      const raw = storage.getItem(WORKSPACE_KEY)
      if (!raw) return null
      try {
        return JSON.parse(raw) as WorkspaceSnapshot
      } catch {
        return null
      }
    },
    async saveWorkspace(snapshot) {
      storage.setItem(WORKSPACE_KEY, JSON.stringify(snapshot))
    },
    async loadFileContent(fileId) {
      return storage.getItem(FILE_KEY_PREFIX + fileId)
    },
    async saveFileContent(fileId, content) {
      storage.setItem(FILE_KEY_PREFIX + fileId, content)
    },
  }
}
