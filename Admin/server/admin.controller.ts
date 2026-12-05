import type { Request, Response, NextFunction } from 'express'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Logger } from 'pino'
import { AppError } from '../../Shared/server/lib/errors.js'
import type { ActivityStore } from '../../Shared/server/services/activity/activityStore.js'
import { testActivityId, testsByEmail, type CandidateTest, type StudentTests } from '../../Shared/server/services/tests/candidateTests.js'
import type { Grader } from '../../Shared/server/services/tests/grading.js'
import type { TestStore } from '../../Shared/server/services/tests/testStore.js'

type CandidateStatus = 'Completed' | 'In Progress'

/** A test still being taken keeps the candidate in progress, whatever else they have done. */
function statusWith(base: CandidateStatus, tests: CandidateTest[], hasSubmissions: boolean): CandidateStatus {
  if (tests.some((t) => t.state === 'in_progress')) return 'In Progress'
  if (base === 'Completed') return 'Completed'
  // Someone who has only taken tests, all submitted, has finished.
  return tests.length > 0 && !hasSubmissions ? 'Completed' : base
}

const latest = (...times: (string | null | undefined)[]): string | null =>
  times.filter((t): t is string => Boolean(t)).sort().at(-1) ?? null

/** A student known only from their test attempts (no code submissions stored yet). */
function candidateFromTests(entry: StudentTests) {
  return {
    // Not a database id: a stable, URL-safe id derived from the sign-in account.
    id: `user-${entry.userId}`,
    name: entry.name,
    email: entry.email,
    avatarUrl: null,
    assessmentName: null,
    assessmentDuration: null,
    submissionTime: latest(...entry.tests.map((t) => t.submittedAt)),
    status: statusWith('In Progress', entry.tests, false),
    // Test coding answers: viewable as code and as heatmaps like any submission.
    questions: entry.codeAnswers,
    tests: entry.tests,
  }
}

/**
 * The admin's view of students. Code submissions come from the database and test
 * attempts from the test store; both are joined on the student's sign-in email,
 * so one person is one candidate.
 */
export function createAdminController(
  supabase: SupabaseClient | null,
  logger: Logger,
  activityStore: ActivityStore,
  tests: { store: TestStore; grader: Grader },
) {
  const attemptsByEmail = () => {
    tests.grader.closeExpired()
    return testsByEmail(tests.store.read().attempts, (id) => activityStore.has(id))
  }

  return {
    /**
     * HEATMAPS FOR ONE TEST RESULT  (GET /api/v1/admin/test-results/:id/heatmaps)
     *
     * Each coding answer's typing recording is stored under its own id
     * (testActivityId = a hash of attempt id + question id). The result page asks
     * here which id belongs to which coding question, and whether a recording
     * exists, so it can show a "Show heatmap" button next to that answer.
     * The heatmap itself is then loaded from /submissions/:id/activity as usual.
     *
     *   → { heatmaps: { [questionId]: { id, hasActivity } } }   (coding questions only)
     */
    testHeatmaps(req: Request, res: Response) {
      const attempt = tests.store.read().attempts.find((a) => a.id === String(req.params.id))
      if (!attempt) throw new AppError(404, 'NOT_FOUND', 'Result not found.')
      const heatmaps: Record<string, { id: string; hasActivity: boolean }> = {}
      for (const question of attempt.questions) {
        if (question.type !== 'coding') continue
        const id = testActivityId(attempt.id, question.id)
        heatmaps[question.id] = { id, hasActivity: activityStore.has(id) }
      }
      res.json({ heatmaps })
    },

    /** The activity recorded for one submission, from which the portal draws its heatmap. */
    async getActivity(req: Request, res: Response, next: NextFunction) {
      try {
        const activity = await activityStore.load(String(req.params.id))
        if (!activity) return next(new AppError(404, 'NOT_FOUND', 'No activity was recorded for this submission.'))
        return res.status(200).json({ activity })
      } catch (err) {
        logger.error({ err }, 'Error in getActivity')
        return next(new AppError(500, 'INTERNAL_ERROR', 'Failed to read the recorded activity.'))
      }
    },

    async getCandidates(_req: Request, res: Response, next: NextFunction) {
      if (!supabase) {
        // Without the database there are no code submissions, but test takers are still known.
        return res.status(200).json({ candidates: [...attemptsByEmail().values()].map(candidateFromTests) })
      }

      try {
        // Query candidates
        const { data: candidates, error: candErr } = await supabase
          .from('candidates')
          .select(`
            *,
            assessment_sessions (
              id,
              assessment_id,
              status,
              started_at,
              submitted_at,
              assessments (
                id,
                title,
                duration_mins
              )
            ),
            submissions (
              id,
              problem_id,
              problem_title,
              language,
              file_name,
              source_code,
              submitted_at
            )
          `)
          .order('created_at', { ascending: false })

        if (candErr) {
          logger.error({ err: candErr }, 'Failed to fetch candidates for admin')
          return next(new AppError(500, 'DATABASE_ERROR', 'Could not fetch candidates.'))
        }

        // Code submissions are not graded; test attempts carry their own scores.
        const byEmail = attemptsByEmail()
        const mapped = (candidates || []).map((cand: any) => {
          const session = cand.assessment_sessions?.[0]
          const assessment = session?.assessments
          const submissions = [...(cand.submissions || [])].sort((a: any, b: any) =>
            String(b.submitted_at ?? '').localeCompare(String(a.submitted_at ?? '')),
          )

          const email = String(cand.email ?? '').trim().toLowerCase()
          const taken = byEmail.get(email)?.tests ?? []
          const testCode = byEmail.get(email)?.codeAnswers ?? []
          byEmail.delete(email)
          const baseStatus: CandidateStatus =
            cand.status === 'completed' || session?.status === 'submitted' ? 'Completed' : 'In Progress'

          return {
            id: cand.id,
            name: cand.name || 'Unnamed candidate',
            email: cand.email,
            avatarUrl: cand.avatar_url,
            assessmentName: assessment?.title ?? null,
            assessmentDuration: assessment?.duration_mins ? `${assessment.duration_mins} mins` : null,
            submissionTime: latest(
              session?.submitted_at ?? submissions[0]?.submitted_at,
              ...taken.map((t) => t.submittedAt),
            ),
            status: statusWith(baseStatus, taken, submissions.length > 0),
            tests: taken,
            questions: submissions.map((sub: any) => ({
              id: String(sub.id),
              title: sub.problem_title || sub.file_name || 'Untitled',
              language: sub.language,
              submittedAt: sub.submitted_at ?? null,
              code: sub.source_code || '',
              hasActivity: activityStore.has(String(sub.id)),
            })).concat(testCode),
          }
        })

        // Students who have taken tests but never submitted code still appear.
        const testOnly = [...byEmail.values()].map(candidateFromTests)
        return res.status(200).json({ candidates: [...mapped, ...testOnly] })
      } catch (err) {
        logger.error({ err }, 'Error in getCandidates')
        return next(new AppError(500, 'INTERNAL_ERROR', 'Failed to retrieve candidates.'))
      }
    },

    async createCandidate(req: Request, res: Response, next: NextFunction) {
      if (!supabase) {
        return next(new AppError(503, 'SERVICE_UNAVAILABLE', 'Database is not configured.'))
      }

      const { name, email } = req.body
      if (!name || !email) {
        return next(new AppError(400, 'INVALID_REQUEST', 'name and email are required.'))
      }

      try {
        const { data, error } = await supabase
          .from('candidates')
          .insert({
            name,
            email,
            status: 'invited',
          })
          .select()
          .single()

        if (error) {
          logger.error({ err: error }, 'Failed to create candidate')
          return next(new AppError(500, 'DATABASE_ERROR', 'Could not create candidate.'))
        }

        return res.status(201).json({ candidate: data })
      } catch (err) {
        logger.error({ err }, 'Error in createCandidate')
        return next(new AppError(500, 'INTERNAL_ERROR', 'Failed to create candidate.'))
      }
    },
  }
}
