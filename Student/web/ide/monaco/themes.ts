import type * as Monaco from 'monaco-editor'

import type { Theme } from '@shared/store/uiStore'

/**
 * Monaco themes mirroring the CSS tokens in src/index.css so the editor and the
 * application chrome read as one surface. Token colors are inherited from
 * Monaco's base themes (vs / vs-dark) with only a few adjustments.
 */

export const MONACO_THEME: Record<Theme, string> = {
  dark: 'ide-dark',
  light: 'ide-light',
}

const darkTheme: Monaco.editor.IStandaloneThemeData = {
  base: 'vs-dark',
  inherit: true,
  rules: [
    { token: 'comment', foreground: '6b7280', fontStyle: 'italic' },
    { token: 'keyword', foreground: '7aa2f7' },
    { token: 'string', foreground: '9ece6a' },
    { token: 'number', foreground: 'e0af68' },
    { token: 'type', foreground: '5fb3b3' },
  ],
  colors: {
    'editor.background': '#17191e',
    'editor.foreground': '#d5d8de',
    'editorLineNumber.foreground': '#4b515c',
    'editorLineNumber.activeForeground': '#aeb4be',
    'editor.lineHighlightBackground': '#1e2128',
    'editor.lineHighlightBorder': '#00000000',
    'editor.selectionBackground': '#2d4a7a',
    'editor.inactiveSelectionBackground': '#263349',
    'editor.selectionHighlightBackground': '#2d4a7a66',
    'editor.findMatchBackground': '#7a5b1a',
    'editor.findMatchHighlightBackground': '#7a5b1a66',
    'editorCursor.foreground': '#4c9aff',
    'editorIndentGuide.background1': '#262a32',
    'editorIndentGuide.activeBackground1': '#3a404b',
    'editorWhitespace.foreground': '#3a404b',
    'editorBracketMatch.background': '#4c9aff22',
    'editorBracketMatch.border': '#4c9aff88',
    'editorBracketHighlight.foreground1': '#c9b27c',
    'editorBracketHighlight.foreground2': '#b89ad6',
    'editorBracketHighlight.foreground3': '#7fb0d9',
    'editorBracketHighlight.unexpectedBracket.foreground': '#f85149',
    'editorGutter.background': '#17191e',
    'editorWidget.background': '#1f2228',
    'editorWidget.border': '#2a2e36',
    'editorHoverWidget.background': '#1f2228',
    'editorHoverWidget.border': '#2a2e36',
    'input.background': '#17191e',
    'input.border': '#343945',
    'focusBorder': '#4c9aff',
    'minimap.background': '#17191e',
    'minimapSlider.background': '#8a909b1f',
    'scrollbarSlider.background': '#8a909b26',
    'scrollbarSlider.hoverBackground': '#8a909b40',
    'scrollbarSlider.activeBackground': '#8a909b55',
    'editorOverviewRuler.border': '#00000000',
    'editorStickyScroll.background': '#17191e',
    'editorStickyScrollHover.background': '#1e2128',
  },
}

const lightTheme: Monaco.editor.IStandaloneThemeData = {
  base: 'vs',
  inherit: true,
  rules: [{ token: 'comment', foreground: '6e7781', fontStyle: 'italic' }],
  colors: {
    'editor.background': '#ffffff',
    'editor.foreground': '#1f2328',
    'editorLineNumber.foreground': '#a3a9b3',
    'editorLineNumber.activeForeground': '#3d434d',
    'editor.lineHighlightBackground': '#f5f7fa',
    'editor.lineHighlightBorder': '#00000000',
    'editor.selectionBackground': '#c8ddfb',
    'editor.inactiveSelectionBackground': '#dde8f8',
    'editorCursor.foreground': '#1f6feb',
    'editorIndentGuide.background1': '#eceef2',
    'editorIndentGuide.activeBackground1': '#cfd3da',
    'editorBracketMatch.background': '#1f6feb1a',
    'editorBracketMatch.border': '#1f6feb66',
    'editorBracketHighlight.foreground1': '#8a6d1f',
    'editorBracketHighlight.foreground2': '#7a4fa8',
    'editorBracketHighlight.foreground3': '#2d6fa8',
    'editorBracketHighlight.unexpectedBracket.foreground': '#cf222e',
    'editorGutter.background': '#ffffff',
    'editorWidget.background': '#f6f7f9',
    'editorWidget.border': '#dcdfe5',
    'editorHoverWidget.background': '#ffffff',
    'editorHoverWidget.border': '#dcdfe5',
    'input.background': '#ffffff',
    'input.border': '#cfd3da',
    'focusBorder': '#1f6feb',
    'minimap.background': '#ffffff',
    'scrollbarSlider.background': '#5f667322',
    'scrollbarSlider.hoverBackground': '#5f667338',
    'scrollbarSlider.activeBackground': '#5f66734d',
    'editorOverviewRuler.border': '#00000000',
    'editorStickyScroll.background': '#ffffff',
    'editorStickyScrollHover.background': '#f5f7fa',
  },
}

export function registerThemes(monaco: typeof Monaco): void {
  monaco.editor.defineTheme(MONACO_THEME.dark, darkTheme)
  monaco.editor.defineTheme(MONACO_THEME.light, lightTheme)
}
