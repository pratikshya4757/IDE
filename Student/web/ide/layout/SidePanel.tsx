import { X } from 'lucide-react'

import { Hint } from '@shared/components/Hint'
import { RunDebugView } from '@student/ide/sidebar/RunDebugView'
import { SourceControlView } from '@student/ide/sidebar/SourceControlView'
import { Button } from '@shared/ui/button'
import { SHORTCUTS } from '@shared/config/shortcuts'
import { useUiStore, type SidebarView } from '@shared/store/uiStore'

const TITLES: Record<SidebarView, string> = {
  'source-control': 'Source Control',
  run: 'Run and Debug',
}

export function SidePanel() {
  const view = useUiStore((s) => s.sidebarView)
  const toggleSidebar = useUiStore((s) => s.toggleSidebar)

  return (
    <aside aria-label={TITLES[view]} className="flex h-full flex-col bg-surface">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-border pr-1.5 pl-3">
        <h2 className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{TITLES[view]}</h2>
        <Hint label="Close side panel" shortcut={SHORTCUTS.toggleSidebar}>
          <Button variant="ghost" size="icon-sm" aria-label="Close side panel" onClick={toggleSidebar}>
            <X />
          </Button>
        </Hint>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {view === 'source-control' ? <SourceControlView /> : <RunDebugView />}
      </div>
    </aside>
  )
}
