import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type * as Monaco from 'monaco-editor'

import { MonacoEditor } from '@student/ide/editor/MonacoEditor'
import { LANGUAGES, type LanguageId } from '@shared/config/languages'
import { initMonaco } from '@student/ide/monaco/monacoSetup'
import { MONACO_THEME } from '@student/ide/monaco/themes'
import { cn } from '@shared/lib/utils'
import { trackEditorActivity } from '@shared/telemetry/trackEditor'
import { useUiStore } from '@shared/store/uiStore'

/**
 * The code editor for one coding question. With `recordActivity`, typing and
 * cursor movement are recorded under `path` (see telemetry/trackEditor.ts) so
 * the admin can build a heatmap of how the answer was written.
 */
export function CodeAnswer({
  path,
  language,
  initialCode,
  onChange,
  recordActivity = false,
  className,
}: {
  path: string
  language: LanguageId
  initialCode: string
  onChange: (code: string) => void
  recordActivity?: boolean
  className?: string
}) {
  const theme = useUiStore((s) => s.theme)
  const fontSize = useUiStore((s) => s.editorFontSize)
  const [ready, setReady] = useState(false)
  const tracking = useRef<Monaco.IDisposable | null>(null)
  // Stable, so Monaco is reconfigured only when the size setting changes.
  const options = useMemo(() => ({ fontSize, lineHeight: Math.round(fontSize * 1.5) }), [fontSize])

  useEffect(() => {
    let cancelled = false
    void initMonaco().then(() => !cancelled && setReady(true))
    return () => {
      cancelled = true
      tracking.current?.dispose()
      tracking.current = null
    }
  }, [])

  const onMount = useCallback(
    (editor: Monaco.editor.IStandaloneCodeEditor) => {
      if (recordActivity) tracking.current = trackEditorActivity(editor)
    },
    [recordActivity],
  )

  return (
    <div className={cn('h-96 overflow-hidden rounded-md border border-border', className)}>
      {ready && (
        <MonacoEditor
          path={path}
          language={LANGUAGES[language].monacoId}
          theme={MONACO_THEME[theme]}
          defaultValue={initialCode}
          onChange={onChange}
          onMount={onMount}
          options={options}
        />
      )}
    </div>
  )
}
