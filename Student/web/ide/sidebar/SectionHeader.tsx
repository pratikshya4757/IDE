import type { ReactNode } from 'react'

export function SectionHeader({ title, count, action }: { title: string; count?: number; action?: ReactNode }) {
  return (
    <div className="flex h-7 items-center justify-between px-3">
      <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
        {count !== undefined && count > 0 && (
          <span className="rounded-full bg-secondary px-1.5 font-mono text-[10px] text-secondary-foreground">
            {count}
          </span>
        )}
      </span>
      {action}
    </div>
  )
}
