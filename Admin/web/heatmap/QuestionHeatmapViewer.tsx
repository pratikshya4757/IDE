import { useState } from 'react'
import {
  BarChart2,
  CheckCircle2,
  Clock,
  Code2,
  Flame,
  LayoutGrid,
  RotateCcw,
} from 'lucide-react'

import { LineActivityHeatmap } from '@admin/heatmap/LineActivityHeatmap'
import { MatrixHeatmap } from '@admin/heatmap/MatrixHeatmap'
import { SessionActivityTimeline } from '@admin/heatmap/SessionActivityTimeline'
import { Button } from '@shared/ui/button'
import { cn } from '@shared/lib/utils'
import type { Candidate, QuestionAnswer, QuestionHeatmapData } from '@shared/types/admin'

interface Props {
  heatmapData: QuestionHeatmapData
  candidate: Candidate
  question: QuestionAnswer
  onRegenerate?: () => void
}

type HeatmapTab = 'all' | 'cursor' | 'lines' | 'timeline'

export function QuestionHeatmapViewer({
  heatmapData,
  candidate,
  question,
  onRegenerate,
}: Props) {
  const [activeTab, setActiveTab] = useState<HeatmapTab>('all')

  return (
    <div className="space-y-6">
      {/* Top Telemetry Executive Header */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex size-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-500">
                <Flame className="size-4.5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-foreground">
                    {question.title} · Activity Heatmap
                  </h3>
                  <span className="rounded bg-secondary px-2 py-0.5 text-[11px] font-mono font-semibold uppercase text-secondary-foreground">
                    {question.language}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-500">
                    <CheckCircle2 className="size-3" />
                    Heatmap Generated
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Candidate: <strong>{candidate.name}</strong> ({candidate.id}) · Assessment: {candidate.assessmentName ?? '—'} · File open: {heatmapData.sessionDurationMinutes} min
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onRegenerate && (
              <Button
                variant="outline"
                size="sm"
                onClick={onRegenerate}
                className="h-8 gap-1.5 text-xs border-border"
              >
                <RotateCcw className="size-3.5" />
                <span>Regenerate Heatmap</span>
              </Button>
            )}
          </div>
        </div>

        {/* 4 KPI Highlight Tiles */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
          <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
            <span className="text-[10.5px] uppercase font-bold tracking-wider text-muted-foreground block">
              Total Cursor Visits
            </span>
            <span className="mt-1 text-xl font-bold font-mono text-emerald-500 block">
              {heatmapData.summary.totalCursorVisits} visits
            </span>
            <span className="text-[10.5px] text-muted-foreground mt-0.5 block">
              Across {heatmapData.sessionDurationMinutes} min session
            </span>
          </div>

          <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
            <span className="text-[10.5px] uppercase font-bold tracking-wider text-muted-foreground block">
              Most Time Spent On
            </span>
            <span className="mt-1 text-xl font-bold font-mono text-primary block">
              {heatmapData.summary.mostTimeLine}
            </span>
            <span className="text-[10.5px] text-muted-foreground mt-0.5 block">
              Longest total cursor time
            </span>
          </div>

          <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
            <span className="text-[10.5px] uppercase font-bold tracking-wider text-muted-foreground block">
              High Activity Lines
            </span>
            <span className="mt-1 text-xl font-bold font-mono text-red-400 block">
              {heatmapData.summary.highActivityLinesCount} lines (Red)
            </span>
            <span className="text-[10.5px] text-muted-foreground mt-0.5 block">
              Compared with the busiest line
            </span>
          </div>

          <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
            <span className="text-[10.5px] uppercase font-bold tracking-wider text-muted-foreground block">
              Total Keystrokes
            </span>
            <span className="mt-1 text-xl font-bold font-mono text-foreground block">
              {heatmapData.summary.totalKeystrokes.toLocaleString()} events
            </span>
            <span className="text-[10.5px] text-muted-foreground mt-0.5 block">
              {heatmapData.summary.activeTime} active · {heatmapData.summary.pastes} pasted · left page {heatmapData.summary.timesAway}×
            </span>
          </div>
        </div>

        {/* View Selection Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
          <div className="flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 p-1 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition-colors',
                activeTab === 'all'
                  ? 'bg-primary text-primary-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <BarChart2 className="size-3.5" />
              <span>All 3 Heatmaps</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('lines')}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition-colors',
                activeTab === 'lines'
                  ? 'bg-primary text-primary-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Code2 className="size-3.5" />
              <span>A. Line-Wise Coding Activity</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('cursor')}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition-colors',
                activeTab === 'cursor'
                  ? 'bg-primary text-primary-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <LayoutGrid className="size-3.5" />
              <span>B. Cursor Time Matrix</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('timeline')}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition-colors',
                activeTab === 'timeline'
                  ? 'bg-primary text-primary-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Clock className="size-3.5" />
              <span>C. Session Timeline</span>
            </button>
          </div>

          <div className="text-[11px] text-muted-foreground font-mono">
            Submission ID: <strong>{question.id}</strong>
          </div>
        </div>
      </div>

      {/* Render Selected View */}
      {activeTab === 'all' && (
        <div className="space-y-6">
          {/* Section B: Cursor Time Matrix */}
          <MatrixHeatmap data={heatmapData.matrix} questionTitle={question.title} />

          {/* Section A: Line-Wise Coding Activity */}
          <LineActivityHeatmap
            lines={heatmapData.lineActivity}
            language={question.language}
          />

          {/* Section C: Session Activity Timeline */}
          <SessionActivityTimeline
            timeline={heatmapData.timeline}
            sessionDurationMinutes={heatmapData.sessionDurationMinutes}
          />
        </div>
      )}

      {activeTab === 'lines' && (
        <LineActivityHeatmap
          lines={heatmapData.lineActivity}
          language={question.language}
        />
      )}

      {activeTab === 'cursor' && (
        <MatrixHeatmap data={heatmapData.matrix} questionTitle={question.title} />
      )}

      {activeTab === 'timeline' && (
        <SessionActivityTimeline
          timeline={heatmapData.timeline}
          sessionDurationMinutes={heatmapData.sessionDurationMinutes}
        />
      )}
    </div>
  )
}
