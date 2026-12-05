import { useEffect, useState } from 'react'

import { CLIPBOARD_DISABLED } from '@student/config/clipboard'
import { guardClipboard } from '@student/ide/monaco/clipboardGuard'

const NOTICE_MS = 2500

/** Blocks copy and paste while mounted. Returns true briefly after a blocked attempt. */
export function useClipboardGuard(): boolean {
  const [blocked, setBlocked] = useState(false)

  useEffect(() => {
    if (!CLIPBOARD_DISABLED) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const detach = guardClipboard(() => {
      setBlocked(true)
      clearTimeout(timer)
      timer = setTimeout(() => setBlocked(false), NOTICE_MS)
    })
    return () => {
      clearTimeout(timer)
      detach()
    }
  }, [])

  return blocked
}
