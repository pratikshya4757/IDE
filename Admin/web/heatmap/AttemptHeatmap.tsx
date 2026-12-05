/**
 * ============================================================================
 * ADMIN PORTAL · "Whole test" heatmap for one student's test result
 * ============================================================================
 *
 * Shown at the top of /admin/test-results/:id. One row per question (every type),
 * one column per slice of time, darker = more saves and runs then.
 * The numbers come from data/attemptHeatmap.ts; the colours are the same scale
 * as the coding heatmaps (MatrixHeatmap), so all heatmaps read the same way.
 */
import { Fragment, useState } from 'react'
import { Flame } from 'lucide-react'

import { buildAttemptHeatmap } from '@admin/data/attemptHeatmap'
import { colorFor, SCALE } from '@admin/heatmap/heatmapColors'
import { CARD } from '@shared/tests/ui'
import { cn } from '@shared/lib/utils'
import type { ResultDetail } from '@shared/types/tests'

const PAPER = '#fbf3e7'
const INK = '#4a4038'

export function AttemptHeatmap({ result }: { result: ResultDetail }) {
  const [hovered, setHovered] = useState<string | null>(null)
  const data = buildAttemptHeatmap(result)

  return (
    <section className={cn(CARD, 'space-y-3')} aria-label="Test activity heatmap">
      {/* ---- Title and how to read it ---- */}
      <div className="flex items-center gap-2">
        <Flame className="size-4 text-amber-500" />
        <h3 className="text-sm font-semibold">Test activity heatmap</h3>
      </div>
      <p className="text-xs text-muted-foreground">
        Each row is a question, each column a slice of the {data.spanMinutes} minutes since the student started. The
        darker the cell, the more the student saved or ran that question then.
      </p>

      {data.max === 0 ? (
        <p className="text-xs text-muted-foreground">No answers have been saved yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg p-3" style={{ background: PAPER, color: INK }}>
          {/* ---- The grid: a label column, then one column per time slice ---- */}
          <div
            className="grid gap-px"
            style={{ gridTemplateColumns: `9rem repeat(${data.intervals.length}, minmax(2rem, 1fr))` }}
          >
            <div />
            {data.intervals.map((interval) => (
              <div key={interval.range} className="pb-1 text-center text-[10px]">
                {interval.label}
              </div>
            ))}
            {data.rows.map((row) => (
              <Fragment key={row.questionId}>
                <div className="truncate pr-2 text-[11px] font-semibold" title={row.prompt}>
                  {row.label}
                </div>
                {row.values.map((value, i) => {
                  const label = `${row.label} · ${data.intervals[i]!.range} · ${value} saves/runs`
                  return (
                    <div
                      key={i}
                      title={label}
                      onMouseEnter={() => setHovered(label)}
                      onMouseLeave={() => setHovered(null)}
                      className="h-7 rounded-sm hover:outline-2 hover:outline-black"
                      // An empty cell stays paper-coloured so real activity stands out.
                      style={{ background: value ? colorFor(value / data.max) : '#efe4d3' }}
                    />
                  )
                })}
              </Fragment>
            ))}
          </div>

          {/* ---- Colour key ---- */}
          <div className="mt-3 flex items-center gap-2 text-[10.5px]">
            <span>Less</span>
            <span className="h-2 w-28 rounded" style={{ background: `linear-gradient(to right, ${SCALE.join(', ')})` }} />
            <span>More ({data.max})</span>
          </div>
        </div>
      )}

      {/* ---- Totals per question, and the hovered cell ---- */}
      <ul className="grid gap-1 text-xs sm:grid-cols-2">
        {data.rows.map((row) => (
          <li key={row.questionId} className="text-muted-foreground">
            <strong className="text-foreground">{row.label}</strong>: {row.saves} saves
            {row.label.includes('Coding') ? `, ${row.runs} runs` : ''}
          </li>
        ))}
      </ul>
      <p className="font-mono text-[11px] text-muted-foreground">{hovered ?? 'Hover over a cell to see the details.'}</p>
    </section>
  )
}
