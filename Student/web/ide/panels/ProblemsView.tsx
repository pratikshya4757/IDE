import { CircleAlert, CircleX, Info } from 'lucide-react'

import { openFile } from '@student/ide/actions/workspaceActions'
import { editorBridge } from '@student/ide/monaco/editorBridge'
import { useDiagnosticsStore, type Diagnostic } from '@student/store/diagnosticsStore'
import { useWorkspaceStore } from '@student/store/workspaceStore'

const ICONS = {
  error: <CircleX className="size-3.5 shrink-0 text-destructive" />,
  warning: <CircleAlert className="size-3.5 shrink-0 text-warning" />,
  info: <Info className="size-3.5 shrink-0 text-primary" />,
}

export function ProblemsView() {
  const diagnostics = useDiagnosticsStore((s) => s.diagnostics)
  const files = useWorkspaceStore((s) => s.files)

  if (diagnostics.length === 0) {
    return (
      <div className="px-3 py-2 text-xs text-muted-foreground">
        <p>No problems have been detected in the workspace.</p>
        <p className="mt-1 text-[11px] opacity-80">
          Live syntax diagnostics are available for JavaScript. C, C++, Java and Python diagnostics will come from the
          analysis service.
        </p>
      </div>
    )
  }

  const reveal = (d: Diagnostic) => {
    openFile(d.fileId)
    // Let the editor switch models before moving the cursor.
    requestAnimationFrame(() => editorBridge.revealPosition(d.line, d.column))
  }

  return (
    <ul className="h-full overflow-y-auto py-0.5 text-xs">
      {diagnostics.map((d, i) => (
        <li key={`${d.fileId}:${d.line}:${d.column}:${i}`}>
          <button
            type="button"
            onClick={() => reveal(d)}
            className="flex w-full items-center gap-2 px-3 py-0.5 text-left outline-none hover:bg-accent focus-visible:bg-accent"
          >
            {ICONS[d.severity]}
            <span className="min-w-0 flex-1 truncate">{d.message}</span>
            <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
              {files[d.fileId]?.name ?? d.fileId} [{d.line}, {d.column}]
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
