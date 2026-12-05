import { memo, useCallback, useLayoutEffect, useMemo, useRef } from 'react'
import Editor, { type OnMount } from '@monaco-editor/react'
import type * as Monaco from 'monaco-editor'

import { BASE_EDITOR_OPTIONS } from '@student/ide/monaco/editorOptions'

export interface MonacoEditorProps {
  /**
   * Model path. Monaco keeps one text model per path, so switching paths swaps
   * documents inside the same editor instance (undo history and scroll/cursor
   * state are preserved per file; the editor itself is never recreated).
   */
  path: string
  /** Monaco language id. */
  language: string
  /** Monaco theme name. */
  theme: string
  /** Initial text, used only when the model for `path` is first created. */
  defaultValue?: string
  /**
   * Full-text change callback. Convenient, but it copies the entire document on
   * every keystroke — prefer `onContentChange` for large files.
   */
  onChange?: (value: string) => void
  /** Lightweight change notification (no document copy). */
  onContentChange?: (event: Monaco.editor.IModelContentChangedEvent) => void
  onMount?: (editor: Monaco.editor.IStandaloneCodeEditor, monaco: typeof Monaco) => void
  /** Extra options merged over the base configuration. Pass a stable object. */
  options?: Monaco.editor.IStandaloneEditorConstructionOptions
  className?: string
}

/**
 * Presentational wrapper around Monaco.
 *
 * Deliberately knows nothing about the workspace, stores, API, or telemetry —
 * callers attach behaviour through props / `onMount`. No completion providers
 * are registered and all suggestion UIs are disabled via BASE_EDITOR_OPTIONS.
 */
export const MonacoEditor = memo(function MonacoEditor({
  path,
  language,
  theme,
  defaultValue,
  onChange,
  onContentChange,
  onMount,
  options,
  className,
}: MonacoEditorProps) {
  // Latest-callback refs: callers can pass inline functions without causing
  // Monaco listeners to be re-subscribed.
  const onContentChangeRef = useRef(onContentChange)
  const onMountRef = useRef(onMount)
  useLayoutEffect(() => {
    onContentChangeRef.current = onContentChange
    onMountRef.current = onMount
  })

  const handleMount = useCallback<OnMount>((editor, monaco) => {
    editor.onDidChangeModelContent((event) => onContentChangeRef.current?.(event))
    onMountRef.current?.(editor, monaco)
  }, [])

  const handleChange = useMemo(
    () => (onChange ? (value: string | undefined) => onChange(value ?? '') : undefined),
    [onChange],
  )

  const mergedOptions = useMemo(() => ({ ...BASE_EDITOR_OPTIONS, ...options }), [options])

  return (
    <Editor
      path={path}
      language={language}
      theme={theme}
      defaultValue={defaultValue}
      onChange={handleChange}
      onMount={handleMount}
      options={mergedOptions}
      keepCurrentModel
      saveViewState
      className={className}
      loading={null}
    />
  )
})
