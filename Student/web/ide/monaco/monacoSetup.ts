import { loader } from '@monaco-editor/react'
import type * as Monaco from 'monaco-editor'

import { registerThemes } from '@student/ide/monaco/themes'

type MonacoApi = typeof Monaco

let initPromise: Promise<MonacoApi> | null = null

/**
 * Loads Monaco from the local bundle (no CDN — an assessment environment must
 * not depend on a third-party script host) and applies one-time global setup.
 *
 * Must resolve before any <MonacoEditor> mounts, otherwise @monaco-editor/react
 * would fall back to fetching Monaco from its default CDN.
 */
export function initMonaco(): Promise<MonacoApi> {
  initPromise ??= (async () => {
    const [monaco, { default: EditorWorker }, { default: TsWorker }] = await Promise.all([
      import('monaco-editor'),
      import('monaco-editor/editor/editor.worker?worker'),
      import('monaco-editor/language/typescript/ts.worker?worker'),
      waitForEditorFont(),
    ])

    self.MonacoEnvironment = {
      getWorker(_workerId: string, label: string) {
        // JavaScript uses the TS worker for syntax diagnostics; all other
        // languages only need the base editor worker (tokenization is Monarch).
        if (label === 'javascript' || label === 'typescript') return new TsWorker()
        return new EditorWorker()
      },
    }

    configureJavaScript(monaco)
    disableSuggestionKeybindings(monaco)
    registerThemes(monaco)

    loader.config({ monaco })
    await loader.init()
    return monaco
  })()
  return initPromise
}

/**
 * Keep syntax diagnostics (they feed the Problems panel) but switch off every
 * completion-like feature of the built-in JavaScript language service.
 */
function configureJavaScript(monaco: MonacoApi): void {
  const js = monaco.typescript.javascriptDefaults

  js.setModeConfiguration({
    ...js.modeConfiguration,
    completionItems: false,
    signatureHelp: false,
    inlayHints: false,
    codeActions: false,
  })

  js.setCompilerOptions({
    target: monaco.typescript.ScriptTarget.ESNext,
    allowNonTsExtensions: true,
    allowJs: true,
    checkJs: false,
    noLib: false,
  })

  // Semantic checks produce noise for plain Node-style assessment scripts
  // (e.g. `require('readline')`); syntax errors are what matter here.
  js.setDiagnosticsOptions({
    noSemanticValidation: true,
    noSyntaxValidation: false,
  })
}

/** Remove the manual "trigger suggest" / "parameter hints" shortcuts (Ctrl+Space, Ctrl+Shift+Space). */
function disableSuggestionKeybindings(monaco: MonacoApi): void {
  const { KeyMod, KeyCode } = monaco
  monaco.editor.addKeybindingRules([
    { keybinding: KeyMod.CtrlCmd | KeyCode.Space, command: '-editor.action.triggerSuggest' },
    { keybinding: KeyMod.CtrlCmd | KeyCode.KeyI, command: '-editor.action.triggerSuggest' },
    { keybinding: KeyMod.Alt | KeyCode.Escape, command: '-editor.action.triggerSuggest' },
    { keybinding: KeyMod.CtrlCmd | KeyMod.Shift | KeyCode.Space, command: '-editor.action.triggerParameterHints' },
  ])
}

/** Ensure the web font is ready before Monaco measures glyph widths. */
async function waitForEditorFont(): Promise<void> {
  if (!('fonts' in document)) return
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, 1500))
  const load = Promise.all([
    document.fonts.load('14px "JetBrains Mono Variable"'),
    document.fonts.load('bold 14px "JetBrains Mono Variable"'),
  ]).then(() => undefined)
  await Promise.race([load, timeout]).catch(() => undefined)
}
