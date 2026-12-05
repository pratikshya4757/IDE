import type * as Monaco from 'monaco-editor'

import { CLIPBOARD_DISABLED } from '@student/config/clipboard'

/**
 * Base Monaco configuration.
 *
 * Standard editing features are ON (highlighting, folding, bracket matching,
 * find/replace, multi-cursor, smooth scrolling, minimap).
 *
 * Every suggestion / completion surface is OFF. Phase 1 has no autocomplete of
 * any kind — no completion providers are registered anywhere in the codebase,
 * and the built-in word-based and language-service suggestions are disabled
 * here and in `monacoSetup.ts`.
 */
export const BASE_EDITOR_OPTIONS: Monaco.editor.IStandaloneEditorConstructionOptions = {
  automaticLayout: true,

  // Typography
  fontFamily: "'JetBrains Mono Variable', 'Cascadia Code', Consolas, ui-monospace, monospace",
  fontSize: 14,
  lineHeight: 21,
  fontLigatures: false,
  letterSpacing: 0,

  // Gutter & layout
  lineNumbers: 'on',
  lineNumbersMinChars: 4,
  glyphMargin: false,
  padding: { top: 10, bottom: 10 },
  scrollBeyondLastLine: false,
  minimap: { enabled: true, renderCharacters: false, maxColumn: 100, showSlider: 'mouseover' },
  scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10, useShadows: false },
  overviewRulerLanes: 2,
  hideCursorInOverviewRuler: true,
  fixedOverflowWidgets: true,
  stickyScroll: { enabled: true, maxLineCount: 3 },

  // Structure
  folding: true,
  foldingStrategy: 'auto',
  showFoldingControls: 'mouseover',
  matchBrackets: 'always',
  bracketPairColorization: { enabled: true, independentColorPoolPerBracketType: false },
  guides: { bracketPairs: 'active', indentation: true, highlightActiveIndentation: true },
  renderLineHighlight: 'all',
  renderWhitespace: 'selection',
  occurrencesHighlight: 'singleFile',
  selectionHighlight: true,

  // Editing
  autoIndent: 'full',
  autoClosingBrackets: 'languageDefined',
  autoClosingQuotes: 'languageDefined',
  autoSurround: 'languageDefined',
  formatOnPaste: false,
  formatOnType: false,
  tabSize: 4,
  insertSpaces: true,
  detectIndentation: false,
  wordWrap: 'off',
  wrappingIndent: 'same',
  multiCursorModifier: 'alt',
  // Clipboard and drag-and-drop (see config/clipboard.ts and clipboardGuard.ts).
  dragAndDrop: !CLIPBOARD_DISABLED,
  dropIntoEditor: { enabled: !CLIPBOARD_DISABLED },
  pasteAs: { enabled: !CLIPBOARD_DISABLED },
  emptySelectionClipboard: !CLIPBOARD_DISABLED,
  selectionClipboard: !CLIPBOARD_DISABLED,

  // Motion
  smoothScrolling: true,
  cursorBlinking: 'smooth',
  cursorSmoothCaretAnimation: 'on',
  cursorStyle: 'line',
  mouseWheelZoom: false,

  // Find / replace
  find: {
    addExtraSpaceOnTop: false,
    seedSearchStringFromSelection: 'selection',
    autoFindInSelection: 'multiline',
  },

  // ---- Autocomplete: disabled (Phase 1 requirement) ----
  quickSuggestions: false,
  suggestOnTriggerCharacters: false,
  wordBasedSuggestions: 'off',
  acceptSuggestionOnEnter: 'off',
  acceptSuggestionOnCommitCharacter: false,
  tabCompletion: 'off',
  snippetSuggestions: 'none',
  inlineSuggest: { enabled: false },
  parameterHints: { enabled: false },
  inlayHints: { enabled: 'off' },
  suggest: { preview: false, showWords: false, showSnippets: false },

  // The editor's right-click menu can paste without a browser paste event.
  contextmenu: !CLIPBOARD_DISABLED,
  accessibilitySupport: 'auto',
}
