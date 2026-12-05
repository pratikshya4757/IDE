import { Fragment, useState } from 'react'
import { Grid3x3 } from 'lucide-react'

import { formatSeconds } from '@admin/data/heatmapTelemetry'
import type { MatrixHeatmapData } from '@shared/types/admin'

import { colorFor, SCALE } from '@admin/heatmap/heatmapColors'

const PAPER = '#fbf3e7'
const INK = '#4a4038'

interface Props {
  data: MatrixHeatmapData
  questionTitle: string
}

/** Rows are lines of code, columns are time, colour is how long the cursor was there. */
export function MatrixHeatmap({ data, questionTitle }: Props) {
  const [hovered, setHovered] = useState<string | null>(null)
  const { metric, intervals, rows, max, peak, untimedSeconds } = data

  const show = (value: number) => (metric === 'seconds' ? formatSeconds(value) : `${value} events`)
  // Few lines get tall rows; long files get thin ones and scroll.
  const rowHeight = Math.max(18, Math.min(56, Math.floor(380 / rows.length)))

  return (
    <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
      <div className="border-b border-border bg-muted/20 p-4">
        <div className="flex items-center gap-2">
          <span className="flex size-6 items-center justify-center rounded-md bg-red-500/10 text-red-500">
            <Grid3x3 className="size-3.5" />
          </span>
          <h4 className="text-sm font-bold text-foreground">B. Cursor Time Matrix</h4>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {questionTitle} · Each row is a line of code, each column a stretch of time.{' '}
          {metric === 'seconds'
            ? 'The darker the cell, the longer the cursor was on that line then.'
            : 'The darker the cell, the more edits and cursor visits that line had then.'}
        </p>
        {metric === 'events' && (
          <p className="mt-1 text-xs text-amber-500">
            This recording did not time each line, so cells count edits and cursor visits instead.
          </p>
        )}
        {untimedSeconds > 0 && (
          <p className="mt-1 text-xs text-amber-500">
            {formatSeconds(untimedSeconds)} of earlier cursor time has no timing and is not shown.
          </p>
        )}
      </div>

      <div className="p-4">
        <div className="flex gap-5 rounded-xl p-4" style={{ background: PAPER, color: INK }}>
          <div className="max-h-[520px] min-w-0 flex-1 overflow-auto">
            <div
              className="grid"
              style={{ gridTemplateColumns: `4.5rem repeat(${intervals.length}, minmax(2.25rem, 1fr))` }}
            >
              {/* Time axis */}
              <div className="sticky left-0 top-0 z-20 h-12" style={{ background: PAPER }} />
              {intervals.map((interval) => (
                <div
                  key={interval.label}
                  className="sticky top-0 z-10 flex h-12 flex-col items-center justify-end"
                  style={{ background: PAPER }}
                >
                  <span className="-rotate-45 whitespace-nowrap text-[10.5px]">{interval.label}</span>
                  <span className="mt-1.5 h-1.5 w-px" style={{ background: INK }} />
                </div>
              ))}

              {rows.map((row) => (
                <Fragment key={row.lineNumber}>
                  <div
                    className="sticky left-0 z-10 flex items-center justify-end gap-1.5 pr-1 text-[10.5px] uppercase whitespace-nowrap"
                    style={{ height: rowHeight, background: PAPER }}
                    title={row.text.trim() || '(blank line)'}
                  >
                    Line {row.lineNumber}
                    <span className="h-px w-1.5" style={{ background: INK }} />
                  </div>
                  {row.values.map((value, i) => {
                    const label = `Line ${row.lineNumber} · ${intervals[i]!.range} · ${show(value)} · ${row.text.trim() || '(blank line)'}`
                    return (
                      <div
                        key={i}
                        title={label}
                        onMouseEnter={() => setHovered(label)}
                        onMouseLeave={() => setHovered(null)}
                        className="border-b border-r border-white/35 hover:outline-2 hover:-outline-offset-2 hover:outline-black"
                        style={{ height: rowHeight, background: colorFor(max ? value / max : 0) }}
                      />
                    )
                  })}
                </Fragment>
              ))}
            </div>
            <p className="pt-2 text-center text-[10.5px]">Time with the file open (minutes:seconds)</p>
          </div>

          {/* Colour scale */}
          <div className="flex shrink-0 gap-2 pt-12 pb-6 text-[10.5px]">
            <div
              className="min-h-44 w-6"
              style={{ background: `linear-gradient(to top, ${SCALE.join(', ')})` }}
              aria-hidden
            />
            <div className="flex flex-col justify-between">
              {[1, 0.75, 0.5, 0.25, 0].map((share) => (
                <span key={share}>
                  {metric === 'seconds' ? formatSeconds(Math.round(max * share)) : Math.round(max * share)}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/30 px-4 py-2 text-xs text-muted-foreground">
        <span className="max-w-full truncate font-mono text-[11.5px] text-foreground">
          {hovered ?? 'Hover over a cell to see the line, time and value.'}
        </span>
        <span>
          Darkest cell:{' '}
          <strong className="text-foreground">
            {peak ? `Line ${peak.lineNumber}, ${peak.range} (${show(peak.value)})` : '—'}
          </strong>
        </span>
      </div>
    </div>
  )
}
