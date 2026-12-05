import { useRef } from 'react'
import { ChevronDown } from 'lucide-react'

import { selectLanguage } from '@student/ide/actions/workspaceActions'
import { LanguageBadge } from '@shared/components/LanguageBadge'
import { Button } from '@shared/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@shared/ui/dropdown-menu'
import { LANGUAGES, LANGUAGE_ORDER, isLanguageId } from '@shared/config/languages'
import { editorBridge } from '@student/ide/monaco/editorBridge'
import { selectActiveLanguage, useWorkspaceStore } from '@student/store/workspaceStore'

export function LanguagePicker() {
  const language = useWorkspaceStore(selectActiveLanguage)
  // After picking a language the user wants to type, so hand focus to the
  // editor; after dismissing (Esc) keep Radix's default return-to-trigger.
  const pickedRef = useRef(false)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="w-32 justify-between" aria-label="Select language">
          <span className="flex items-center gap-1.5">
            {language ? (
              <>
                <LanguageBadge language={language} />
                {LANGUAGES[language].label}
              </>
            ) : (
              <span className="text-muted-foreground">Language</span>
            )}
          </span>
          <ChevronDown className="size-3 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-56"
        onCloseAutoFocus={(event) => {
          if (!pickedRef.current) return
          pickedRef.current = false
          event.preventDefault()
          editorBridge.focus()
        }}
      >
        <DropdownMenuLabel>Language</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={language ?? ''}
          onValueChange={(value) => {
            if (!isLanguageId(value)) return
            pickedRef.current = true
            selectLanguage(value)
          }}
        >
          {LANGUAGE_ORDER.map((id) => (
            <DropdownMenuRadioItem key={id} value={id}>
              <span className="flex-1">{LANGUAGES[id].label}</span>
              <span className="font-mono text-[10px] text-muted-foreground">{LANGUAGES[id].extensions.join(' ')}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
