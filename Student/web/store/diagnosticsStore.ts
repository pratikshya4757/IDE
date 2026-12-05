import { create } from 'zustand'

export type DiagnosticSeverity = 'error' | 'warning' | 'info'

export interface Diagnostic {
  fileId: string
  severity: DiagnosticSeverity
  message: string
  line: number
  column: number
  source: string | null
}

interface DiagnosticsState {
  diagnostics: Diagnostic[]
  errorCount: number
  warningCount: number
  setDiagnostics: (diagnostics: Diagnostic[]) => void
}

export const useDiagnosticsStore = create<DiagnosticsState>()((set) => ({
  diagnostics: [],
  errorCount: 0,
  warningCount: 0,
  setDiagnostics: (diagnostics) =>
    set({
      diagnostics,
      errorCount: diagnostics.filter((d) => d.severity === 'error').length,
      warningCount: diagnostics.filter((d) => d.severity === 'warning').length,
    }),
}))
