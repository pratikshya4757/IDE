/**
 * Blocks the clipboard and drag-and-drop for as long as it is attached. Editor
 * menus that would reach the clipboard another way are switched off in
 * editorOptions.ts.
 */

const BLOCKED_EVENTS = ['copy', 'cut', 'paste', 'drop', 'dragstart'] as const
const BLOCKED_INPUT = ['insertFromPaste', 'insertFromPasteAsQuotation', 'insertFromDrop', 'insertFromYank', 'deleteByCut']

function isClipboardShortcut(event: KeyboardEvent): boolean {
  // Ctrl+Alt is AltGr on many keyboards and types ordinary characters.
  const mod = (event.ctrlKey || event.metaKey) && !event.altKey
  if (mod && ['c', 'x', 'v'].includes(event.key.toLowerCase())) return true
  if (event.key === 'Insert') return mod || event.shiftKey
  // Shift+Delete cuts. F1 opens the editor's command list, which offers clipboard commands.
  return (event.shiftKey && event.key === 'Delete') || event.key === 'F1'
}

/** `onBlocked` is called for each attempt, to tell the student why nothing happened. */
export function guardClipboard(onBlocked: () => void): () => void {
  const block = (event: Event) => {
    event.preventDefault()
    event.stopImmediatePropagation()
    onBlocked()
  }
  const onBeforeInput = (event: Event) => {
    if (BLOCKED_INPUT.includes((event as InputEvent).inputType)) block(event)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (!isClipboardShortcut(event)) return
    event.preventDefault()
    // Keep the editor's own bindings from acting. Elsewhere the key still arrives,
    // so Ctrl+C can go on cancelling in the terminal.
    if (event.target instanceof Element && event.target.closest('.monaco-editor')) event.stopPropagation()
    if (event.key.toLowerCase() !== 'c') onBlocked()
  }

  // Capture phase on the window: these run before the editor or any component.
  BLOCKED_EVENTS.forEach((name) => window.addEventListener(name, block, true))
  window.addEventListener('beforeinput', onBeforeInput, true)
  window.addEventListener('keydown', onKeyDown, true)
  return () => {
    BLOCKED_EVENTS.forEach((name) => window.removeEventListener(name, block, true))
    window.removeEventListener('beforeinput', onBeforeInput, true)
    window.removeEventListener('keydown', onKeyDown, true)
  }
}
