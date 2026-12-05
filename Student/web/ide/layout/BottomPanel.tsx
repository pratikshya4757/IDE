import { Ban, X } from 'lucide-react'

import { Hint } from '@shared/components/Hint'
import { OutputView } from '@student/ide/panels/OutputView'
import { ProblemsView } from '@student/ide/panels/ProblemsView'
import { TerminalView } from '@student/ide/panels/TerminalView'
import { Button } from '@shared/ui/button'
import { SHORTCUTS } from '@shared/config/shortcuts'
import { cn } from '@shared/lib/utils'
import { useDiagnosticsStore } from '@student/store/diagnosticsStore'
import { useOutputStore } from '@student/store/outputStore'
import { useTerminalStore } from '@student/store/terminalStore'
import { useUiStore, type BottomPanelTab } from '@shared/store/uiStore'

const TABS: { id: BottomPanelTab; label: string }[] = [
  { id: 'terminal', label: 'Terminal' },
  { id: 'problems', label: 'Problems' },
  { id: 'output', label: 'Output' },
]

export function BottomPanel() {
  const tab = useUiStore((s) => s.bottomPanelTab)
  const showBottomPanel = useUiStore((s) => s.showBottomPanel)
  const toggleBottomPanel = useUiStore((s) => s.toggleBottomPanel)
  const problemCount = useDiagnosticsStore((s) => s.diagnostics.length)
  const clearOutput = useOutputStore((s) => s.clear)

  return (
    <section aria-label="Panel" className="flex h-full flex-col bg-surface">
      <div className="flex h-8 shrink-0 items-stretch justify-between border-b border-border pr-1.5 pl-2">
        <div role="tablist" aria-label="Panel views" className="flex items-stretch gap-1">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => showBottomPanel(id)}
              className={cn(
                'relative flex items-center gap-1.5 px-2 text-[11px] font-medium tracking-wide uppercase outline-none',
                'focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset',
                tab === id
                  ? 'text-foreground after:absolute after:inset-x-2 after:bottom-0 after:h-px after:bg-primary'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {label}
              {id === 'problems' && problemCount > 0 && (
                <span className="rounded-full bg-secondary px-1.5 font-mono text-[10px] leading-4 text-secondary-foreground">
                  {problemCount}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-0.5">
          {tab === 'terminal' && (
            <Hint label="Clear terminal">
              <Button variant="ghost" size="icon-sm" aria-label="Clear terminal" onClick={() => useTerminalStore.getState().clear()}>
                <Ban />
              </Button>
            </Hint>
          )}
          {tab === 'output' && (
            <Hint label="Clear output">
              <Button variant="ghost" size="icon-sm" aria-label="Clear output" onClick={clearOutput}>
                <Ban />
              </Button>
            </Hint>
          )}
          <Hint label="Close panel" shortcut={SHORTCUTS.togglePanel}>
            <Button variant="ghost" size="icon-sm" aria-label="Close panel" onClick={toggleBottomPanel}>
              <X />
            </Button>
          </Hint>
        </div>
      </div>
      <div role="tabpanel" className="min-h-0 flex-1">
        {tab === 'terminal' && <TerminalView />}
        {tab === 'problems' && <ProblemsView />}
        {tab === 'output' && <OutputView />}
      </div>
    </section>
  )
}
