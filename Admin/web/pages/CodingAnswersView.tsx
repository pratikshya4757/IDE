import { useState } from 'react'
import {
  Check,
  Code2,
  Copy,
  Flame,
} from 'lucide-react'

import { Button } from '@shared/ui/button'
import { LANGUAGES } from '@shared/config/languages'
import { cn } from '@shared/lib/utils'
import { formatDateTime } from '@shared/lib/formatDate'
import { useAdminStore } from '@admin/store/adminStore'

export function CodingAnswersView() {
  const candidates = useAdminStore((s) => s.candidates)
  const selectedCandidateId = useAdminStore((s) => s.selectedCandidateId)
  const selectCandidate = useAdminStore((s) => s.selectCandidate)
  const selectedQuestionId = useAdminStore((s) => s.selectedQuestionId)
  const selectQuestion = useAdminStore((s) => s.selectQuestion)
  const openHeatmapModal = useAdminStore((s) => s.openHeatmapModal)
  const heatmaps = useAdminStore((s) => s.heatmaps)

  const [copied, setCopied] = useState(false)

  const candidate = candidates.find((c) => c.id === selectedCandidateId) ?? candidates[0]
  const question = candidate?.questions.find((q) => q.id === selectedQuestionId) ?? candidate?.questions[0]

  function handleCopy() {
    if (!question?.code) return
    void navigator.clipboard.writeText(question.code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (!candidate) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center text-xs text-muted-foreground">
        No submitted answers yet.
      </div>
    )
  }

  const langDef = Object.values(LANGUAGES).find((l) => l.id === question?.language)
  const langLabel = langDef?.label ?? question?.language.toUpperCase()
  const lines = (question?.code ?? '').split('\n')

  return (
    <div className="space-y-6 p-6">
      {/* View Header */}
      <div>
        <h2 className="text-xl font-bold tracking-tight text-foreground">Coding Answers</h2>
        <p className="text-xs text-muted-foreground">
          Submitted code in a read-only viewer.
        </p>
      </div>

      {/* Selectors Bar: Candidate & Question Selectors */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground">Candidate:</span>
          <select
            value={candidate.id}
            onChange={(e) => selectCandidate(e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs font-medium text-foreground focus:border-primary focus:outline-none"
          >
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.id})
              </option>
            ))}
          </select>
        </div>

        {/* Question Selector Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {candidate.questions.map((q) => (
            <button
              key={q.id}
              type="button"
              onClick={() => selectQuestion(q.id)}
              className={cn(
                'flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                selectedQuestionId === q.id
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
            >
              <span>{q.title}</span>
              <span className="text-[10px] font-mono opacity-70">({q.language})</span>
            </button>
          ))}
        </div>
      </div>

      {!question && (
        <p className="rounded-xl border border-border bg-card p-8 text-center text-xs text-muted-foreground">
          This candidate has no submissions.
        </p>
      )}

      {/* Code Viewer Container */}
      {question && (
      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
        {/* Code Viewer Meta Header */}
        <div className="flex flex-col gap-3 border-b border-border bg-muted/30 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Code2 className="size-4.5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-foreground">{question.title}</h3>
                <span className="rounded bg-secondary px-2 py-0.5 font-mono text-[11px] font-semibold text-secondary-foreground">
                  {langLabel}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-3 text-[11px] text-muted-foreground">
                <span>Candidate: <strong className="text-foreground">{candidate.name}</strong></span>
                <span>Submitted: {formatDateTime(question.submittedAt)}</span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            {question.hasActivity && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => openHeatmapModal(candidate.id, question.id)}
                className="h-8 gap-1.5 text-xs border-amber-500/30 text-amber-500 hover:bg-amber-500/10"
              >
                <Flame className="size-3.5" />
                <span>{heatmaps[question.id] ? 'Show Heatmap' : 'Generate Heatmap'}</span>
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={handleCopy}
              className="h-8 gap-1.5 text-xs border-border bg-background"
            >
              {copied ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
              <span>{copied ? 'Copied!' : 'Copy Code'}</span>
            </Button>
          </div>
        </div>

        {/* Read-Only Notice Bar */}
        <div className="flex items-center justify-between border-b border-border/80 bg-chrome px-4 py-1.5 text-[11px] text-muted-foreground font-mono select-none">
          <span>Read-Only Code Submission</span>
          <span>{lines.length} lines · UTF-8</span>
        </div>

        {/* Code Display Area */}
        <div className="max-h-[500px] overflow-auto bg-[#181818] p-4 font-mono text-[12.5px] leading-relaxed text-[#d4d4d4] select-text">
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
      </div>
      )}
    </div>
  )
}
