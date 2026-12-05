import * as React from 'react'

import { cn } from '@shared/lib/utils'

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'w-full min-w-0 resize-none rounded-sm border border-input bg-background px-2 py-1.5 font-mono text-xs text-foreground outline-none',
        'placeholder:text-muted-foreground focus-visible:border-ring',
        className,
      )}
      {...props}
    />
  )
}

export { Textarea }
