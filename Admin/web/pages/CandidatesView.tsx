import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Eye,
  FileCode2,
  Flame,
  Search,
} from 'lucide-react'

import { Button } from '@shared/ui/button'
import { cn } from '@shared/lib/utils'
import { useAdminStore } from '@admin/store/adminStore'
import type { CandidateStatus } from '@shared/types/admin'

const STATUS_BADGES: Record<CandidateStatus, { bg: string; text: string; dot: string }> = {
  Completed: { bg: 'bg-emerald-500/10 border-emerald-500/20', text: 'text-emerald-500', dot: 'bg-emerald-500' },
  'In Progress': { bg: 'bg-blue-500/10 border-blue-500/20', text: 'text-blue-500', dot: 'bg-blue-500' },
}

export function CandidatesView() {
  const navigate = useNavigate()
  const candidates = useAdminStore((s) => s.candidates)
  const searchQuery = useAdminStore((s) => s.searchQuery)
  const setSearchQuery = useAdminStore((s) => s.setSearchQuery)
  const statusFilter = useAdminStore((s) => s.statusFilter)
  const setStatusFilter = useAdminStore((s) => s.setStatusFilter)
  const assessmentFilter = useAdminStore((s) => s.assessmentFilter)
  const setAssessmentFilter = useAdminStore((s) => s.setAssessmentFilter)
  const viewCandidate = useAdminStore((s) => s.viewCandidate)
  const openHeatmapForQuestion = useAdminStore((s) => s.openHeatmapForQuestion)

  // Unique assessment names for filter
  const assessmentOptions = useMemo(() => {
    return Array.from(new Set(candidates.flatMap((c) => c.assessmentName ?? [])))
  }, [candidates])

  // Filtered candidate list
  const filteredCandidates = useMemo(() => {
    return candidates.filter((c) => {
      const matchesSearch =
        c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.assessmentName ?? '').toLowerCase().includes(searchQuery.toLowerCase())

      const matchesStatus = statusFilter === 'all' || c.status === statusFilter
      const matchesAssessment = assessmentFilter === 'all' || c.assessmentName === assessmentFilter

      return matchesSearch && matchesStatus && matchesAssessment
    })
  }, [candidates, searchQuery, statusFilter, assessmentFilter])

  return (
    <div className="space-y-6 p-6">
      {/* Title & Description */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">All Candidates</h2>
          <p className="text-xs text-muted-foreground">
            Complete list of candidate records and their submissions.
          </p>
        </div>
        <div className="text-xs font-semibold text-muted-foreground">
          Showing {filteredCandidates.length} of {candidates.length} candidates
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 shadow-sm sm:flex-row sm:items-center">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by candidate name, email, or candidate ID…"
            className="h-8 w-full rounded-md border border-input bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground/60 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        {/* Assessment Filter */}
        <div className="flex items-center gap-2">
          <select
            value={assessmentFilter}
            onChange={(e) => setAssessmentFilter(e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">All Assessments</option>
            {assessmentOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="Completed">Completed</option>
            <option value="In Progress">In Progress</option>
          </select>
        </div>
      </div>

      {/* Candidates Table */}
      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 font-semibold text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Candidate Name</th>
                <th className="px-4 py-3">Email or Candidate ID</th>
                <th className="px-4 py-3">Assessment Name</th>
                <th className="px-4 py-3">Submissions</th>
                <th className="px-4 py-3">Submission Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredCandidates.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-muted-foreground">
                    No candidates found matching the selected search or filters.
                  </td>
                </tr>
              ) : (
                filteredCandidates.map((candidate) => {
                  const badge = STATUS_BADGES[candidate.status]
                  const recorded = candidate.questions.find((q) => q.hasActivity)

                  return (
                    <tr key={candidate.id} className="transition-colors hover:bg-muted/30">
                      <td className="px-4 py-3 font-medium text-foreground">
                        <div className="flex items-center gap-2.5">
                          <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                            {(candidate.name || 'Student')
                              .trim()
                              .split(/\s+/)
                              .filter(Boolean)
                              .map((n) => n[0])
                              .join('')
                              .toUpperCase() || 'S'}
                          </div>
                          <div className="font-semibold text-foreground">{candidate.name}</div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground font-mono text-[11.5px]">
                        <span className="rounded bg-secondary/80 px-1.5 py-0.5 text-[10.5px] font-semibold text-foreground">
                          {candidate.id}
                        </span>
                        <div className="mt-0.5 font-sans text-[11px] text-muted-foreground">
                          {candidate.email}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-foreground/90 font-medium">
                        {candidate.assessmentName ?? '—'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 text-muted-foreground">
                          <FileCode2 className="size-3.5 text-primary" />
                          <span>{candidate.questions.length} submitted</span>
                        </div>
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
                        <div className="flex items-center justify-end gap-1.5">
                          {recorded && (
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Generate or view the heatmap"
                              aria-label={`Heatmap for ${candidate.name}`}
                              onClick={() => {
                                openHeatmapForQuestion(candidate.id, recorded.id)
                                navigate('/admin/generate-heatmap')
                              }}
                              className="h-7 size-7 p-0 text-amber-500 hover:bg-amber-500/10 hover:text-amber-600"
                            >
                              <Flame className="size-3.5" />
                            </Button>
                          )}
                          <Button
                            variant="default"
                            size="sm"
                            onClick={() => {
                              viewCandidate(candidate.id)
                              navigate(`/admin/candidates/${candidate.id}`)
                            }}
                            className="h-7 gap-1 px-2.5 text-xs"
                          >
                            <Eye className="size-3" />
                            <span>View</span>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
