import { create } from 'zustand'

import { editorBridge } from '@student/ide/monaco/editorBridge'
import { supabase } from '@shared/lib/supabase'
import { services, type WorkspaceFile } from '@/services'
import { ExecutionRequestError } from '@student/services/executionService'
import { handleSessionExpired } from '@shared/store/authStore'
import { useExecutionStatusStore } from '@student/store/executionStatusStore'
import { useRunStore } from '@student/store/runStore'
import { useUiStore } from '@shared/store/uiStore'
import { selectActiveFile, useWorkspaceStore } from '@student/store/workspaceStore'

export type TerminalLineType = 'command' | 'stdout' | 'stderr' | 'input' | 'system' | 'info'

export interface TerminalLine {
  id: string
  type: TerminalLineType
  text: string
}

export function codeExpectsInput(language: string, code: string): boolean {
  switch (language) {
    case 'java':
      return /Scanner|System\.in|BufferedReader|InputStreamReader|Console/.test(code)
    case 'python':
      return /input\s*\(|sys\.stdin|raw_input\s*\(/.test(code)
    case 'cpp':
    case 'c':
      return /cin\s*>>|scanf\s*\(|getchar\s*\(|getline\s*\(|fgets\s*\(.*stdin|stdin/.test(code)
    case 'javascript':
      return /readline|process\.stdin|prompt\s*\(/.test(code)
    default:
      return false
  }
}

export function getRunCommand(language: string, fileName: string): string {
  switch (language) {
    case 'java':
      return `java ${fileName}`
    case 'python':
      return `python ${fileName}`
    case 'cpp':
      return `g++ -O2 ${fileName} && ./a.out`
    case 'c':
      return `gcc -O2 ${fileName} && ./a.out`
    case 'javascript':
      return `node ${fileName}`
    default:
      return `run ${fileName}`
  }
}

function isSessionRejected(error: unknown): error is ExecutionRequestError {
  return error instanceof ExecutionRequestError && (error.status === 401 || error.status === 403)
}

interface PendingExecution {
  file: WorkspaceFile
  code: string
  command: string
}

interface TerminalState {
  lines: TerminalLine[]
  status: 'idle' | 'running' | 'waiting_input'
  pendingExecution: PendingExecution | null
  history: string[]

  appendLine: (type: TerminalLineType, text: string) => void
  clear: () => void
  cancel: () => void
  submitInput: (input: string) => Promise<void>
  executePending: (pending: PendingExecution, input: string) => Promise<void>
  runActiveFileInTerminal: () => Promise<void>
}

let lineId = 1
const createLine = (type: TerminalLineType, text: string): TerminalLine => ({
  id: `term-line-${lineId++}`,
  type,
  text,
})

export const useTerminalStore = create<TerminalState>()((set, get) => ({
  lines: [
    createLine('system', 'Assessment IDE Interactive Terminal'),
    createLine('system', "Click 'Run' to compile and execute your code. Interactive input is supported here.\n"),
  ],
  status: 'idle',
  pendingExecution: null,
  history: [],

  appendLine: (type, text) =>
    set((s) => ({
      lines: [...s.lines, createLine(type, text)],
    })),

  clear: () => set({ lines: [] }),

  cancel: () => {
    const { status } = get()
    if (status === 'waiting_input' || status === 'running') {
      get().appendLine('system', '^C')
      set({ status: 'idle', pendingExecution: null })
      useRunStore.getState().setActivity('idle')
    }
  },

  submitInput: async (input: string) => {
    const { pendingExecution, executePending } = get()
    if (!pendingExecution) return

    get().appendLine('input', `> ${input}`)
    await executePending(pendingExecution, input)
  },

  executePending: async (pending: PendingExecution, input: string) => {
    set({ status: 'running', pendingExecution: null })
    useRunStore.getState().setActivity('running')

    try {
      const result = await services.execution.run({
        language: pending.file.language,
        code: pending.code,
        stdin: input,
      })

      // 1. Output stdout if present
      if (result.stdout) {
        get().appendLine('stdout', result.stdout.trimEnd())
      }

      // 2. Output stderr if present
      if (result.stderr) {
        get().appendLine('stderr', result.stderr.trimEnd())
      }

      // 3. Fallback message if non-success and no stderr
      if (result.status !== 'success' && !result.stderr && result.message) {
        get().appendLine('stderr', result.message)
      }

      // 4. Clean summary matching VS Code / CLI terminals
      const durationSec = result.executionTimeMs !== null ? (result.executionTimeMs / 1000).toFixed(2) : '0'
      const exitCode = result.exitCode ?? (result.status === 'success' ? 0 : 1)
      get().appendLine(
        'system',
        `\n[Process completed in ${durationSec}s with exit code ${exitCode}]`,
      )

      if (useExecutionStatusStore.getState().state !== 'online') {
        void services.execution.runtimes().then(
          (runtimes) => useExecutionStatusStore.setState({ state: 'online', runtimes, detail: null }),
          () => undefined,
        )
      }

      // Persist to Supabase submissions log
      void (async () => {
        try {
          const { data: { session } } = await supabase.auth.getSession()
          if (session?.user) {
            await supabase.from('code_submissions').insert({
              user_id: session.user.id,
              file_name: pending.file.name,
              language: pending.file.language,
              code: pending.code,
              stdin: input,
              status: result.status,
              stdout: result.stdout,
              stderr: result.stderr,
              exit_code: result.exitCode,
              execution_time_ms: result.executionTimeMs,
            })
          }
        } catch (err) {
          console.warn('[Submissions] Failed to record run in Supabase:', err)
        }
      })()
    } catch (error) {
      if (isSessionRejected(error)) {
        void handleSessionExpired(error.status === 403 ? error.message : undefined)
      } else if (error instanceof ExecutionRequestError) {
        get().appendLine('stderr', `Execution failed: ${error.message}`)
        if (error.status === 0 || error.status >= 502) {
          useExecutionStatusStore.setState({ state: 'offline', runtimes: null, detail: error.message })
        }
      } else if (!(error instanceof DOMException && error.name === 'AbortError')) {
        get().appendLine('stderr', 'Unexpected error while running program.')
      }
    } finally {
      set({ status: 'idle' })
      useRunStore.getState().setActivity('idle')
    }
  },

  runActiveFileInTerminal: async () => {
    const { status, appendLine, executePending } = get()
    if (status === 'running') return

    const file = selectActiveFile(useWorkspaceStore.getState())
    if (!file) return

    const code = editorBridge.getContent(file.id)
    if (code === null) return

    // Ensure Terminal panel is visible and active
    useUiStore.getState().showBottomPanel('terminal')

    const command = getRunCommand(file.language, file.name)
    appendLine('command', `workspace $ ${command}`)

    const needsInput = codeExpectsInput(file.language, code)

    if (needsInput) {
      set({
        status: 'waiting_input',
        pendingExecution: { file, code, command },
      })
      appendLine('info', 'Program is waiting for input. Enter your input below and press Enter:')
    } else {
      await executePending({ file, code, command }, '')
    }
  },
}))
