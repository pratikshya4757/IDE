import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  FileCode2,
  Flame,
  Users,
} from 'lucide-react'

import { formatEventTime } from '@shared/lib/formatDate'
import { Button } from '@shared/ui/button'
import { cn } from '@shared/lib/utils'
import { useAdminStore } from '@admin/store/adminStore'
import type { CandidateStatus } from '@shared/types/admin'

const STATUS_BADGES: Record<CandidateStatus, { bg: string; text: string; dot: string }> = {
  Completed: { bg: 'bg-emerald-500/10 border-emerald-500/20', text: 'text-emerald-500', dot: 'bg-emerald-500' },
  'In Progress': { bg: 'bg-blue-500/10 border-blue-500/20', text: 'text-blue-500', dot: 'bg-blue-500' },
}

const FEED_SIZE = 15

export function DashboardView() {
  const navigate = useNavigate()
  const candidates = useAdminStore((s) => s.candidates)
  const setTab = useAdminStore((s) => s.setTab)
  const viewCandidate = useAdminStore((s) => s.viewCandidate)

  const totalCandidates = candidates.length
  const completedCount = candidates.filter((c) => c.status === 'Completed').length
  const totalSubmissions = candidates.reduce((acc, c) => acc + c.questions.length, 0)
  const testsInProgress = candidates.reduce((acc, c) => acc + c.tests.filter((t) => t.state === 'in_progress').length, 0)

  // Everything students have done in tests, newest first (refreshed live).
  const feed = candidates
    .flatMap((c) => c.tests.flatMap((t) => t.events.map((event) => ({ event, candidate: c, title: t.title }))))
    .sort((a, b) => b.event.at.localeCompare(a.event.at))
    .slice(0, FEED_SIZE)

  return (
    <div className="space-y-6 p-6">
      {/* Top Banner */}
      <div>
        <h2 className="text-xl font-bold tracking-tight text-foreground">Assessment Overview</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Monitor candidate progress, review submitted code and generate activity heatmaps.
        </p>
      </div>

      {/* KPI Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Total Candidates</span>
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Users className="size-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-foreground">{totalCandidates}</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Completed Assessments</span>
            <div className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-500">
              <CheckCircle2 className="size-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-foreground">{completedCount}</span>
            <span className="text-[11px] text-muted-foreground">of {totalCandidates} candidates</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Submissions</span>
            <div className="flex size-8 items-center justify-center rounded-lg bg-purple-500/10 text-purple-500">
              <FileCode2 className="size-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-foreground">{totalSubmissions}</span>
            <span className="text-[11px] text-muted-foreground">Code solutions stored</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Tests in Progress</span>
            <div className="flex size-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-500">
              <ClipboardList className="size-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-foreground">{testsInProgress}</span>
            <span className="text-[11px] text-muted-foreground">being taken now</span>
          </div>
        </div>
      </div>

      {/* Live test activity: every answer, run and submission as it happens */}
      <div className="rounded-xl border border-border bg-card shadow-sm">
        <div className="border-b border-border p-4">
          <h3 className="text-sm font-semibold text-foreground">Live Test Activity</h3>
          <p className="text-[11px] text-muted-foreground">
            What candidates are doing in their tests right now. Updates automatically.
          </p>
        </div>
        {feed.length === 0 ? (
          <p className="p-6 text-center text-xs text-muted-foreground">No test activity yet.</p>
        ) : (
          <ol className="divide-y divide-border">
            {feed.map(({ event, candidate, title }, i) => (
              <li key={`${candidate.id}-${event.at}-${i}`}>
                <button
                  type="button"
                  onClick={() => {
                    viewCandidate(candidate.id)
                    navigate(`/admin/candidates/${candidate.id}`)
                  }}
                  className="flex w-full items-start gap-3 px-4 py-2.5 text-left text-xs hover:bg-muted/40"
                >
                  <span className="w-40 shrink-0 truncate font-semibold text-foreground">{candidate.name}</span>
                  <span className="min-w-0 flex-1">
                    <span className="text-foreground">{event.detail}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">{title}</span>
                  </span>
                  <time dateTime={event.at} className="shrink-0 font-mono text-[11px] text-muted-foreground">
                    {formatEventTime(event.at)}
                  </time>
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>

      {/* Main Table: Candidates Overview */}
      <div className="rounded-xl border border-border bg-card shadow-sm">
        <div className="flex items-center justify-between border-b border-border p-4">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Recent Candidate Submissions</h3>
            <p className="text-[11px] text-muted-foreground">
              Review candidate information and submitted code
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setTab('candidates')
              navigate('/admin/candidates')
            }}
            className="h-8 gap-1.5 text-xs border-border"
          >
            <span>View All Candidates</span>
            <ArrowRight className="size-3.5" />
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 font-semibold text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Candidate</th>
                <th className="px-4 py-3">Candidate ID & Email</th>
                <th className="px-4 py-3">Assessment Name</th>
                <th className="px-4 py-3">Submissions</th>
                <th className="px-4 py-3">Submission Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {candidates.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    No candidates yet. They appear here after a submission.
                  </td>
                </tr>
              )}
              {candidates.map((candidate) => {
                const badge = STATUS_BADGES[candidate.status]
                const initials = candidate.name
                  .split(' ')
                  .map((n) => n[0])
                  .join('')
                  .toUpperCase()

                return (
                  <tr key={candidate.id} className="transition-colors hover:bg-muted/30">
                    <td className="px-4 py-3 font-medium text-foreground">
                      <div className="flex items-center gap-2.5">
                        <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                          {initials}
                        </div>
                        <span className="truncate">{candidate.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground font-mono text-[11.5px]">
                      <div>{candidate.id}</div>
                      <div className="text-[10.5px] font-sans text-muted-foreground/80">{candidate.email}</div>
                    </td>
                    <td className="px-4 py-3 text-foreground/90 font-medium">
                      {candidate.assessmentName ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      <span className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground font-mono">
                        {candidate.questions.length}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
                          badge.bg,
                          badge.text,
                        )}
                      >
                        <span className={cn('size-1.5 rounded-full', badge.dot)} />
                        {candidate.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="default"
                        size="sm"
                        onClick={() => {
                          viewCandidate(candidate.id)
                          navigate(`/admin/candidates/${candidate.id}`)
                        }}
                        className="h-7 gap-1 px-2.5 text-xs"
                      >
                        <span>View</span>
                        <ExternalLink className="size-3" />
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Nav Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div
          onClick={() => {
            setTab('coding-answers')
            navigate('/admin/coding-answers')
          }}
          className="group flex cursor-pointer items-center justify-between rounded-xl border border-border bg-card p-4 transition-all hover:border-primary/50 hover:shadow-sm"
        >
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-lg bg-blue-500/10 text-blue-500">
              <FileCode2 className="size-5" />
            </div>
            <div>
              <h4 className="text-xs font-semibold text-foreground group-hover:text-primary transition-colors">
                Read-Only Code Viewer
              </h4>
              <p className="text-[11px] text-muted-foreground">
                Inspect question-wise source code submitted by candidates
              </p>
            </div>
          </div>
          <ArrowRight className="size-4 text-muted-foreground group-hover:text-primary transition-colors" />
        </div>


        <div
          onClick={() => {
            setTab('generate-heatmap')
            navigate('/admin/generate-heatmap')
          }}
          className="group flex cursor-pointer items-center justify-between rounded-xl border border-border bg-card p-4 transition-all hover:border-primary/50 hover:shadow-sm"
        >
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-lg bg-amber-500/10 text-amber-500">
              <Flame className="size-5" />
            </div>
            <div>
              <h4 className="text-xs font-semibold text-foreground group-hover:text-primary transition-colors">
                Per-Submission Heatmap Generator
              </h4>
              <p className="text-[11px] text-muted-foreground">
                Line activity, cursor time matrix and timeline from recorded activity
              </p>
            </div>
          </div>
          <ArrowRight className="size-4 text-muted-foreground group-hover:text-primary transition-colors" />
        </div>
      </div>
    </div>
  )
}
