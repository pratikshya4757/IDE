/**
 * ============================================================================
 * ADMIN PORTAL · Test Results, with live updates and heatmaps
 * ============================================================================
 *
 * The results pages are written once, in the company portal
 * (Company/web/results/ResultsPages.tsx). The admin portal reuses them here
 * and adds two admin-only things:
 *
 * 1. LIVE UPDATES · `refreshKey` from the admin's live connection. Every time a
 *    student starts, saves, runs or submits a test, the server pushes an event,
 *    `testActivity` in the live store changes, and the page reloads at once.
 *
 * 2. HEATMAPS for every result (each student's attempt, by its id):
 *    - "Test activity heatmap" at the top: every question (multiple choice and
 *      coding) against time → heatmap/AttemptHeatmap.tsx
 *    - "Show heatmap" under each coding answer: the line-by-line typing heatmap,
 *      in the same window the Candidates and Coding Answers pages use
 *      (modals/HeatmapModal.tsx, mounted once in AdminPanel).
 *
 * Companies use the same pages without these, so they never see heatmaps.
 */
import { useEffect, useState } from 'react'
import { Flame } from 'lucide-react'

import { AttemptHeatmap } from '@admin/heatmap/AttemptHeatmap'
import { useAdminStore } from '@admin/store/adminStore'
import { useLiveStore } from '@admin/store/liveStore'
import { ResultDetailPage, ResultsPage } from '@company/results/ResultsPages'
import { services } from '@/services'
import { Button } from '@shared/ui/button'
import type { AttemptQuestion, ResultDetail } from '@shared/types/tests'

export function AdminResultsPage() {
  const testActivity = useLiveStore((s) => s.testActivity)
  return <ResultsPage refreshKey={testActivity} />
}

export function AdminResultDetailPage() {
  const testActivity = useLiveStore((s) => s.testActivity)
  return (
    <ResultDetailPage
      refreshKey={testActivity}
      extras={{
        top: (result) => <AttemptHeatmap result={result} />,
        question: (result, question) =>
          question.type === 'coding' ? <CodingHeatmapButton result={result} question={question} /> : null,
      }}
    />
  )
}

/**
 * "Show heatmap" for one coding answer of one result.
 *
 * Step 1: ask the server for this answer's recording id (and whether it exists).
 * Step 2: find the candidate that owns that recording in the admin's candidate
 *         list (already loaded by AdminPanel), and open the shared heatmap window.
 */
function CodingHeatmapButton({ result, question }: { result: ResultDetail; question: AttemptQuestion }) {
  const [recording, setRecording] = useState<{ id: string; hasActivity: boolean } | null>(null)
  const candidates = useAdminStore((s) => s.candidates)
  const openHeatmapModal = useAdminStore((s) => s.openHeatmapModal)

  // Step 1 · reloaded when the answer may have changed (new saves bring new activity).
  const savedCode = result.answers[question.id]?.code ?? ''
  useEffect(() => {
    services.admin
      .getTestHeatmaps(result.id)
      .then((all) => setRecording(all[question.id] ?? null))
      .catch(() => setRecording(null))
  }, [result.id, question.id, savedCode])

  // Step 2 · the candidate whose coding answers include this recording.
  const candidate = recording && candidates.find((c) => c.questions.some((q) => q.id === recording.id))

  if (!savedCode.trim()) return null
  const ready = Boolean(recording?.hasActivity && candidate)
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={!ready}
      onClick={() => candidate && recording && openHeatmapModal(candidate.id, recording.id)}
      className="gap-1.5"
      title={ready ? 'Line-by-line typing heatmap for this answer' : 'No typing was recorded for this answer'}
    >
      <Flame className="size-3.5 text-amber-500" />
      {ready ? 'Show heatmap' : 'No typing recorded'}
    </Button>
  )
}
