import { create } from 'zustand'

import { buildHeatmap } from '@admin/data/heatmapTelemetry'
import { services } from '@/services'
import type { AdminNavTab, Candidate, QuestionAnswer, QuestionHeatmapData } from '@shared/types/admin'

interface AdminState {
  currentTab: AdminNavTab
  candidates: Candidate[]
  isLoading: boolean
  error: string | null
  selectedCandidateId: string
  selectedQuestionId: string
  searchQuery: string
  statusFilter: string
  assessmentFilter: string

  // Quick modals
  codeViewerModal: {
    isOpen: boolean
    candidateId: string | null
    questionId: string | null
  }
  heatmapModal: {
    isOpen: boolean
    candidateId: string | null
    questionId: string | null
  }
  /** Generated heatmaps by submission id. */
  heatmaps: Record<string, QuestionHeatmapData>
  /** Submission whose heatmap is being generated. */
  generatingId: string | null
  heatmapError: { questionId: string; message: string } | null

  // Actions
  fetchCandidates: () => Promise<void>
  createCandidate: (name: string, email: string) => Promise<boolean>
  setTab: (tab: AdminNavTab) => void
  selectCandidate: (candidateId: string) => void
  selectQuestion: (questionId: string) => void
  viewCandidate: (candidateId: string) => void
  viewCodingAnswer: (candidateId: string, questionId: string) => void
  openHeatmapForQuestion: (candidateId: string, questionId: string) => void
  generateHeatmapForQuestion: (candidateId: string, questionId: string) => Promise<void>
  openHeatmapModal: (candidateId: string, questionId: string) => void
  closeHeatmapModal: () => void
  setSearchQuery: (query: string) => void
  setStatusFilter: (filter: string) => void
  setAssessmentFilter: (filter: string) => void

  openCodeModal: (candidateId: string, questionId: string) => void
  closeCodeModal: () => void

  // Selectors / Helpers
  getSelectedCandidate: () => Candidate | undefined
  getSelectedQuestion: () => QuestionAnswer | undefined
}

export const useAdminStore = create<AdminState>()((set, get) => ({
  currentTab: 'dashboard',
  candidates: [],
  isLoading: false,
  error: null,
  selectedCandidateId: '',
  selectedQuestionId: '',
  searchQuery: '',
  statusFilter: 'all',
  assessmentFilter: 'all',

  fetchCandidates: async () => {
    set({ isLoading: true, error: null })
    try {
      const candidates = await services.admin.listCandidates()
      set((s) => {
        // Live refreshes must not move the admin away from what they are looking at.
        const candidate = candidates.find((c) => c.id === s.selectedCandidateId) ?? candidates[0]
        const question = candidate?.questions.find((q) => q.id === s.selectedQuestionId) ?? candidate?.questions[0]
        return {
          candidates,
          selectedCandidateId: candidate?.id ?? '',
          selectedQuestionId: question?.id ?? '',
          isLoading: false,
        }
      })
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Error fetching candidates',
        isLoading: false,
      })
    }
  },

  createCandidate: async (name: string, email: string) => {
    try {
      await services.admin.createCandidate(name, email)
      await get().fetchCandidates()
      return true
    } catch {
      return false
    }
  },

  codeViewerModal: {
    isOpen: false,
    candidateId: null,
    questionId: null,
  },

  heatmapModal: { isOpen: false, candidateId: null, questionId: null },
  heatmaps: {},
  generatingId: null,
  heatmapError: null,

  openHeatmapForQuestion: (candidateId, questionId) =>
    set({ selectedCandidateId: candidateId, selectedQuestionId: questionId, currentTab: 'generate-heatmap' }),

  generateHeatmapForQuestion: async (candidateId, questionId) => {
    const candidate = get().candidates.find((c) => c.id === candidateId)
    const question = candidate?.questions.find((q) => q.id === questionId)
    if (!candidate || !question || get().generatingId) return
    set({ generatingId: questionId, heatmapError: null })
    try {
      const heatmap = buildHeatmap(candidate, question, await services.admin.getActivity(questionId))
      set((s) => ({ heatmaps: { ...s.heatmaps, [questionId]: heatmap }, generatingId: null }))
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not generate the heatmap.'
      set({ generatingId: null, heatmapError: { questionId, message } })
    }
  },

  openHeatmapModal: (candidateId, questionId) => set({ heatmapModal: { isOpen: true, candidateId, questionId } }),
  closeHeatmapModal: () => set({ heatmapModal: { isOpen: false, candidateId: null, questionId: null } }),

  setTab: (currentTab) => set({ currentTab }),

  selectCandidate: (selectedCandidateId) => {
    const candidate = get().candidates.find((c) => c.id === selectedCandidateId)
    const firstQ = candidate?.questions[0]?.id ?? get().selectedQuestionId
    set({ selectedCandidateId, selectedQuestionId: firstQ })
  },

  selectQuestion: (selectedQuestionId) => set({ selectedQuestionId }),

  viewCandidate: (selectedCandidateId) => {
    const candidate = get().candidates.find((c) => c.id === selectedCandidateId)
    const firstQ = candidate?.questions[0]?.id ?? get().selectedQuestionId
    set({
      selectedCandidateId,
      selectedQuestionId: firstQ,
      currentTab: 'candidate-details',
    })
  },

  viewCodingAnswer: (candidateId, questionId) => {
    set({
      selectedCandidateId: candidateId,
      selectedQuestionId: questionId,
      currentTab: 'coding-answers',
    })
  },

  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setStatusFilter: (statusFilter) => set({ statusFilter }),
  setAssessmentFilter: (assessmentFilter) => set({ assessmentFilter }),

  openCodeModal: (candidateId, questionId) =>
    set({
      codeViewerModal: {
        isOpen: true,
        candidateId,
        questionId,
      },
    }),

  closeCodeModal: () =>
    set({
      codeViewerModal: {
        isOpen: false,
        candidateId: null,
        questionId: null,
      },
    }),

  getSelectedCandidate: () => {
    const { candidates, selectedCandidateId } = get()
    return candidates.find((c) => c.id === selectedCandidateId) ?? candidates[0]
  },

  getSelectedQuestion: () => {
    const candidate = get().getSelectedCandidate()
    if (!candidate) return undefined
    return candidate.questions.find((q) => q.id === get().selectedQuestionId) ?? candidate.questions[0]
  },
}))
