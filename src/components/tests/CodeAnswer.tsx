import { useEffect, useState } from 'react'

import { MonacoEditor } from '@/components/editor/MonacoEditor'
import { LANGUAGES, type LanguageId } from '@/config/languages'
import { initMonaco } from '@/editor/monacoSetup'
import { MONACO_THEME } from '@/editor/themes'
import { useUiStore } from '@/store/uiStore'

/** The code editor for one coding question. */
export function CodeAnswer({
  path,
  language,
  initialCode,
  onChange,
}: {
  path: string
  language: LanguageId
  initialCode: string
  onChange: (code: string) => void
}) {
  const theme = useUiStore((s) => s.theme)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    void initMonaco().then(() => !cancelled && setReady(true))
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="h-96 overflow-hidden rounded-md border border-border">
      {ready && (
        <MonacoEditor
          path={path}
          language={LANGUAGES[language].monacoId}
          theme={MONACO_THEME[theme]}
          defaultValue={initialCode}
          onChange={onChange}
        />
      )}
    </div>
  )
}
