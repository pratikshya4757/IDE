/**
 * Keyboard shortcuts, defined once and used both for handling (useGlobalShortcuts)
 * and for display (tooltips), so labels can never drift from behaviour.
 */

export interface Shortcut {
  key: string
  /** Ctrl on Windows/Linux, ⌘ on macOS. */
  mod?: boolean
  shift?: boolean
  alt?: boolean
}

export const SHORTCUTS = {
  save: { key: 's', mod: true },
  run: { key: 'Enter', mod: true },
  toggleSidebar: { key: 'b', mod: true },
  togglePanel: { key: 'j', mod: true },
  toggleTheme: { key: 't', mod: true, alt: true },
} as const satisfies Record<string, Shortcut>

export type ShortcutId = keyof typeof SHORTCUTS

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

export function formatShortcut(shortcut: Shortcut): string {
  const parts: string[] = []
  if (shortcut.mod) parts.push(isMac ? '⌘' : 'Ctrl')
  if (shortcut.alt) parts.push(isMac ? '⌥' : 'Alt')
  if (shortcut.shift) parts.push(isMac ? '⇧' : 'Shift')
  parts.push(shortcut.key.length === 1 ? shortcut.key.toUpperCase() : shortcut.key)
  return parts.join(isMac ? '' : '+')
}

export function matchesShortcut(event: KeyboardEvent, shortcut: Shortcut): boolean {
  const mod = isMac ? event.metaKey : event.ctrlKey
  return (
    mod === Boolean(shortcut.mod) &&
    event.shiftKey === Boolean(shortcut.shift) &&
    event.altKey === Boolean(shortcut.alt) &&
    event.key.toLowerCase() === shortcut.key.toLowerCase()
  )
}
