import { useNavigate } from 'react-router-dom'
import {
  ExternalLink,
  Flame,
  Loader2,
  X,
} from 'lucide-react'

import { QuestionHeatmapViewer } from '@admin/heatmap/QuestionHeatmapViewer'
import { Button } from '@shared/ui/button'
import { LANGUAGES } from '@shared/config/languages'
import { formatDateTime } from '@shared/lib/formatDate'
import { useAdminStore } from '@admin/store/adminStore'

export function HeatmapModal() {
  const navigate = useNavigate()
  const modal = useAdminStore((s) => s.heatmapModal)
  const closeModal = useAdminStore((s) => s.closeHeatmapModal)
  const candidates = useAdminStore((s) => s.candidates)
  const generateHeatmapForQuestion = useAdminStore((s) => s.generateHeatmapForQuestion)
  const selectCandidate = useAdminStore((s) => s.selectCandidate)
  const selectQuestion = useAdminStore((s) => s.selectQuestion)
  const heatmaps = useAdminStore((s) => s.heatmaps)
  const generatingId = useAdminStore((s) => s.generatingId)
  const heatmapError = useAdminStore((s) => s.heatmapError)

  const candidate = candidates.find((c) => c.id === modal.candidateId)
  const question = candidate?.questions.find((q) => q.id === modal.questionId)

  if (!modal.isOpen || !modal.candidateId || !modal.questionId) return null
  if (!candidate || !question) return null

  const langDef = Object.values(LANGUAGES).find((l) => l.id === question.language)
  const langLabel = langDef?.label ?? question.language.toUpperCase()
  const heatmapData = heatmaps[question.id]
  const isGenerating = generatingId === question.id
  const isGenerated = !!heatmapData
  const error = heatmapError?.questionId === question.id ? heatmapError.message : null

  function handleGenerate() {
    if (candidate && question) void generateHeatmapForQuestion(candidate.id, question.id)
  }

  function handleOpenFullPage() {
    if (!candidate || !question) return
    selectCandidate(candidate.id)
    selectQuestion(question.id)
    closeModal()
    navigate('/admin/generate-heatmap')
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col rounded-xl border border-border bg-card shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-border bg-chrome px-5 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-7 items-center justify-center rounded-md bg-amber-500/10 text-amber-500">
              <Flame className="size-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-foreground">
                  Heatmap: {question.title}
                </h3>
                <span className="rounded bg-secondary px-1.5 py-0.2 font-mono text-[10.5px] font-semibold text-secondary-foreground uppercase">
                  {langLabel}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleOpenFullPage}
              className="h-7 gap-1 px-2.5 text-[11px] border-border bg-background"
              title="Open in dedicated full page view"
            >
              <span>Full Page</span>
              <ExternalLink className="size-3" />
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

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!isGenerated && !isGenerating && (
            <div className="space-y-4">
              {/* Target Question Info */}
              <div className="rounded-lg border border-border bg-muted/30 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-foreground">{question.title}</h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Candidate: <strong>{candidate.name}</strong> · Submitted: <strong>{formatDateTime(question.submittedAt)}</strong>
                  </p>
                </div>
                <Button
                  variant="default"
                  onClick={handleGenerate}
                  disabled={!question.hasActivity}
                  className="gap-2 bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs px-4 h-8 shrink-0"
                >
                  <Flame className="size-3.5" />
                  <span>Generate Heatmap</span>
                </Button>
              </div>

              {/* Notice */}
              <div className="rounded-lg border border-dashed border-border p-6 text-center space-y-2">
                <Flame className="size-8 text-amber-500 mx-auto" />
                <h5 className="text-xs font-bold text-foreground">{question.hasActivity ? 'Heatmap Ready to Generate' : 'No activity recorded'}</h5>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  {question.hasActivity
                    ? 'Click generate to view line-wise coding activity, the cursor time matrix and the session timeline.'
                    : 'This submission was made without activity recording, so it has no heatmap.'}
                </p>
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}

          {isGenerating && (
            <div className="py-12 text-center space-y-3">
              <Loader2 className="size-8 animate-spin text-amber-500 mx-auto" />
              <h4 className="text-sm font-bold text-foreground">
                Loading recorded activity…
              </h4>
            </div>
          )}

          {isGenerated && !isGenerating && heatmapData && (
            <QuestionHeatmapViewer
              heatmapData={heatmapData}
              candidate={candidate}
              question={question}
              onRegenerate={handleGenerate}
            />
          )}
        </div>

        {/* Modal Footer */}
        <div className="border-t border-border bg-muted/20 p-3 px-5 flex items-center justify-between">
          <span className="text-[11px] text-muted-foreground italic">
            Built from activity recorded in the candidate's editor
          </span>
          <Button variant="secondary" size="sm" onClick={closeModal} className="h-7 text-xs px-3">
            Close
          </Button>
        </div>
      </div>
    </div>
  )
}
