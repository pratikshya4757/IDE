import { useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Calendar,
  Clock,
  Code2,
  Eye,
  Flame,
  Mail,
} from 'lucide-react'

import { Button } from '@shared/ui/button'
import { LANGUAGES } from '@shared/config/languages'
import { cn } from '@shared/lib/utils'
import { formatDateTime, formatEventTime } from '@shared/lib/formatDate'
import { ActivityLog, TestStateBadge } from '@shared/tests/TestActivity'
import { useAdminStore } from '@admin/store/adminStore'
import type { CandidateStatus } from '@shared/types/admin'

const STATUS_BADGES: Record<CandidateStatus, { bg: string; text: string; dot: string }> = {
  Completed: { bg: 'bg-emerald-500/10 border-emerald-500/20', text: 'text-emerald-500', dot: 'bg-emerald-500' },
  'In Progress': { bg: 'bg-blue-500/10 border-blue-500/20', text: 'text-blue-500', dot: 'bg-blue-500' },
}

export function CandidateDetailsView() {
  const { id } = useParams<{ id?: string }>()
  const navigate = useNavigate()
  const candidate = useAdminStore((s) => s.getSelectedCandidate())
  const selectCandidate = useAdminStore((s) => s.selectCandidate)
  const openCodeModal = useAdminStore((s) => s.openCodeModal)
  const openHeatmapModal = useAdminStore((s) => s.openHeatmapModal)
  const heatmaps = useAdminStore((s) => s.heatmaps)

  useEffect(() => {
    if (id) {
      selectCandidate(id)
    }
  }, [id, selectCandidate])

  if (!candidate) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center text-xs text-muted-foreground">
        <p>No candidate selected.</p>
        <Button variant="outline" size="sm" onClick={() => navigate('/admin/candidates')} className="mt-3">
          Back to All Candidates
        </Button>
      </div>
    )
  }

  const badge = STATUS_BADGES[candidate.status]
  const initials = candidate.name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()

  return (
    <div className="space-y-6 p-6">
      {/* Back Button */}
      <div className="flex items-center justify-between">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/admin/candidates')}
          className="gap-1.5 text-xs text-muted-foreground hover:text-foreground -ml-2"
        >
          <ArrowLeft className="size-3.5" />
          <span>Back to All Candidates</span>
        </Button>

        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
            badge.bg,
            badge.text,
          )}
        >
          <span className={cn('size-1.5 rounded-full', badge.dot)} />
          {candidate.status}
        </span>
      </div>

      {/* Candidate Information Card */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-lg font-bold text-primary shadow-inner">
              {initials}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-foreground">{candidate.name}</h2>
                <span className="rounded bg-secondary px-2 py-0.5 font-mono text-[11px] font-semibold text-secondary-foreground">
                  {candidate.id}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground flex items-center gap-1.5">
                <Mail className="size-3" />
                <span>{candidate.email}</span>
              </p>
            </div>
          </div>

        </div>

        {/* Candidate Information Details Grid */}
        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-border pt-4 text-xs sm:grid-cols-3">
          <div>
            <span className="text-[11px] text-muted-foreground font-medium block">Assessment</span>
            <span className="mt-0.5 font-semibold text-foreground block">{candidate.assessmentName ?? '—'}</span>
          </div>

          <div>
            <span className="text-[11px] text-muted-foreground font-medium block flex items-center gap-1">
              <Clock className="size-3 text-muted-foreground" />
              <span>Assessment Duration</span>
            </span>
            <span className="mt-0.5 font-semibold text-foreground font-mono block">
              {candidate.assessmentDuration ?? '—'}
            </span>
          </div>

          <div>
            <span className="text-[11px] text-muted-foreground font-medium block flex items-center gap-1">
              <Calendar className="size-3 text-muted-foreground" />
              <span>Submission Time</span>
            </span>
            <span className="mt-0.5 font-semibold text-foreground block">{formatDateTime(candidate.submissionTime)}</span>
          </div>
        </div>
      </div>

      {/* Tests: live from the tests store, joined to this candidate by email */}
      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
        <div className="flex flex-col gap-1 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-bold text-foreground">Tests</h3>
            <p className="text-[11px] text-muted-foreground">
              Every answer, run and submission appears here as the candidate works.
            </p>
          </div>
          <div className="text-[11px] text-muted-foreground">{candidate.tests.length} taken</div>
        </div>
        {candidate.tests.length === 0 && (
          <p className="px-4 py-8 text-center text-xs text-muted-foreground">No tests started yet.</p>
        )}
        <div className="divide-y divide-border">
          {candidate.tests.map((test) => (
            <section key={test.attemptId} className="space-y-3 p-4" aria-label={test.title}>
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">{test.title}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {test.answered} of {test.questionCount} answered · started {formatDateTime(test.startedAt)} · last
                    activity {formatEventTime(test.lastActivityAt)}
                  </p>
                </div>
                <TestStateBadge test={test} />
                <Button variant="outline" size="sm" onClick={() => navigate(`/admin/test-results/${test.attemptId}`)}>
                  View answers
                </Button>
              </div>
              <ActivityLog events={test.events} limit={12} className="max-h-60 overflow-y-auto rounded-lg border border-border bg-muted/20 p-3" />
            </section>
          ))}
        </div>
      </div>

      {/* Submissions */}
      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
        <div className="border-b border-border p-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-bold text-foreground">Submissions</h3>
              <p className="text-[11px] text-muted-foreground">Inspect each submitted solution. Submissions are not graded.</p>
            </div>
            <div className="text-[11px] text-muted-foreground">{candidate.questions.length} submitted</div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 font-semibold text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Submission</th>
                <th className="px-4 py-3">Language</th>
                <th className="px-4 py-3">Submitted</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {candidate.questions.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                    No submissions yet.
                  </td>
                </tr>
              )}
              {candidate.questions.map((q) => {
                const langDef = Object.values(LANGUAGES).find((l) => l.id === q.language)
                const langLabel = langDef?.label ?? q.language.toUpperCase()

                return (
                  <tr key={q.id} className="transition-colors hover:bg-muted/30">
                    <td className="px-4 py-3 font-semibold text-foreground">
                      <div className="flex items-center gap-2">
                        <Code2 className="size-3.5 text-primary" />
                        <span>{q.title}</span>
                      </div>
                    </td>

                    <td className="px-4 py-3 font-mono text-[11px]">
                      <span className="rounded bg-secondary/80 px-2 py-0.5 font-medium text-secondary-foreground">
                        {langLabel}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-muted-foreground">{formatDateTime(q.submittedAt)}</td>

                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!q.hasActivity}
                        onClick={() => openHeatmapModal(candidate.id, q.id)}
                        title={q.hasActivity ? 'Generate or view the heatmap' : 'No activity was recorded for this submission'}
                        className="mr-2 h-7 gap-1 border-amber-500/30 text-[11px] text-amber-500 hover:bg-amber-500/10"
                      >
                        <Flame className="size-3" />
                        <span>{!q.hasActivity ? 'No activity recorded' : heatmaps[q.id] ? 'Show Heatmap' : 'Generate Heatmap'}</span>
                      </Button>
                      <Button
                        variant="default"
                        size="sm"
                        onClick={() => openCodeModal(candidate.id, q.id)}
                        className="h-7 gap-1 px-2.5 text-xs"
                      >
                        <Eye className="size-3" />
                        <span>View Code</span>
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
