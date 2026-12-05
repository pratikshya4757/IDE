import {
  DEFAULT_LANGUAGE,
  LANGUAGES,
  SUPPORTED_EXTENSIONS,
  isLanguageId,
  languageFromFileName,
  templateFor,
  type LanguageId,
} from '@shared/config/languages'
import { editorBridge } from '@student/ide/monaco/editorBridge'
import { services, type WorkspaceFile, type WorkspaceSnapshot } from '@/services'
import { selectSnapshot, useWorkspaceStore } from '@student/store/workspaceStore'

const WORKSPACE_ROOT = '/workspace/'
const VALID_FILE_NAME = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/

const fileIdFor = (name: string) => `${WORKSPACE_ROOT}${name}`

function makeFile(name: string, language: LanguageId): WorkspaceFile {
  return { id: fileIdFor(name), name, language }
}

/** Drop anything malformed from a stored snapshot (it may come from an older version or a server). */
function sanitize(snapshot: WorkspaceSnapshot | null): WorkspaceSnapshot | null {
  if (!snapshot || !Array.isArray(snapshot.files)) return null
  const files = snapshot.files.filter(
    (f) => f && typeof f.id === 'string' && typeof f.name === 'string' && isLanguageId(f.language),
  )
  if (files.length === 0) return null
  const ids = new Set(files.map((f) => f.id))
  const openFileIds = (snapshot.openFileIds ?? []).filter((id) => ids.has(id))
  const activeFileId =
    snapshot.activeFileId && openFileIds.includes(snapshot.activeFileId) ? snapshot.activeFileId : (openFileIds[0] ?? null)
  return { files, openFileIds, activeFileId }
}

function defaultSnapshot(): WorkspaceSnapshot {
  const file = makeFile(LANGUAGES[DEFAULT_LANGUAGE].defaultFileName, DEFAULT_LANGUAGE)
  return { files: [file], openFileIds: [file.id], activeFileId: file.id }
}

/** Load the workspace from storage (localStorage now, Express later) and hydrate the store. */
export async function bootstrapWorkspace(): Promise<void> {
  const { storage } = services
  const snapshot = sanitize(await storage.loadWorkspace()) ?? defaultSnapshot()

  const contents = await Promise.all(snapshot.files.map((f) => storage.loadFileContent(f.id)))
  snapshot.files.forEach((file, i) => {
    editorBridge.setInitialContent(file.id, contents[i] ?? templateFor(file.language, file.name))
  })

  useWorkspaceStore.getState().hydrate(snapshot)
  startWorkspacePersistence()
}

let persistenceStarted = false

/** Persist workspace layout (not content) whenever files / tabs change. */
function startWorkspacePersistence(): void {
  if (persistenceStarted) return
  persistenceStarted = true

  let timer: ReturnType<typeof setTimeout> | undefined
  useWorkspaceStore.subscribe((state, prev) => {
    if (
      state.files === prev.files &&
      state.openFileIds === prev.openFileIds &&
      state.activeFileId === prev.activeFileId
    ) {
      return
    }
    clearTimeout(timer)
    timer = setTimeout(() => {
      void services.storage.saveWorkspace(selectSnapshot(useWorkspaceStore.getState()))
    }, 250)
  })
}

export type CreateFileResult = { ok: true; fileId: string } | { ok: false; error: string }

/** Create a new file, inferring its language from the extension, and open it. */
export function createFile(rawName: string): CreateFileResult {
  const name = rawName.trim()
  if (!name) return { ok: false, error: 'Enter a file name.' }
  if (!VALID_FILE_NAME.test(name)) return { ok: false, error: 'Use letters, digits, "_", "-" and "." only.' }

  const language = languageFromFileName(name)
  if (!language) return { ok: false, error: `Unsupported extension. Use ${SUPPORTED_EXTENSIONS.join(', ')}.` }

  const id = fileIdFor(name)
  const store = useWorkspaceStore.getState()
  if (Object.values(store.files).some((f) => f.name.toLowerCase() === name.toLowerCase())) {
    return { ok: false, error: `"${name}" already exists.` }
  }

  editorBridge.setInitialContent(id, templateFor(language, name))
  store.addFile(makeFile(name, language))
  store.openFile(id)
  return { ok: true, fileId: id }
}

/**
 * Language picker behaviour: switch to this language's file, creating it from
 * the template if the workspace has none yet.
 */
export function selectLanguage(language: LanguageId): void {
  const store = useWorkspaceStore.getState()
  const active = store.activeFileId ? store.files[store.activeFileId] : null
  if (active?.language === language) return

  const files = Object.values(store.files).filter((f) => f.language === language)
  const existing = files.find((f) => store.openFileIds.includes(f.id)) ?? files[0]
  if (existing) {
    store.openFile(existing.id)
    return
  }
  createFile(LANGUAGES[language].defaultFileName)
}

export function openFile(fileId: string): void {
  useWorkspaceStore.getState().openFile(fileId)
}

export function closeFile(fileId: string): void {
  // The Monaco model is intentionally kept alive so reopening restores
  // unsaved edits and undo history.
  useWorkspaceStore.getState().closeFile(fileId)
}
