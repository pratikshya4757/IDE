import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Ban, CornerDownLeft, Loader2, Play, Terminal as TerminalIcon, Trash2 } from 'lucide-react'

import { cn } from '@shared/lib/utils'
import {
  useTerminalStore,
  type TerminalLine,
  type TerminalLineType,
} from '@student/store/terminalStore'
import { selectActiveFile, useWorkspaceStore } from '@student/store/workspaceStore'

const LINE_STYLES: Record<TerminalLineType, string> = {
  command: 'text-emerald-400 font-semibold',
  input: 'text-cyan-300 font-medium',
  stdout: 'text-foreground/90 whitespace-pre-wrap break-words',
  stderr: 'text-rose-400 whitespace-pre-wrap break-words',
  info: 'text-amber-300/90 italic select-none text-[12px]',
  system: 'text-muted-foreground/80 select-none text-[11.5px]',
}

export function TerminalView() {
  const lines = useTerminalStore((s) => s.lines)
  const status = useTerminalStore((s) => s.status)
  const clear = useTerminalStore((s) => s.clear)
  const cancel = useTerminalStore((s) => s.cancel)
  const submitInput = useTerminalStore((s) => s.submitInput)
  const runActiveFile = useTerminalStore((s) => s.runActiveFileInTerminal)
  const activeFile = useWorkspaceStore(selectActiveFile)

  const [inputValue, setInputValue] = useState('')
  const [shellCommand, setShellCommand] = useState('')
  const [commandHistory, setCommandHistory] = useState<string[]>([])
  const [historyIndex, setHistoryIndex] = useState<number>(-1)

  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const shellInputRef = useRef<HTMLInputElement>(null)

  // Auto-scroll on new output or state change
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [lines, status])

  // Focus input when waiting for input
  useEffect(() => {
    if (status === 'waiting_input') {
      inputRef.current?.focus()
    } else if (status === 'idle') {
      shellInputRef.current?.focus()
    }
  }, [status])

  function handleContainerClick() {
    if (status === 'waiting_input') {
      inputRef.current?.focus()
    } else if (status === 'idle') {
      shellInputRef.current?.focus()
    }
  }

  function handleInputKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'c' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      cancel()
      setInputValue('')
      return
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      const text = inputValue
      setInputValue('')
      void submitInput(text)
    }
  }

  function handleShellKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'c' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      setShellCommand('')
      return
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (commandHistory.length === 0) return
      const nextIndex = historyIndex === -1 ? commandHistory.length - 1 : Math.max(0, historyIndex - 1)
      setHistoryIndex(nextIndex)
      setShellCommand(commandHistory[nextIndex] ?? '')
      return
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (historyIndex === -1) return
      const nextIndex = historyIndex + 1
      if (nextIndex >= commandHistory.length) {
        setHistoryIndex(-1)
        setShellCommand('')
      } else {
        setHistoryIndex(nextIndex)
        setShellCommand(commandHistory[nextIndex] ?? '')
      }
      return
    }

    if (e.key === 'Enter') {
      e.preventDefault()
      const cmd = shellCommand.trim()
      setShellCommand('')
      setHistoryIndex(-1)

      if (cmd) {
        setCommandHistory((prev) => [...prev, cmd])
      }

      if (!cmd) {
        useTerminalStore.getState().appendLine('command', 'workspace $')
        return
      }

      if (cmd === 'clear' || cmd === 'cls') {
        clear()
        return
      }

      if (cmd === 'run') {
        void runActiveFile()
        return
      }

      if (cmd === 'help') {
        useTerminalStore.getState().appendLine('command', `workspace $ ${cmd}`)
        useTerminalStore.getState().appendLine(
          'system',
          'Available commands:\n  run   - Execute active file\n  clear - Clear terminal screen\n  help  - Show this help message',
        )
        return
      }

      // Check if user typed language command e.g. "python main.py" or "java Main.java"
      if (activeFile && (cmd.startsWith('python') || cmd.startsWith('java') || cmd.startsWith('node') || cmd.startsWith('gcc') || cmd.startsWith('g++'))) {
        void runActiveFile()
        return
      }

      useTerminalStore.getState().appendLine('command', `workspace $ ${cmd}`)
      useTerminalStore.getState().appendLine('stderr', `bash: ${cmd}: command not found. Type 'run' to execute your code.`)
    }
  }

  return (
    <div
      onClick={handleContainerClick}
      className="flex h-full flex-col bg-background font-mono text-[12.5px] leading-relaxed cursor-text select-text"
      role="region"
      aria-label="Integrated Terminal"
    >
      {/* Terminal Toolbar */}
      <div className="flex h-7 shrink-0 items-center justify-between border-b border-border/80 bg-chrome/40 px-3 text-[11px] text-muted-foreground select-none">
        <div className="flex items-center gap-2">
          <TerminalIcon className="size-3.5 text-primary" />
          <span className="font-semibold text-foreground/80">workspace:bash</span>
          {status === 'waiting_input' && (
            <span className="flex items-center gap-1.5 rounded-full bg-cyan-500/15 px-2 py-0.5 text-[10px] font-medium text-cyan-400">
              <span className="size-1.5 animate-pulse rounded-full bg-cyan-400" />
              Waiting for input
            </span>
          )}
          {status === 'running' && (
            <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-400">
              <Loader2 className="size-2.5 animate-spin text-emerald-400" />
              Running
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {status !== 'idle' && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                cancel()
              }}
              title="Stop execution (Ctrl+C)"
              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] hover:bg-destructive/15 hover:text-destructive"
            >
              <Ban className="size-3" />
              <span>Cancel</span>
            </button>
          )}
          {status === 'idle' && activeFile && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                void runActiveFile()
              }}
              title="Run code (Ctrl+Enter)"
              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] hover:bg-accent hover:text-foreground"
            >
              <Play className="size-3 text-emerald-400 fill-emerald-400" />
              <span>Run</span>
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              clear()
            }}
            title="Clear Terminal"
            className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] hover:bg-accent hover:text-foreground"
          >
            <Trash2 className="size-3" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Terminal Screen & Stream */}
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto p-3 space-y-1">
        {lines.map((line) => (
          <TerminalLineRow key={line.id} line={line} />
        ))}

        {/* State: Waiting for input from program (Scanner / cin / input) */}
        {status === 'waiting_input' && (
          <div className="mt-2 rounded-md border border-cyan-500/30 bg-cyan-950/20 p-2.5">
            <div className="flex items-center justify-between text-[11px] text-cyan-300/90 mb-1.5 select-none">
              <span>Program is waiting for input:</span>
              <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                Press <kbd className="rounded bg-background/80 px-1 py-0.5 border border-border">Enter</kbd> to run <CornerDownLeft className="size-2.5 inline" />
              </span>
            </div>
            <div className="flex items-start gap-2">
              <span className="text-cyan-400 select-none font-bold text-[13px] pt-0.5">&gt;</span>
              <textarea
                ref={inputRef}
                rows={Math.max(1, Math.min(6, inputValue.split('\n').length))}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="Type input here (e.g. 4 or 20 70 40 5) and press Enter…"
                className="w-full resize-none bg-transparent p-0 font-mono text-[13px] text-cyan-200 outline-none border-0 focus:ring-0 placeholder:text-cyan-500/40"
                autoFocus
              />
            </div>
          </div>
        )}

        {/* State: Running */}
        {status === 'running' && (
          <div className="flex items-center gap-2 py-1 text-muted-foreground select-none">
            <Loader2 className="size-3 animate-spin text-emerald-400" />
            <span className="text-xs">Executing…</span>
          </div>
        )}

        {/* State: Idle Interactive Prompt */}
        {status === 'idle' && (
          <div className="flex items-center gap-2 pt-0.5">
            <span className="text-emerald-400 select-none font-semibold">workspace $</span>
            <input
              ref={shellInputRef}
              type="text"
              value={shellCommand}
              onChange={(e) => setShellCommand(e.target.value)}
              onKeyDown={handleShellKeyDown}
              placeholder="Type 'run' or press Ctrl+Enter to execute"
              className="flex-1 bg-transparent p-0 font-mono text-[12.5px] text-foreground outline-none border-0 focus:ring-0 placeholder:text-muted-foreground/35"
              autoFocus
            />
          </div>
        )}
      </div>
    </div>
  )
}

function TerminalLineRow({ line }: { line: TerminalLine }) {
  return (
    <div className={cn('min-w-0', LINE_STYLES[line.type])}>
      {line.text}
    </div>
  )
}
