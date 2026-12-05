import { z } from 'zod'

/**
 * Coding activity the student's editor recorded for one file, sent with a
 * submission. The frontend's copy of this shape is in `src/services/contracts.ts`.
 * It comes from the student's browser, so it is evidence to weigh, not proof.
 */
const count = z.number().int().min(0).max(10_000_000)
const line = z.number().int().min(1).max(5000)

export const codingActivitySchema = z.strictObject({
  version: z.literal(1),
  /** Seconds the file was open and the page visible. */
  durationSeconds: count,
  /** Of those, seconds within a minute of the last interaction. */
  activeSeconds: count,
  startedAt: z.iso.datetime(),
  /** Times the student left the page while the file was open. */
  timesAway: count,
  lines: z
    .array(
      z.strictObject({
        line,
        seconds: count,
        edits: count,
        visits: count,
        /** When the cursor was on the line: seconds per 10-second slot. */
        slots: z
          .array(z.strictObject({ slot: z.number().int().min(0).max(8639), seconds: count }))
          .max(2000)
          .optional(),
      }),
    )
    .max(5000),
  minutes: z
    .array(
      z.strictObject({
        minute: z.number().int().min(0).max(1439),
        activeSeconds: count,
        keystrokes: count,
        edits: count,
        cursorMoves: count,
        pastes: count,
        lines: z.array(z.strictObject({ line, visits: count, edits: count })).max(500),
      }),
    )
    .max(1440),
})

export type CodingActivity = z.infer<typeof codingActivitySchema>
