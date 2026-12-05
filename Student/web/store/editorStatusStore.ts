import { create } from 'zustand'

/**
 * High-frequency editor state (cursor, selection, indentation).
 * Isolated in its own store so that only the status bar re-renders on cursor moves.
 */
interface EditorStatusState {
  line: number
  column: number
  selectedChars: number
  tabSize: number
  insertSpaces: boolean
  eol: 'LF' | 'CRLF'
}

export const useEditorStatusStore = create<EditorStatusState>()(() => ({
  line: 1,
  column: 1,
  selectedChars: 0,
  tabSize: 4,
  insertSpaces: true,
  eol: 'LF',
}))
