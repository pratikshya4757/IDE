import { create } from 'zustand'

import type { LanguageId } from '@shared/config/languages'
import type { WorkspaceFile, WorkspaceSnapshot } from '@shared/services/contracts'

/**
 * Workspace metadata only: which files exist, which are open, which is active,
 * which are dirty. File *contents* deliberately do not live here — Monaco's
 * text models own the content, so typing never touches React state.
 */
interface WorkspaceState {
  files: Record<string, WorkspaceFile>
  openFileIds: string[]
  activeFileId: string | null
  dirtyFileIds: Record<string, true>

  hydrate: (snapshot: WorkspaceSnapshot) => void
  addFile: (file: WorkspaceFile) => void
  openFile: (fileId: string) => void
  closeFile: (fileId: string) => void
  setDirty: (fileId: string, dirty: boolean) => void
}

export const useWorkspaceStore = create<WorkspaceState>()((set, get) => ({
  files: {},
  openFileIds: [],
  activeFileId: null,
  dirtyFileIds: {},

  hydrate: ({ files, openFileIds, activeFileId }) =>
    set({
      files: Object.fromEntries(files.map((f) => [f.id, f])),
      openFileIds,
      activeFileId,
      dirtyFileIds: {},
    }),

  addFile: (file) => set((s) => ({ files: { ...s.files, [file.id]: file } })),

  openFile: (fileId) => {
    const { files, openFileIds, activeFileId } = get()
    if (!files[fileId]) return
    if (activeFileId === fileId && openFileIds.includes(fileId)) return
    set({
      openFileIds: openFileIds.includes(fileId) ? openFileIds : [...openFileIds, fileId],
      activeFileId: fileId,
    })
  },

  closeFile: (fileId) => {
    const { openFileIds, activeFileId } = get()
    const index = openFileIds.indexOf(fileId)
    if (index === -1) return
    const next = openFileIds.filter((id) => id !== fileId)
    set({
      openFileIds: next,
      activeFileId: activeFileId === fileId ? (next[index] ?? next[index - 1] ?? null) : activeFileId,
    })
  },

  setDirty: (fileId, dirty) => {
    const isDirty = fileId in get().dirtyFileIds
    if (isDirty === dirty) return // no-op: avoid a store update (and re-renders) on every keystroke
    set((s) => {
      const dirtyFileIds = { ...s.dirtyFileIds }
      if (dirty) dirtyFileIds[fileId] = true
      else delete dirtyFileIds[fileId]
      return { dirtyFileIds }
    })
  },
}))

/* ---------------------------- Selectors ---------------------------- */

export const selectActiveFile = (s: WorkspaceState): WorkspaceFile | null =>
  s.activeFileId ? (s.files[s.activeFileId] ?? null) : null

/** The active language is derived from the active file, so the two can never disagree. */
export const selectActiveLanguage = (s: WorkspaceState): LanguageId | null => selectActiveFile(s)?.language ?? null

export const selectSnapshot = (s: WorkspaceState): WorkspaceSnapshot => ({
  files: Object.values(s.files),
  openFileIds: s.openFileIds,
  activeFileId: s.activeFileId,
})
