import { useCallback, useMemo, useState } from 'react'
import type * as Monaco from 'monaco-editor'
import { Code2 } from 'lucide-react'

import { MonacoEditor } from '@student/ide/editor/MonacoEditor'
import { LANGUAGES } from '@shared/config/languages'
import { SHORTCUTS, formatShortcut } from '@shared/config/shortcuts'
import { editorBridge } from '@student/ide/monaco/editorBridge'
import { MONACO_THEME } from '@student/ide/monaco/themes'
import { useDiagnosticsStore } from '@student/store/diagnosticsStore'
import { useEditorStatusStore } from '@student/store/editorStatusStore'
import { useUiStore } from '@shared/store/uiStore'
import { selectActiveFile, useWorkspaceStore } from '@student/store/workspaceStore'
import { trackEditorActivity } from '@shared/telemetry/trackEditor'

/**
 * Connects the presentational <MonacoEditor> to application state.
 * All editor ↔ app wiring (dirty tracking, cursor status, diagnostics) lives
 * here and in editorBridge — never inside MonacoEditor itself.
 */
export function EditorArea() {
  const activeFile = useWorkspaceStore(selectActiveFile)
  const theme = useUiStore((s) => s.theme)
  const wordWrap = useUiStore((s) => s.wordWrap)
  const fontSize = useUiStore((s) => s.editorFontSize)
  const minimap = useUiStore((s) => s.minimap)

  // When every tab is closed, keep showing the last model behind an overlay
  // instead of unmounting — the Monaco instance is created exactly once.
  const [lastFile, setLastFile] = useState(activeFile)
  if (activeFile && activeFile !== lastFile) setLastFile(activeFile)
  const shownFile = activeFile ?? lastFile
  const hasActiveFile = activeFile !== null

  const options = useMemo<Monaco.editor.IStandaloneEditorConstructionOptions>(
    () => ({
      wordWrap: wordWrap ? 'on' : 'off',
      readOnly: !hasActiveFile,
      fontSize,
      lineHeight: Math.round(fontSize * 1.5),
      minimap: { enabled: minimap, renderCharacters: false, maxColumn: 100, showSlider: 'mouseover' },
    }),
    [wordWrap, hasActiveFile, fontSize, minimap],
  )

  const handleMount = useCallback(
    (editor: Monaco.editor.IStandaloneCodeEditor, monaco: typeof Monaco) => {
      editorBridge.attach(editor, monaco)

      const syncCursor = () => {
        const position = editor.getPosition()
        const selection = editor.getSelection()
        const model = editor.getModel()
        useEditorStatusStore.setState({
          line: position?.lineNumber ?? 1,
          column: position?.column ?? 1,
          selectedChars: selection && model ? model.getValueLengthInRange(selection) : 0,
        })
      }

      const syncModel = () => {
        const model = editor.getModel()
        if (!model) return
        const fileId = model.uri.path
        const file = useWorkspaceStore.getState().files[fileId]
        editorBridge.adoptModel(fileId, { tabSize: file ? LANGUAGES[file.language].tabSize : 4 })
        const { tabSize, insertSpaces } = model.getOptions()
        useEditorStatusStore.setState({ tabSize, insertSpaces, eol: model.getEOL() === '\n' ? 'LF' : 'CRLF' })
        syncCursor()
      }

      editor.onDidChangeModel(syncModel)
      editor.onDidChangeModelOptions(syncModel)
      editor.onDidChangeCursorSelection(syncCursor)
      syncModel()

      const diagnostics = editorBridge.onDiagnosticsChange((d) => useDiagnosticsStore.getState().setDiagnostics(d))
      const activity = trackEditorActivity(editor)
      editor.onDidDispose(() => {
        activity.dispose()
        diagnostics?.dispose()
        editorBridge.detach()
      })

      editor.focus()
    },
    [],
  )

  // Only flips the store when the dirty state actually changes (see setDirty).
  const handleContentChange = useCallback(() => {
    const fileId = editorBridge.getEditor()?.getModel()?.uri.path
    if (fileId) useWorkspaceStore.getState().setDirty(fileId, editorBridge.isDirty(fileId))
  }, [])

  if (!shownFile) return <EmptyEditor />

  return (
    <div className="relative h-full min-h-0 bg-background">
      <MonacoEditor
        path={shownFile.id}
        language={LANGUAGES[shownFile.language].monacoId}
        defaultValue={editorBridge.getInitialContent(shownFile.id)}
        theme={MONACO_THEME[theme]}
        options={options}
        onMount={handleMount}
        onContentChange={handleContentChange}
      />
      {!hasActiveFile && <EmptyEditor overlay />}
    </div>
  )
}

function EmptyEditor({ overlay = false }: { overlay?: boolean }) {
  return (
    <div
      className={
        overlay
          ? 'absolute inset-0 z-30 flex items-center justify-center bg-background'
          : 'flex h-full items-center justify-center bg-background'
      }
    >
      <div className="flex flex-col items-center gap-4 text-muted-foreground select-none">
        <Code2 className="size-10 opacity-30" strokeWidth={1.25} />
        <div className="text-center text-xs">
          <p className="text-foreground/80">No file open</p>
          <p className="mt-1">Pick a language in the top bar or create a file with the + button.</p>
        </div>
        <dl className="grid grid-cols-[auto_auto] gap-x-6 gap-y-1 text-[11px]">
          <dt>Save</dt>
          <dd className="font-mono">{formatShortcut(SHORTCUTS.save)}</dd>
          <dt>Run</dt>
          <dd className="font-mono">{formatShortcut(SHORTCUTS.run)}</dd>
          <dt>Toggle panel</dt>
          <dd className="font-mono">{formatShortcut(SHORTCUTS.togglePanel)}</dd>
          <dt>Toggle side panel</dt>
          <dd className="font-mono">{formatShortcut(SHORTCUTS.toggleSidebar)}</dd>
        </dl>
      </div>
    </div>
  )
}
