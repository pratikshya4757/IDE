import type { ReactNode } from 'react'

import { Tooltip, TooltipContent, TooltipTrigger } from '@shared/ui/tooltip'
import { formatShortcut, type Shortcut } from '@shared/config/shortcuts'

interface HintProps {
  label: string
  shortcut?: Shortcut
  side?: 'top' | 'right' | 'bottom' | 'left'
  children: ReactNode
}

/** Tooltip with an optional keyboard shortcut, for icon-only and toolbar controls. */
export function Hint({ label, shortcut, side = 'bottom', children }: HintProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side} className="flex items-center gap-2">
        <span>{label}</span>
        {shortcut && <kbd className="font-mono text-[10px] text-muted-foreground">{formatShortcut(shortcut)}</kbd>}
      </TooltipContent>
    </Tooltip>
  )
}
