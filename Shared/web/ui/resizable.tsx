import * as React from 'react'
import * as ResizablePrimitive from 'react-resizable-panels'

import { cn } from '@shared/lib/utils'

function ResizablePanelGroup({ className, ...props }: React.ComponentProps<typeof ResizablePrimitive.Group>) {
  return (
    <ResizablePrimitive.Group
      data-slot="resizable-panel-group"
      className={cn('flex h-full w-full', className)}
      {...props}
    />
  )
}

function ResizablePanel({ className, ...props }: React.ComponentProps<typeof ResizablePrimitive.Panel>) {
  return <ResizablePrimitive.Panel data-slot="resizable-panel" className={cn('min-h-0 min-w-0', className)} {...props} />
}

/**
 * A 1px divider with a wider invisible hit area that highlights on hover/drag,
 * like a desktop IDE sash. Orientation is driven by the parent group's
 * `aria-orientation` on the separator (vertical separator = horizontal group).
 */
function ResizableHandle({ className, ...props }: React.ComponentProps<typeof ResizablePrimitive.Separator>) {
  return (
    <ResizablePrimitive.Separator
      data-slot="resizable-handle"
      className={cn(
        'relative shrink-0 bg-border outline-none transition-colors duration-150',
        'hover:bg-primary focus-visible:bg-primary data-[separator=active]:bg-primary',
        'after:absolute after:content-[""]',
        'aria-[orientation=vertical]:w-px aria-[orientation=vertical]:after:inset-y-0 aria-[orientation=vertical]:after:-left-[3px] aria-[orientation=vertical]:after:w-[7px]',
        'aria-[orientation=horizontal]:h-px aria-[orientation=horizontal]:after:inset-x-0 aria-[orientation=horizontal]:after:-top-[3px] aria-[orientation=horizontal]:after:h-[7px]',
        className,
      )}
      {...props}
    />
  )
}

export { ResizablePanelGroup, ResizablePanel, ResizableHandle }
