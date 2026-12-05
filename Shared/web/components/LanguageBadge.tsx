import { LANGUAGES, type LanguageId } from '@shared/config/languages'
import { cn } from '@shared/lib/utils'

export function LanguageBadge({ language, className }: { language: LanguageId; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex h-3.5 min-w-5 items-center justify-center rounded-[2px] border border-border px-0.5',
        'font-mono text-[8.5px] leading-none font-semibold tracking-tight text-muted-foreground',
        className,
      )}
    >
      {LANGUAGES[language].badge}
    </span>
  )
}
