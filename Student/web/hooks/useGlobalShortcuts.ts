import { useEffect } from 'react'

import { runActiveFile, saveActiveFile } from '@student/ide/actions/ideActions'
import { SHORTCUTS, matchesShortcut, type ShortcutId } from '@shared/config/shortcuts'
import { useUiStore } from '@shared/store/uiStore'

const HANDLERS: Record<ShortcutId, () => void> = {
  save: () => void saveActiveFile(),
  run: () => void runActiveFile(),
  toggleSidebar: () => useUiStore.getState().toggleSidebar(),
  togglePanel: () => useUiStore.getState().toggleBottomPanel(),
  toggleTheme: () => useUiStore.getState().toggleTheme(),
}

const ENTRIES = Object.entries(SHORTCUTS) as [ShortcutId, (typeof SHORTCUTS)[ShortcutId]][]

/**
 * IDE-level shortcuts. Registered in the capture phase so they win over both
 * the browser (Ctrl+S "save page") and Monaco's own bindings (Ctrl+Enter).
 */
export function useGlobalShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat && event.key !== 'Enter') return
      // Keys belong to an open dialog, or to a page where the IDE is not on screen.
      if (document.querySelector('[role="dialog"], [data-auth-page], [data-no-ide-shortcuts]')) return
      for (const [id, shortcut] of ENTRIES) {
        if (matchesShortcut(event, shortcut)) {
          event.preventDefault()
          event.stopPropagation()
          HANDLERS[id]()
          return
        }
      }
    }
    window.addEventListener('keydown', onKeyDown, { capture: true })
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true })
  }, [])
}
