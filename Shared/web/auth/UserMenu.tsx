import { useState } from 'react'
import { LogOut, Settings, User } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import { saveAllFiles } from '@student/ide/actions/ideActions'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@shared/ui/dropdown-menu'
import { cn } from '@shared/lib/utils'
import { services } from '@/services'
import { profileOf, useAuthStore, type UserProfile } from '@shared/store/authStore'

/** Header account control: the signed-in user's avatar and menu. */
export function AccountControl() {
  const session = useAuthStore((s) => s.session)
  // The IDE is only rendered for signed-in users; this guards the brief moment during sign-out.
  if (!session) return null
  return <UserMenu profile={profileOf(session.user)} />
}

const ITEM = 'gap-2.5 rounded-[6px] px-2.5 py-2 text-[13px] text-auth-ink focus:bg-auth-hover focus:text-auth-ink [&_svg]:text-auth-muted'

function UserMenu({ profile }: { profile: UserProfile }) {
  const [signingOut, setSigningOut] = useState(false)
  const navigate = useNavigate()

  // Open files are saved first, since the editor is left behind (as the Tests button does).
  const open = (path: string) => void saveAllFiles().then(() => navigate(path))

  async function signOut() {
    setSigningOut(true)
    try {
      await services.auth.signOut()
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Account: ${profile.name}`}
          className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-chrome"
        >
          <Avatar profile={profile} className="size-7 text-[11px]" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-64 rounded-[10px] border-auth-line bg-white p-1.5 font-sans text-auth-ink shadow-[0_8px_24px_-6px_rgba(17,24,39,0.18)] [color-scheme:light]"
      >
        <div className="flex items-center gap-3 px-2.5 py-2.5">
          <Avatar profile={profile} className="size-9 text-[13px]" />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-auth-ink">{profile.name}</p>
            <p className="truncate text-[12px] text-auth-muted">{profile.email}</p>
          </div>
        </div>
        <DropdownMenuSeparator className="mx-0 bg-auth-line" />
        <DropdownMenuItem className={ITEM} onSelect={() => open('/student/profile')}>
          <User />
          Profile
        </DropdownMenuItem>
        <DropdownMenuItem className={ITEM} onSelect={() => open('/student/settings')}>
          <Settings />
          Settings
        </DropdownMenuItem>
        <DropdownMenuSeparator className="mx-0 bg-auth-line" />
        <DropdownMenuItem
          className={ITEM}
          disabled={signingOut}
          onSelect={(event) => {
            event.preventDefault() // keep the menu open until sign-out completes
            void signOut()
          }}
        >
          <LogOut />
          {signingOut ? 'Signing out…' : 'Sign out'}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function Avatar({ profile, className }: { profile: UserProfile; className?: string }) {
  const [failed, setFailed] = useState(false)
  const base = 'flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold select-none'
  if (profile.avatarUrl && !failed) {
    return (
      <img
        src={profile.avatarUrl}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={cn(base, 'object-cover', className)}
      />
    )
  }
  // Charcoal on white with a hairline ring so it reads on both the dark and light header.
  return (
    <span aria-hidden className={cn(base, 'bg-white text-auth-ink ring-1 ring-auth-input', className)}>
      {profile.initials}
    </span>
  )
}
