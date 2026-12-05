import { useState } from 'react'
import { Clock, Edit3, Eye, Flame } from 'lucide-react'

import { cn } from '@shared/lib/utils'
import type { LineActivityTelemetry } from '@shared/types/admin'

interface Props {
  lines: LineActivityTelemetry[]
  language: string
}

export function LineActivityHeatmap({ lines, language }: Props) {
  const [filter, setFilter] = useState<'all' | 'high' | 'medium-high'>('all')
  const [activeLine, setActiveLine] = useState<LineActivityTelemetry | null>(null)

  const filteredLines = lines.filter((line) => {
    if (filter === 'high') return line.activityLevel === 'high'
    if (filter === 'medium-high') return line.activityLevel === 'high' || line.activityLevel === 'medium'
    return true
  })

  const highCount = lines.filter((l) => l.activityLevel === 'high').length
  const mediumCount = lines.filter((l) => l.activityLevel === 'medium').length
  const lowCount = lines.filter((l) => l.activityLevel === 'low').length

  return (
    <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
      {/* Header & Controls */}
      <div className="flex flex-col gap-3 border-b border-border bg-muted/20 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex size-6 items-center justify-center rounded-md bg-red-500/10 text-red-500">
              <Flame className="size-3.5" />
            </span>
            <h4 className="text-sm font-bold text-foreground">A. Line-Wise Coding Activity</h4>
            <span className="rounded bg-secondary px-2 py-0.5 text-[10.5px] font-mono text-secondary-foreground uppercase">
              {language}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Time spent, edits and cursor visits per line, compared with the busiest line.
          </p>
        </div>

        {/* Legend & Filter Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Legend */}
          <div className="flex items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px]">
            <span className="font-semibold text-muted-foreground mr-1">Activity:</span>
            <span className="inline-flex items-center gap-1 text-emerald-500 font-medium">
              <span className="size-2 rounded-full bg-emerald-500" />
              Low ({lowCount})
            </span>
            <span className="text-muted-foreground/40">·</span>
            <span className="inline-flex items-center gap-1 text-amber-500 font-medium">
              <span className="size-2 rounded-full bg-amber-500" />
              Medium ({mediumCount})
            </span>
            <span className="text-muted-foreground/40">·</span>
            <span className="inline-flex items-center gap-1 text-red-500 font-medium">
              <span className="size-2 rounded-full bg-red-500" />
              High ({highCount})
            </span>
          </div>

          {/* Quick Filter */}
          <div className="flex items-center gap-1 rounded-lg border border-border bg-background p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={cn(
                'rounded px-2 py-0.5 text-[11px] font-medium transition-colors',
                filter === 'all'
                  ? 'bg-primary text-primary-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              All ({lines.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('high')}
              className={cn(
                'rounded px-2 py-0.5 text-[11px] font-medium transition-colors',
                filter === 'high'
                  ? 'bg-red-500 text-white shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              High Only ({highCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter('medium-high')}
              className={cn(
                'rounded px-2 py-0.5 text-[11px] font-medium transition-colors',
                filter === 'medium-high'
                  ? 'bg-amber-500 text-white shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Active ({highCount + mediumCount})
            </button>
          </div>
        </div>
      </div>

      {/* Code Table with Color-Coded Activity Gutter */}
      <div className="overflow-x-auto bg-[#181a1f] text-slate-200 font-mono text-[12px] leading-relaxed max-h-[520px]">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-[#2d3139] bg-[#14161a] text-[11px] text-muted-foreground font-sans font-semibold">
              <th className="w-12 px-2 py-2 text-center">Line</th>
              <th className="w-20 px-2 py-2 text-center">Activity</th>
              <th className="px-3 py-2 text-left">Source Code</th>
              <th className="w-24 px-3 py-2 text-right">Time Spent</th>
              <th className="w-20 px-3 py-2 text-right">Edits</th>
              <th className="w-20 px-3 py-2 text-right">Visits</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#22262e]">
            {filteredLines.map((line) => {
              const isHigh = line.activityLevel === 'high'
              const isMedium = line.activityLevel === 'medium'
              const isLow = line.activityLevel === 'low'

              return (
                <tr
                  key={line.lineNumber}
                  onMouseEnter={() => setActiveLine(line)}
                  className={cn(
                    'group transition-colors',
                    isHigh && 'bg-red-500/12 hover:bg-red-500/20',
                    isMedium && 'bg-amber-500/10 hover:bg-amber-500/16',
                    isLow && 'bg-emerald-500/5 hover:bg-emerald-500/10',
                  )}
                >
                  {/* Line Number */}
                  <td className="select-none px-2 py-1 text-center font-mono text-[11px] text-[#5c6370]">
                    {line.lineNumber}
                  </td>

                  {/* Activity Indicator Gutter */}
                  <td className="px-2 py-1 text-center font-sans">
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9.5px] font-bold tracking-wider uppercase',
                        isHigh && 'bg-red-500/25 text-red-400 border border-red-500/40',
                        isMedium && 'bg-amber-500/25 text-amber-300 border border-amber-500/40',
                        isLow && 'bg-emerald-500/25 text-emerald-400 border border-emerald-500/40',
                      )}
                    >
                      <span
                        className={cn(
                          'size-1.5 rounded-full',
                          isHigh && 'bg-red-400 animate-pulse',
                          isMedium && 'bg-amber-400',
                          isLow && 'bg-emerald-400',
                        )}
                      />
                      {line.activityLevel}
                    </span>
                  </td>

                  {/* Code Line Text */}
                  <td className="px-3 py-1 font-mono whitespace-pre text-slate-200">
                    {line.code || ' '}
                  </td>

                  {/* Time Spent */}
                  <td className="px-3 py-1 text-right text-[11px] font-mono text-[#8a909b]">
                    {line.timeSpentFormatted}
                  </td>

                  {/* Edits Count */}
                  <td className="px-3 py-1 text-right text-[11px] font-mono text-[#8a909b]">
                    <span
                      className={cn(
                        isHigh && 'font-bold text-red-400',
                        isMedium && 'text-amber-300',
                        isLow && 'text-emerald-400',
                      )}
                    >
                      {line.editsCount}
                    </span>
                  </td>

                  {/* Cursor Visits Count */}
                  <td className="px-3 py-1 text-right text-[11px] font-mono text-[#8a909b]">
                    {line.visitsCount}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Line Telemetry Tooltip Inspector Bar */}
      {activeLine && (
        <div className="flex flex-wrap items-center justify-between border-t border-border bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-foreground">Line {activeLine.lineNumber}:</span>
            <span className="truncate max-w-sm font-mono text-[11.5px] text-foreground/80">
              {activeLine.code.trim() || '(blank line)'}
            </span>
          </div>

          <div className="flex items-center gap-4 text-[11px]">
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3 text-primary" />
              Time: <strong>{activeLine.timeSpentFormatted}</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <Edit3 className="size-3 text-amber-500" />
              Edits: <strong>{activeLine.editsCount}</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <Eye className="size-3 text-emerald-500" />
              Visits: <strong>{activeLine.visitsCount}</strong>
            </span>
            <span
              className={cn(
                'rounded px-2 py-0.5 font-bold uppercase text-[10px]',
                activeLine.activityLevel === 'high' && 'bg-red-500/20 text-red-400',
                activeLine.activityLevel === 'medium' && 'bg-amber-500/20 text-amber-300',
                activeLine.activityLevel === 'low' && 'bg-emerald-500/20 text-emerald-400',
              )}
            >
              {activeLine.activityLevel} Activity
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
