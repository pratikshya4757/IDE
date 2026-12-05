import { Clock, Flame, TrendingDown, TrendingUp } from 'lucide-react'

import { cn } from '@shared/lib/utils'
import type { SessionTimelineInterval } from '@shared/types/admin'

interface Props {
  timeline: SessionTimelineInterval[]
  sessionDurationMinutes: number
}

export function SessionActivityTimeline({ timeline, sessionDurationMinutes }: Props) {
  const ACTIVITY_STYLES = {
    High: {
      badge: 'bg-red-500/15 text-red-400 border-red-500/30',
      bar: 'bg-red-500',
      dot: 'bg-red-500',
      icon: Flame,
    },
    Medium: {
      badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      bar: 'bg-amber-500',
      dot: 'bg-amber-500',
      icon: TrendingUp,
    },
    Low: {
      badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      bar: 'bg-emerald-500',
      dot: 'bg-emerald-500',
      icon: TrendingDown,
    },
    Idle: {
      badge: 'bg-muted text-muted-foreground border-border',
      bar: 'bg-muted-foreground/30',
      dot: 'bg-muted-foreground',
      icon: Clock,
    },
  }

  return (
    <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-border bg-muted/20 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex size-6 items-center justify-center rounded-md bg-blue-500/10 text-blue-500">
              <Clock className="size-3.5" />
            </span>
            <h4 className="text-sm font-bold text-foreground">C. Session Activity Timeline</h4>
            <span className="rounded-full bg-blue-500/10 border border-blue-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-blue-500">
              Chronological Flow
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Active time and events in each window of the {sessionDurationMinutes} minutes the file was open.
          </p>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-1 text-xs">
          <span className="font-semibold text-muted-foreground">Cadence:</span>
          <span className="inline-flex items-center gap-1 text-red-500 font-semibold text-[11px]">
            <span className="size-2 rounded-full bg-red-500" />
            High
          </span>
          <span className="text-muted-foreground/40">·</span>
          <span className="inline-flex items-center gap-1 text-amber-500 font-semibold text-[11px]">
            <span className="size-2 rounded-full bg-amber-500" />
            Medium
          </span>
          <span className="text-muted-foreground/40">·</span>
          <span className="inline-flex items-center gap-1 text-emerald-500 font-semibold text-[11px]">
            <span className="size-2 rounded-full bg-emerald-500" />
            Low
          </span>
        </div>
      </div>

      {/* Visual Activity Wave Bar Graph */}
      <div className="p-5 border-b border-border bg-muted/10">
        <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground mb-2">
          <span>Activity Density Waveform</span>
          <span>Height = share of the window spent active</span>
        </div>

        <div className="flex gap-2 h-24 items-end overflow-x-auto rounded-lg border border-border bg-[#15171c] p-3">
          {timeline.map((step) => {
            const style = ACTIVITY_STYLES[step.activityLevel]
            return (
              <div key={step.timeRange} className="group relative flex min-w-14 flex-1 flex-col items-center h-full justify-end">
                {/* Tooltip on hover */}
                <div className="pointer-events-none absolute -top-12 z-20 hidden rounded-md bg-black/90 px-2 py-1 text-[10px] text-white whitespace-nowrap shadow-md group-hover:block border border-border">
                  <span className="font-semibold">{step.timeRange}</span>: {step.activityLevel} Activity ({step.activityPercentage}%)
                </div>

                {/* The bar */}
                <div
                  style={{ height: `${step.activityPercentage}%` }}
                  className={cn(
                    'w-full max-w-[48px] rounded-t-md transition-all duration-200 group-hover:opacity-90',
                    style.bar,
                  )}
                />

                {/* Time range label */}
                <span className="mt-1 font-mono text-[10px] text-[#8a909b] truncate">
                  {step.timeRange}
                </span>
              </div>
            )
          })}
        </div>
      </div>

      {/* Chronological Step List */}
      <div className="p-5 space-y-3">
        <h5 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Interval Breakdown
        </h5>

        <div className="space-y-2.5">
          {timeline.map((step, idx) => {
            const style = ACTIVITY_STYLES[step.activityLevel]
            const Icon = style.icon

            return (
              <div
                key={step.timeRange}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border bg-card p-3 transition-colors hover:border-primary/40 hover:bg-muted/20"
              >
                {/* Time & Activity Badge */}
                <div className="flex items-center gap-3">
                  <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted font-mono text-xs font-bold text-foreground">
                    #{idx + 1}
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-foreground">
                        {step.timeRange}
                      </span>
                      <span className="text-[11px] font-mono text-muted-foreground">
                        ({step.minuteRange})
                      </span>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold tracking-wide uppercase',
                          style.badge,
                        )}
                      >
                        <Icon className="size-3" />
                        {step.activityLevel} Activity
                      </span>
                    </div>

                    <p className="mt-1 text-xs text-foreground/90 font-medium">
                      {step.description}
                    </p>
                    {step.keyAction && (
                      <p className="text-[11.5px] text-muted-foreground mt-0.5">
                        ↳ <span className="font-mono text-primary/90">{step.keyAction}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Telemetry metrics for this window */}
                <div className="flex items-center gap-4 text-[11px] font-mono text-muted-foreground pl-10 sm:pl-0">
                  <div className="text-right">
                    <span className="text-foreground font-semibold block">{step.keystrokes}</span>
                    <span className="text-[10px] text-muted-foreground">keystrokes</span>
                  </div>
                  <div className="text-right">
                    <span className="text-amber-500 font-semibold block">{step.edits}</span>
                    <span className="text-[10px] text-muted-foreground">edits</span>
                  </div>
                  <div className="text-right">
                    <span className="text-emerald-500 font-semibold block">{step.cursorMoves}</span>
                    <span className="text-[10px] text-muted-foreground">cursor moves</span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
