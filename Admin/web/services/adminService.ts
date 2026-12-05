import type { HttpClient } from '@shared/services/api/httpClient'
import type { CodingActivity } from '@shared/services/contracts'
import type { Candidate } from '@shared/types/admin'

/** Admin API. */
export interface AdminService {
  listCandidates(): Promise<Candidate[]>
  createCandidate(name: string, email: string): Promise<void>
  /** The activity recorded for a submission; fails when none was. */
  getActivity(submissionId: string): Promise<CodingActivity>
  /**
   * For one test result: each coding question's recording id, and whether a
   * recording exists. The id is what getActivity() and the heatmap window use.
   */
  getTestHeatmaps(attemptId: string): Promise<Record<string, { id: string; hasActivity: boolean }>>
}

export function createHttpAdminService(http: HttpClient): AdminService {
  return {
    async listCandidates() {
      const data = await http.get<{ candidates?: Candidate[] }>('/admin/candidates')
      return Array.isArray(data.candidates) ? data.candidates : []
    },
    async createCandidate(name, email) {
      await http.post('/admin/candidates', { name, email })
    },
    async getActivity(submissionId) {
      const path = `/admin/submissions/${encodeURIComponent(submissionId)}/activity`
      return (await http.get<{ activity: CodingActivity }>(path)).activity
    },
    async getTestHeatmaps(attemptId) {
      const path = `/admin/test-results/${encodeURIComponent(attemptId)}/heatmaps`
      return (await http.get<{ heatmaps: Record<string, { id: string; hasActivity: boolean }> }>(path)).heatmaps
    },
  }
}
