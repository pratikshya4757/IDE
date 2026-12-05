import { create } from 'zustand'

export type OutputLevel = 'info' | 'success' | 'warning' | 'error' | 'stdout' | 'stderr'

export interface OutputEntry {
  id: number
  timestamp: number
  level: OutputLevel
  text: string
  /** When set the entry renders as a titled block (e.g. OUTPUT, COMPILATION ERROR). */
  title?: string
}

const MAX_ENTRIES = 1000

interface OutputState {
  entries: OutputEntry[]
  append: (level: OutputLevel, text: string, title?: string) => void
  clear: () => void
}

let nextId = 1

export const useOutputStore = create<OutputState>()((set) => ({
  entries: [],
  append: (level, text, title) =>
    set((s) => {
      const entries = [...s.entries, { id: nextId++, timestamp: Date.now(), level, text, title }]
      return { entries: entries.length > MAX_ENTRIES ? entries.slice(-MAX_ENTRIES) : entries }
    }),
  clear: () => set({ entries: [] }),
}))

/** Convenience for non-React callers (actions). */
export const output = {
  info: (text: string) => useOutputStore.getState().append('info', text),
  success: (text: string) => useOutputStore.getState().append('success', text),
  warning: (text: string) => useOutputStore.getState().append('warning', text),
  error: (text: string) => useOutputStore.getState().append('error', text),
  stdout: (text: string) => useOutputStore.getState().append('stdout', text),
  stderr: (text: string) => useOutputStore.getState().append('stderr', text),
  block: (title: string, text: string, level: OutputLevel = 'stdout') =>
    useOutputStore.getState().append(level, text, title),
}
