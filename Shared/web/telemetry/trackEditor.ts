/**
 * Connects the live editor to an ActivityRecorder per signed-in student and
 * file. Recordings are kept in this browser until sent with a submission, so a
 * reload does not lose them. The sign-in page and status bar tell the student
 * that activity is recorded.
 */

import type * as Monaco from 'monaco-editor'

import type { CodingActivity } from '@shared/services/contracts'
import { useAuthStore } from '@shared/store/authStore'

import { ActivityRecorder } from '@shared/telemetry/activityRecorder'

const KEY_PREFIX = 'ide.activity.v1:'
const SAVE_EVERY_SECONDS = 5

const recorders = new Map<string, ActivityRecorder>()

function keyFor(fileId: string): string | null {
  const userId = useAuthStore.getState().session?.user.id
  return userId ? `${KEY_PREFIX}${userId}:${fileId}` : null
}

function recorderFor(key: string): ActivityRecorder {
  let recorder = recorders.get(key)
  if (!recorder) {
    let saved
    try {
      saved = JSON.parse(localStorage.getItem(key) ?? 'null') ?? undefined
    } catch {
      saved = undefined
    }
    recorder = new ActivityRecorder(saved)
    recorders.set(key, recorder)
  }
  return recorder
}

function save(key: string): void {
  const recorder = recorders.get(key)
  if (!recorder) return
  try {
    localStorage.setItem(key, JSON.stringify(recorder.serialize()))
  } catch {
    // Storage full or blocked: the recording still lives in memory until the page closes.
  }
}

/** What the signed-in student did in this file so far, or null if nothing was recorded. */
export function activityFor(fileId: string): CodingActivity | null {
  const key = keyFor(fileId)
  if (!key || (!recorders.has(key) && localStorage.getItem(key) === null)) return null
  return recorderFor(key).snapshot()
}

export function trackEditorActivity(editor: Monaco.editor.IStandaloneCodeEditor): Monaco.IDisposable {
  /** The recorder for the file on screen, if a student is signed in. */
  const current = () => {
    const fileId = editor.getModel()?.uri.path
    const key = fileId ? keyFor(fileId) : null
    return key ? { key, recorder: recorderFor(key) } : null
  }
  const placeCursor = () => {
    const line = editor.getPosition()?.lineNumber
    if (line) current()?.recorder.placeCursor(line)
  }

  const subscriptions = [
    editor.onDidChangeModel(placeCursor),
    editor.onDidChangeCursorPosition((e) => current()?.recorder.cursor(e.position.lineNumber)),
    editor.onDidChangeModelContent((e) => {
      if (!e.isFlush) current()?.recorder.change(e.changes)
    }),
    editor.onKeyDown((e) => {
      // Modifier keys on their own are not typing.
      if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.browserEvent.key)) current()?.recorder.keystroke()
    }),
    editor.onDidPaste(() => current()?.recorder.paste()),
  ]
  placeCursor()

  let seconds = 0
  const timer = setInterval(() => {
    const active = current()
    if (!active || document.visibilityState !== 'visible') return
    active.recorder.tick()
    if (++seconds % SAVE_EVERY_SECONDS === 0) save(active.key)
  }, 1000)

  const saveAll = () => recorders.forEach((_, key) => save(key))
  const onVisibility = () => {
    if (document.visibilityState !== 'hidden') return
    current()?.recorder.leftPage()
    saveAll()
  }
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('pagehide', saveAll)

  return {
    dispose() {
      saveAll()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', saveAll)
      subscriptions.forEach((s) => s.dispose())
    },
  }
}
