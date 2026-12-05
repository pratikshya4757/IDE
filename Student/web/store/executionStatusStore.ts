import { create } from 'zustand'

import type { ExecutionRuntimes } from '@shared/services/contracts'

/** What the backend reports about code execution (sandbox kind, per-language availability). */
interface ExecutionStatusState {
  state: 'unknown' | 'online' | 'offline'
  runtimes: ExecutionRuntimes | null
  /** Why the backend is offline, safe to show. */
  detail: string | null
}

export const useExecutionStatusStore = create<ExecutionStatusState>()(() => ({
  state: 'unknown',
  runtimes: null,
  detail: null,
}))
