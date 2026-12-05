import * as React from 'react'

import { cn } from '@shared/lib/utils'

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'h-6 w-full min-w-0 rounded-sm border border-input bg-background px-1.5 text-xs text-foreground outline-none',
        'placeholder:text-muted-foreground focus-visible:border-ring aria-invalid:border-destructive',
        className,
      )}
      {...props}
    />
  )
}

export { Input }
