import { useEffect } from 'react'

import { editorBridge } from '@student/ide/monaco/editorBridge'
import { services } from '@/services'
import { ApiError } from '@shared/services/api/httpClient'
import { useAuthStore } from '@shared/store/authStore'
import { selectActiveFile, useWorkspaceStore } from '@student/store/workspaceStore'

const CHECK_EVERY_MS = 1500
const HEARTBEAT_EVERY_MS = 15_000

/**
 * Shares the signed-in student's active file with the admin live view: changes
 * are sent within about 1.5 seconds, with a heartbeat when nothing changes.
 * The status bar tells the student this is happening.
 */
export function useActivityReporter(): void {
  const signedIn = useAuthStore((s) => s.session !== null)

  useEffect(() => {
    if (!signedIn) return
    let lastSignature: string | null = null
    let lastSentAt = 0
    let sending = false
    let stopped = false

    async function tick() {
      if (sending || stopped) return
      const file = selectActiveFile(useWorkspaceStore.getState())
      const code = file ? (editorBridge.getContent(file.id) ?? '') : undefined
      const signature = JSON.stringify([file?.name ?? null, code ?? null])
      const changed = signature !== lastSignature
      if (!changed && Date.now() - lastSentAt < HEARTBEAT_EVERY_MS) return

      sending = true
      try {
        const { needsCode } = await services.live.report({
          fileName: file?.name ?? null,
          language: file?.language ?? null,
          ...(changed && code !== undefined ? { code } : {}),
        })
        // The server lost our code (e.g. it restarted): send it again next time.
        lastSignature = needsCode ? null : signature
        lastSentAt = Date.now()
      } catch (error) {
        // Not permitted: stop trying. Anything else is retried on the next tick.
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) stopped = true
        else lastSentAt = Date.now()
      } finally {
        sending = false
      }
    }

    const timer = setInterval(() => void tick(), CHECK_EVERY_MS)
    return () => clearInterval(timer)
  }, [signedIn])
}
