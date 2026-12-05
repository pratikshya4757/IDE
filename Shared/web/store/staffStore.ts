import { create } from 'zustand'

import { ApiError } from '@shared/services/api/httpClient'
import { services } from '@/services'
import type { StaffRole } from '@shared/types/tests'

/**
 * Whether the signed-in account may use the admin portal, and as what.
 * The server decides from its email lists; this only mirrors the answer for the UI.
 */
interface StaffState {
  status: 'idle' | 'checking' | 'ready' | 'denied' | 'error'
  role: StaffRole | null
  email: string | null
  message: string | null
  check: () => Promise<void>
}

export const useStaffStore = create<StaffState>()((set) => ({
  status: 'idle',
  role: null,
  email: null,
  message: null,
  async check() {
    set({ status: 'checking', message: null })
    try {
      const me = await services.staff.me()
      set({ status: 'ready', role: me.role, email: me.email })
    } catch (error) {
      const denied = error instanceof ApiError && (error.status === 401 || error.status === 403)
      set({
        status: denied ? 'denied' : 'error',
        role: null,
        email: null,
        message: error instanceof Error ? error.message : 'Could not check your access.',
      })
    }
  },
}))
