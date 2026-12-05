import { create } from 'zustand'

export type RunActivity = 'idle' | 'running' | 'submitting'

interface RunState {
  activity: RunActivity
  /** Custom program input sent with Run requests. */
  stdin: string
  setActivity: (activity: RunActivity) => void
  setStdin: (stdin: string) => void
}

export const useRunStore = create<RunState>()((set) => ({
  activity: 'idle',
  stdin: '',
  setActivity: (activity) => set({ activity }),
  setStdin: (stdin) => set({ stdin }),
}))
