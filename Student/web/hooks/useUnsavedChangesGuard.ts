import { useEffect } from 'react'

import { useWorkspaceStore } from '@student/store/workspaceStore'

/** Ask the browser to confirm leaving the page while any file has unsaved changes. */
export function useUnsavedChangesGuard(): void {
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (Object.keys(useWorkspaceStore.getState().dirtyFileIds).length === 0) return
      event.preventDefault()
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])
}
