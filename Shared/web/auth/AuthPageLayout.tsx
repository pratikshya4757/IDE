import type { ReactNode } from 'react'
import { Check, SquareCode } from 'lucide-react'

import { FormMessage } from '@shared/auth/AuthFields'
import { useAuthStore } from '@shared/store/authStore'

interface AuthPageLayoutProps {
  headline: string
  highlights: readonly string[]
  footer: string
  title: string
  description: string
  /** The sign-in form. */
  children: ReactNode
}

/**
 * Full-window entry page: a quiet product panel on the left (large screens)
 * and the form on the right.
 * Always white, independent of the IDE theme.
 */
export function AuthPageLayout({ headline, highlights, footer, title, description, children }: AuthPageLayoutProps) {
  const notice = useAuthStore((s) => s.notice)

  return (
    <div data-auth-page className="flex h-full overflow-y-auto bg-white font-sans text-auth-ink [color-scheme:light]">
      <aside className="hidden w-[42%] max-w-[560px] shrink-0 flex-col justify-between border-r border-auth-line bg-[#f9fafb] p-12 lg:flex">
        <Brand />
        <div>
          <h2 className="max-w-[22ch] text-[28px] leading-[1.2] font-semibold tracking-[-0.02em]">{headline}</h2>
          <ul className="mt-8 flex flex-col gap-3.5">
            {highlights.map((text) => (
              <li key={text} className="flex items-center gap-3 text-[14px] text-auth-muted">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-auth-input bg-white">
                  <Check className="size-3 text-auth-ink" strokeWidth={2.5} aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-[12px] text-auth-muted">{footer}</p>
      </aside>

      <main className="flex min-h-full flex-1 flex-col px-6 py-8 sm:px-10">
        <div className="lg:hidden">
          <Brand />
        </div>

        <div className="mx-auto flex w-full max-w-[380px] flex-1 flex-col justify-center py-10">
          <h1 className="text-[24px] leading-8 font-semibold tracking-[-0.015em]">{title}</h1>
          <p className="mt-1.5 mb-7 text-[14px] text-auth-muted">{description}</p>

          {notice && (
            <div className="mb-4">
              <FormMessage tone="success">{notice}</FormMessage>
            </div>
          )}

          {children}
        </div>
      </main>
    </div>
  )
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex size-8 items-center justify-center rounded-[8px] bg-auth-ink text-white">
        <SquareCode className="size-[18px]" strokeWidth={1.75} aria-hidden />
      </span>
      <span className="text-[15px] font-semibold tracking-[-0.01em]">Workspace</span>
    </div>
  )
}
