import type * as Monaco from 'monaco-editor'

import type { Diagnostic, DiagnosticSeverity } from '@student/store/diagnosticsStore'

type MonacoApi = typeof Monaco
type CodeEditor = Monaco.editor.IStandaloneCodeEditor

/**
 * The single point of contact between the application and the live Monaco
 * instance. Components and services never reach into Monaco directly; they
 * ask the bridge for a file's content, to reveal a position, and so on.
 *
 * Content ownership: once a file has a Monaco model, the model is the only
 * copy of its text. Before that, the bridge holds the content loaded from
 * storage until Monaco creates the model and takes it over.
 */

let monaco: MonacoApi | null = null
let editor: CodeEditor | null = null

/** Content loaded from storage for files whose model has not been created yet. */
const pendingContent = new Map<string, string>()
/** Model version at last save — used for VS Code-style dirty tracking (undo back to saved = clean). */
const savedVersionIds = new Map<string, number>()

function uriFor(fileId: string): Monaco.Uri | null {
  // Must match @monaco-editor/react, which creates model URIs with Uri.parse(path).
  return monaco ? monaco.Uri.parse(fileId) : null
}

function getModel(fileId: string): Monaco.editor.ITextModel | null {
  const uri = uriFor(fileId)
  return uri && monaco ? monaco.editor.getModel(uri) : null
}

export const editorBridge = {
  attach(nextEditor: CodeEditor, nextMonaco: MonacoApi): void {
    editor = nextEditor
    monaco = nextMonaco
  },

  detach(): void {
    editor = null
  },

  getEditor(): CodeEditor | null {
    return editor
  },

  /* --------------------------- Content --------------------------- */

  setInitialContent(fileId: string, content: string): void {
    if (!getModel(fileId)) pendingContent.set(fileId, content)
  },

  getInitialContent(fileId: string): string {
    return pendingContent.get(fileId) ?? ''
  },

  /** Current text of a file, whether or not its model exists yet. */
  getContent(fileId: string): string | null {
    return getModel(fileId)?.getValue() ?? pendingContent.get(fileId) ?? null
  },

  /**
   * Called when Monaco starts showing a model: records the clean baseline and
   * releases the pending copy so content is not held twice.
   */
  adoptModel(fileId: string, options: { tabSize: number }): void {
    const model = getModel(fileId)
    if (!model) return
    if (!savedVersionIds.has(fileId)) {
      savedVersionIds.set(fileId, model.getAlternativeVersionId())
      model.updateOptions({ tabSize: options.tabSize, indentSize: options.tabSize, insertSpaces: true })
    }
    pendingContent.delete(fileId)
  },

  markSaved(fileId: string): void {
    const model = getModel(fileId)
    if (model) savedVersionIds.set(fileId, model.getAlternativeVersionId())
  },

  isDirty(fileId: string): boolean {
    const model = getModel(fileId)
    if (!model) return false
    return savedVersionIds.get(fileId) !== model.getAlternativeVersionId()
  },

  /* -------------------------- Navigation ------------------------- */

  focus(): void {
    editor?.focus()
  },

  revealPosition(line: number, column: number): void {
    if (!editor) return
    editor.setPosition({ lineNumber: line, column })
    editor.revealPositionInCenterIfOutsideViewport({ lineNumber: line, column })
    editor.focus()
  },

  /* ------------------------- Diagnostics ------------------------- */

  /** Subscribe to marker changes for workspace files (feeds the Problems panel). */
  onDiagnosticsChange(listener: (diagnostics: Diagnostic[]) => void): Monaco.IDisposable | null {
    if (!monaco) return null
    const api = monaco
    const severityOf = (s: Monaco.MarkerSeverity): DiagnosticSeverity =>
      s === api.MarkerSeverity.Error ? 'error' : s === api.MarkerSeverity.Warning ? 'warning' : 'info'

    const collect = () =>
      api.editor
        .getModelMarkers({})
        .filter((m) => m.severity >= api.MarkerSeverity.Info)
        .map<Diagnostic>((m) => ({
          fileId: m.resource.path,
          severity: severityOf(m.severity),
          message: m.message,
          line: m.startLineNumber,
          column: m.startColumn,
          source: m.source ?? m.owner ?? null,
        }))
        .sort((a, b) => a.fileId.localeCompare(b.fileId) || a.line - b.line || a.column - b.column)

    listener(collect())
    return api.editor.onDidChangeMarkers(() => listener(collect()))
  },
}
