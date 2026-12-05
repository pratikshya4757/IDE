/**
 * User-level commands (Save / Run / Submit).
 *
 * Buttons and keyboard shortcuts call these; these call the service
 * interfaces. Nothing here knows about HTTP, Express or the execution service.
 */

import { LANGUAGES } from '@shared/config/languages'
import { editorBridge } from '@student/ide/monaco/editorBridge'
import { services } from '@/services'
import { ExecutionRequestError } from '@student/services/executionService'
import { handleSessionExpired } from '@shared/store/authStore'
import { useExecutionStatusStore } from '@student/store/executionStatusStore'
import { output } from '@student/store/outputStore'
import { useRunStore } from '@student/store/runStore'
import { useTerminalStore } from '@student/store/terminalStore'
import { useUiStore } from '@shared/store/uiStore'
import { selectActiveFile, useWorkspaceStore } from '@student/store/workspaceStore'
import { activityFor } from '@shared/telemetry/trackEditor'

/** 401: no valid session. 403: signed in with an account type the server does not allow. */
function isSessionRejected(error: unknown): error is ExecutionRequestError {
  return error instanceof ExecutionRequestError && (error.status === 401 || error.status === 403)
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export async function saveFile(fileId: string): Promise<boolean> {
  const file = useWorkspaceStore.getState().files[fileId]
  const content = editorBridge.getContent(fileId)
  if (!file || content === null) return false

  try {
    await services.storage.saveFileContent(fileId, content)
    editorBridge.markSaved(fileId)
    useWorkspaceStore.getState().setDirty(fileId, false)
    return true
  } catch (error) {
    output.error(`Failed to save ${file.name}: ${errorMessage(error)}`)
    useUiStore.getState().showBottomPanel('output')
    return false
  }
}

export async function saveActiveFile(): Promise<void> {
  const file = selectActiveFile(useWorkspaceStore.getState())
  if (file && (await saveFile(file.id))) output.info(`Saved ${file.name}`)
}

export async function saveAllFiles(): Promise<void> {
  const { dirtyFileIds, files } = useWorkspaceStore.getState()
  const ids = Object.keys(dirtyFileIds)
  const results = await Promise.all(ids.map(saveFile))
  const saved = ids.filter((_, i) => results[i]).map((id) => files[id]?.name)
  if (saved.length) output.info(`Saved ${saved.join(', ')}`)
}

/* ------------------------------------------------------------------ */
/* Run                                                                */
/* ------------------------------------------------------------------ */

export async function runActiveFile(): Promise<void> {
  await useTerminalStore.getState().runActiveFileInTerminal()
}

/** Ask the backend which sandbox and languages are available (status bar, Run & Debug). */
export async function refreshExecutionStatus(): Promise<void> {
  try {
    const runtimes = await services.execution.runtimes()
    useExecutionStatusStore.setState({ state: 'online', runtimes, detail: null })
  } catch (error) {
    if (isSessionRejected(error)) {
      void handleSessionExpired(error.status === 403 ? error.message : undefined)
      return
    }
    useExecutionStatusStore.setState({
      state: 'offline',
      runtimes: null,
      detail: error instanceof ExecutionRequestError ? error.message : 'Execution backend unavailable.',
    })
  }
}

/* ------------------------------------------------------------------ */
/* Submit (placeholder until assessments exist)                       */
/* ------------------------------------------------------------------ */

export async function submitActiveFile(): Promise<void> {
  const runStore = useRunStore.getState()
  const file = selectActiveFile(useWorkspaceStore.getState())
  if (!file || runStore.activity !== 'idle') return

  runStore.setActivity('submitting')
  useUiStore.getState().showBottomPanel('output')
  output.info(`Submit ${file.name} · ${LANGUAGES[file.language].label}`)

  try {
    await saveFile(file.id)
    const source = editorBridge.getContent(file.id) ?? ''
    const result = await services.submission.submit({
      problemId: null,
      language: file.language,
      fileName: file.name,
      source,
      activity: activityFor(file.id),
    })
    if (result.status === 'accepted' || result.status === 'queued') output.success(result.message)
    else if (result.status === 'unavailable') output.warning(result.message)
    else output.error(result.message)
  } catch (error) {
    output.error(`Submit failed: ${errorMessage(error)}`)
  } finally {
    useRunStore.getState().setActivity('idle')
  }
}
