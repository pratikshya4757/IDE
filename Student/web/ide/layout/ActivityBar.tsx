import type { LucideIcon } from 'lucide-react'
import { BugPlay, GitBranch, PanelBottom } from 'lucide-react'

import { Hint } from '@shared/components/Hint'
import { SHORTCUTS, type Shortcut } from '@shared/config/shortcuts'
import { cn } from '@shared/lib/utils'
import { useUiStore, type SidebarView } from '@shared/store/uiStore'

const VIEWS: { id: SidebarView; label: string; icon: LucideIcon }[] = [
  { id: 'source-control', label: 'Source Control', icon: GitBranch },
  { id: 'run', label: 'Run and Debug', icon: BugPlay },
]

export function ActivityBar() {
  const sidebarOpen = useUiStore((s) => s.sidebarOpen)
  const sidebarView = useUiStore((s) => s.sidebarView)
  const toggleSidebarView = useUiStore((s) => s.toggleSidebarView)
  const bottomPanelOpen = useUiStore((s) => s.bottomPanelOpen)
  const toggleBottomPanel = useUiStore((s) => s.toggleBottomPanel)

  return (
    <nav
      aria-label="Activity bar"
      className="flex w-11 shrink-0 flex-col items-center gap-0.5 border-r border-border bg-chrome py-1"
    >
      {VIEWS.map(({ id, label, icon }) => (
        <ActivityButton
          key={id}
          label={label}
          icon={icon}
          active={sidebarOpen && sidebarView === id}
          onClick={() => toggleSidebarView(id)}
        />
      ))}
      <div className="mt-auto" />
      <ActivityButton
        label="Toggle panel"
        icon={PanelBottom}
        shortcut={SHORTCUTS.togglePanel}
        active={bottomPanelOpen}
        subtle
        onClick={toggleBottomPanel}
      />
    </nav>
  )
}

interface ActivityButtonProps {
  label: string
  icon: LucideIcon
  active: boolean
  onClick: () => void
  shortcut?: Shortcut
  /** Toggle-style button without the active indicator bar. */
  subtle?: boolean
}

function ActivityButton({ label, icon: Icon, active, onClick, shortcut, subtle }: ActivityButtonProps) {
  return (
    <Hint label={label} shortcut={shortcut} side="right">
      <button
        type="button"
        aria-label={label}
        aria-pressed={active}
        onClick={onClick}
        className={cn(
          'relative flex size-10 items-center justify-center text-muted-foreground outline-none transition-colors',
          'hover:text-foreground focus-visible:text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset',
          active && 'text-foreground',
          active && !subtle && 'before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:bg-primary',
        )}
      >
        <Icon className="size-5" strokeWidth={1.5} />
      </button>
    </Hint>
  )
}
