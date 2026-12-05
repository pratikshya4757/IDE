import type { HttpClient } from '@shared/services/api/httpClient'
import type { SubmissionRequest, SubmissionResult } from '@shared/services/contracts'

export interface SubmissionService {
  submit(request: SubmissionRequest): Promise<SubmissionResult>
}

export function createHttpSubmissionService(http: HttpClient): SubmissionService {
  return {
    async submit(request: SubmissionRequest): Promise<SubmissionResult> {
      try {
        const response = await http.post<SubmissionResult>('/submissions', {
          problemId: request.problemId,
          problemTitle: request.fileName,
          language: request.language,
          fileName: request.fileName,
          source: request.source,
          activity: request.activity ?? undefined,
        })
        return response
      } catch (error) {
        return {
          status: 'unavailable',
          submissionId: null,
          message: error instanceof Error ? error.message : 'Submission failed',
        }
      }
    },
  }
}
