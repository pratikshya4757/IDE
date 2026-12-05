import { useEffect } from 'react'
import { create } from 'zustand'

import { services } from '@/services'
import type { StudentTest } from '@shared/types/tests'

/** How often the IDE checks for tests the admin has just set. */
const REFRESH_MS = 5000
const DISMISSED_KEY = 'ide.dismissedTests.v1'

function readDismissed(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

interface StudentTestsState {
  /** The tests this student can see; null until first loaded. */
  tests: StudentTest[] | null
  /** New tests whose notice the student closed (remembered in this browser). */
  dismissed: string[]
  dismiss: (testId: string) => void
}

export const useStudentTestsStore = create<StudentTestsState>()((set, get) => ({
  tests: null,
  dismissed: readDismissed(),
  dismiss: (testId) => {
    const dismissed = [...new Set([...get().dismissed, testId])]
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(dismissed))
    } catch {
      // Storage can be unavailable; the notice then reappears after a reload.
    }
    set({ dismissed })
  },
}))

let users = 0
let timer: ReturnType<typeof setInterval> | undefined

function refresh(): void {
  services.tests.list().then(
    (tests) => useStudentTestsStore.setState({ tests }),
    () => undefined, // keep the last list; the next check retries
  )
}

/**
 * Keeps the student's test list fresh while any IDE component needs it. One
 * poll is shared, however many components use it.
 */
export function useStudentTests(): StudentTest[] | null {
  useEffect(() => {
    if (users++ === 0) {
      refresh()
      timer = setInterval(refresh, REFRESH_MS)
    }
    return () => {
      if (--users === 0) clearInterval(timer)
    }
  }, [])
  return useStudentTestsStore((s) => s.tests)
}
