import { memo, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { Plus, X } from 'lucide-react'

import { closeFile, createFile, openFile } from '@student/ide/actions/workspaceActions'
import { Hint } from '@shared/components/Hint'
import { LanguageBadge } from '@shared/components/LanguageBadge'
import { Button } from '@shared/ui/button'
import { Input } from '@shared/ui/input'
import { editorBridge } from '@student/ide/monaco/editorBridge'
import { cn } from '@shared/lib/utils'
import { useWorkspaceStore } from '@student/store/workspaceStore'

export function EditorTabs() {
  const openFileIds = useWorkspaceStore((s) => s.openFileIds)
  const activeFileId = useWorkspaceStore((s) => s.activeFileId)

  return (
    <div className="flex h-9 shrink-0 items-stretch border-b border-border bg-surface">
      <div
        role="tablist"
        aria-label="Open files"
        className="flex min-w-0 flex-1 items-stretch overflow-x-auto overflow-y-hidden [scrollbar-width:none]"
      >
        {openFileIds.map((id) => (
          <EditorTab key={id} fileId={id} active={id === activeFileId} />
        ))}
      </div>
      <NewFileControl />
    </div>
  )
}

const EditorTab = memo(function EditorTab({ fileId, active }: { fileId: string; active: boolean }) {
  const file = useWorkspaceStore((s) => s.files[fileId])
  const dirty = useWorkspaceStore((s) => fileId in s.dirtyFileIds)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active])

  if (!file) return null

  const activate = () => {
    openFile(fileId)
    editorBridge.focus()
  }
  const onClose = (event: MouseEvent) => {
    event.stopPropagation()
    closeFile(fileId)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      activate()
    } else if (event.key === 'Delete') {
      closeFile(fileId)
    }
  }

  return (
    <div
      ref={ref}
      role="tab"
      tabIndex={0}
      aria-selected={active}
      title={file.id}
      onClick={activate}
      onKeyDown={onKeyDown}
      onAuxClick={(e) => e.button === 1 && onClose(e)}
      className={cn(
        'group relative flex h-full shrink-0 items-center gap-2 border-r border-border pr-1.5 pl-3 text-xs outline-none select-none',
        'focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset',
        active
          ? 'bg-background text-foreground before:absolute before:inset-x-0 before:top-0 before:h-px before:bg-primary after:absolute after:inset-x-0 after:-bottom-px after:h-px after:bg-background'
          : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
      )}
    >
      <LanguageBadge language={file.language} />
      <span className={cn('max-w-48 truncate', dirty && !active && 'italic')}>{file.name}</span>
      <button
        type="button"
        tabIndex={-1}
        aria-label={`Close ${file.name}`}
        onClick={onClose}
        className={cn(
          'relative flex size-5 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground',
          !active && !dirty && 'opacity-0 group-hover:opacity-100',
        )}
      >
        {dirty && (
          <span className="absolute size-2 rounded-full bg-foreground/70 group-hover:hidden" aria-label="Unsaved changes" />
        )}
        <X className={cn('size-3.5', dirty && 'hidden group-hover:block')} />
      </button>
    </div>
  )
})

function NewFileControl() {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

  const reset = () => {
    setEditing(false)
    setName('')
    setError(null)
  }

  const submit = () => {
    const result = createFile(name)
    if (result.ok) {
      reset()
      editorBridge.focus()
    } else {
      setError(result.error)
    }
  }

  if (!editing) {
    return (
      <div className="flex items-center border-l border-border px-1">
        <Hint label="New file">
          <Button variant="ghost" size="icon-sm" aria-label="New file" onClick={() => setEditing(true)}>
            <Plus />
          </Button>
        </Hint>
      </div>
    )
  }

  return (
    <div className="relative flex items-center border-l border-border px-1.5">
      <Input
        autoFocus
        value={name}
        placeholder="solution.cpp"
        aria-label="New file name"
        aria-invalid={error !== null}
        className="w-40 font-mono"
        onChange={(e) => {
          setName(e.target.value)
          setError(null)
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== 'Escape') return
          // Stop the key from reaching the editor after focus moves there.
          e.preventDefault()
          if (e.key === 'Enter') submit()
          else reset()
        }}
        onBlur={reset}
      />
      {error && (
        <div
          role="alert"
          className="absolute top-full right-1.5 z-50 mt-1 w-64 rounded-sm border border-destructive/60 bg-popover px-2 py-1.5 text-[11px] text-popover-foreground shadow-md"
        >
          {error}
        </div>
      )}
    </div>
  )
}
