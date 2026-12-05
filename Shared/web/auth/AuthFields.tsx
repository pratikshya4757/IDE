import { useId, useState, type ComponentProps, type ReactNode } from 'react'
import { CircleAlert, Eye, EyeOff, Loader2 } from 'lucide-react'

import { cn } from '@shared/lib/utils'

/**
 * Form controls for the authentication UI. They use the fixed `auth-*`
 * palette (white / charcoal / light gray) rather than the IDE theme tokens,
 * so the login page and user menu look the same in the dark and light IDE themes.
 */

const FOCUS_RING = 'focus-visible:ring-2 focus-visible:ring-auth-ink/15 focus-visible:outline-none'

interface AuthFieldProps extends Omit<ComponentProps<'input'>, 'id'> {
  label: string
  error?: string
  /** Rendered on the label row, right-aligned (e.g. "Forgot password?"). */
  labelAction?: ReactNode
  /** Rendered inside the input, right-aligned (e.g. visibility toggle). */
  trailing?: ReactNode
}

export function AuthField({ label, error, labelAction, trailing, className, ...props }: AuthFieldProps) {
  const id = useId()
  const errorId = `${id}-error`
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label htmlFor={id} className="text-[13px] font-medium text-auth-ink">
          {label}
        </label>
        {labelAction}
      </div>
      <div className="relative">
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            'h-10 w-full rounded-[8px] border bg-white px-3 text-[14px] text-auth-ink transition-[border-color,box-shadow] duration-150',
            'placeholder:text-auth-muted/70 disabled:cursor-not-allowed disabled:bg-auth-hover disabled:text-auth-muted',
            'focus:border-auth-ink focus:ring-2 focus:ring-auth-ink/10 focus:outline-none',
            error ? 'border-auth-error focus:border-auth-error focus:ring-auth-error/15' : 'border-auth-input',
            trailing && 'pr-10',
            className,
          )}
          {...props}
        />
        {trailing && <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>}
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 text-[12px] text-auth-error">
          {error}
        </p>
      )}
    </div>
  )
}

export function PasswordField(props: Omit<AuthFieldProps, 'type' | 'trailing'>) {
  const [visible, setVisible] = useState(false)
  return (
    <AuthField
      {...props}
      type={visible ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          disabled={props.disabled}
          className={cn(
            'flex size-8 items-center justify-center rounded-[6px] text-auth-muted transition-colors duration-150 hover:text-auth-ink',
            FOCUS_RING,
          )}
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      }
    />
  )
}

export function PrimaryButton({ loading, children, className, ...props }: ComponentProps<'button'> & { loading?: boolean }) {
  return (
    <button
      type="submit"
      disabled={loading || props.disabled}
      className={cn(
        'flex h-10 w-full items-center justify-center gap-2 rounded-[8px] bg-auth-ink text-[14px] font-medium text-white',
        'transition-colors duration-150 hover:bg-[#1f2937] disabled:cursor-not-allowed disabled:opacity-60',
        'focus-visible:ring-2 focus-visible:ring-auth-ink/30 focus-visible:ring-offset-2 focus-visible:outline-none',
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  )
}

export function SecondaryButton({ loading, children, className, ...props }: ComponentProps<'button'> & { loading?: boolean }) {
  return (
    <button
      type="button"
      disabled={loading || props.disabled}
      className={cn(
        'flex h-10 w-full items-center justify-center gap-2.5 rounded-[8px] border border-auth-input bg-white text-[14px] font-medium text-auth-ink',
        'transition-colors duration-150 hover:bg-auth-hover disabled:cursor-not-allowed disabled:opacity-60',
        FOCUS_RING,
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  )
}

export function LinkButton({ className, ...props }: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className={cn(
        'rounded-[4px] text-[13px] font-medium text-auth-ink underline-offset-4 hover:underline disabled:opacity-60',
        FOCUS_RING,
        className,
      )}
      {...props}
    />
  )
}

export function FormMessage({ tone, children }: { tone: 'error' | 'success'; children: ReactNode }) {
  if (tone === 'error') {
    return (
      <div role="alert" className="flex items-start gap-2 rounded-[8px] border border-auth-error/30 bg-[#fef2f2] px-3 py-2.5 text-[13px] text-[#991b1b]">
        <CircleAlert className="mt-px size-4 shrink-0 text-auth-error" aria-hidden />
        <span>{children}</span>
      </div>
    )
  }
  return (
    <div role="status" className="rounded-[8px] border border-auth-line bg-auth-hover px-3 py-2.5 text-[13px] text-auth-ink">
      {children}
    </div>
  )
}

export function OrDivider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3" role="separator" aria-label={label}>
      <span className="h-px flex-1 bg-auth-line" />
      <span className="text-[12px] text-auth-muted">{label}</span>
      <span className="h-px flex-1 bg-auth-line" />
    </div>
  )
}

/* Brand marks are inlined: icon libraries no longer ship third-party logos. */

export function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.5 5.5 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.2v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.2a12 12 0 0 0 0 10.8l4.1-3.1Z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8L20 3.1A12 12 0 0 0 1.200 6.600l4.100 3.100c.900-2.900 3.600-4.900 6.700-4.900Z" />
    </svg>
  )
}

export function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="#111827" aria-hidden>
      <path d="M12 .5a12 12 0 0 0-3.800 23.400c.600.100.800-.300.800-.600v-2.100c-3.300.700-4-1.600-4-1.600-.600-1.400-1.400-1.800-1.400-1.800-1.100-.700.100-.700.100-.700 1.200.100 1.800 1.200 1.800 1.200 1.100 1.800 2.800 1.300 3.500 1 .100-.800.400-1.300.800-1.600-2.700-.300-5.500-1.300-5.500-6 0-1.300.500-2.400 1.200-3.200-.100-.300-.500-1.500.100-3.200 0 0 1-.300 3.300 1.200a11.500 11.500 0 0 1 6 0c2.300-1.500 3.300-1.200 3.300-1.200.700 1.700.200 2.900.100 3.200.800.800 1.200 1.900 1.200 3.200 0 4.600-2.800 5.600-5.500 5.900.400.400.800 1.100.800 2.200v3.300c0 .300.200.700.800.600A12 12 0 0 0 12 .5Z" />
    </svg>
  )
}
