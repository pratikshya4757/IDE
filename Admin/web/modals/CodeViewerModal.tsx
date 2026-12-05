import { useState } from 'react'
import { Check, Code2, Copy, Flame, X } from 'lucide-react'

import { Button } from '@shared/ui/button'
import { LANGUAGES } from '@shared/config/languages'
import { formatDateTime } from '@shared/lib/formatDate'
import { useAdminStore } from '@admin/store/adminStore'

export function CodeViewerModal() {
  const modal = useAdminStore((s) => s.codeViewerModal)
  const closeModal = useAdminStore((s) => s.closeCodeModal)
  const candidates = useAdminStore((s) => s.candidates)
  const openHeatmapModal = useAdminStore((s) => s.openHeatmapModal)
  const heatmaps = useAdminStore((s) => s.heatmaps)

  const [copied, setCopied] = useState(false)

  if (!modal.isOpen || !modal.candidateId || !modal.questionId) return null

  const candidate = candidates.find((c) => c.id === modal.candidateId)
  const question = candidate?.questions.find((q) => q.id === modal.questionId)

  if (!candidate || !question) return null

  const langDef = Object.values(LANGUAGES).find((l) => l.id === question.language)
  const langLabel = langDef?.label ?? question.language.toUpperCase()
  const lines = (question.code ?? '').split('\n')

  function handleCopy() {
    void navigator.clipboard.writeText(question?.code ?? '')
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col rounded-xl border border-border bg-card shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-border bg-chrome px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-7 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Code2 className="size-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-foreground">{question.title}</h3>
                <span className="rounded bg-secondary px-1.5 py-0.2 font-mono text-[10.5px] font-semibold text-secondary-foreground">
                  {langLabel}
                </span>
                <span className="text-[11px] text-muted-foreground">· Candidate: <strong>{candidate.name}</strong> ({candidate.id})</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {question.hasActivity && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  closeModal()
                  openHeatmapModal(candidate.id, question.id)
                }}
                className="h-7 gap-1 text-[11px] border-amber-500/30 text-amber-500 hover:bg-amber-500/10"
              >
                <Flame className="size-3" />
                <span>{heatmaps[question.id] ? 'Show Heatmap' : 'Generate Heatmap'}</span>
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={handleCopy}
              className="h-7 gap-1 text-[11px] border-border bg-background"
            >
              {copied ? <Check className="size-3 text-emerald-500" /> : <Copy className="size-3" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </Button>

            <button
              type="button"
              onClick={closeModal}
              className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Read-Only Status Bar */}
        <div className="flex items-center justify-between border-b border-border/80 bg-muted/40 px-4 py-1.5 text-[11px] text-muted-foreground font-mono select-none">
          <span>Read-only Code Viewer · Question ID: {question.id}</span>
          <span>{lines.length} lines</span>
        </div>

        {/* Code Content */}
        <div className="max-h-[58vh] flex-1 overflow-auto bg-[#181818] p-4 font-mono text-[12.5px] leading-relaxed text-[#d4d4d4] select-text">
          <div className="table w-full">
            {lines.map((lineText, idx) => (
              <div key={idx} className="table-row hover:bg-white/[0.04]">
                <span className="table-cell select-none pr-4 text-right text-[11px] text-[#6e7681]">
                  {idx + 1}
                </span>
                <span className="table-cell whitespace-pre">{lineText || '\n'}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-border bg-muted/20 p-3 px-4 flex items-center justify-between text-xs text-muted-foreground">
          <span>Submitted: {formatDateTime(question.submittedAt)}</span>

          <Button variant="secondary" size="sm" onClick={closeModal} className="h-7 text-xs">
            Close
          </Button>
        </div>
      </div>
    </div>
  )
}
