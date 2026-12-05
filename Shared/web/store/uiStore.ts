import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Theme = 'dark' | 'light'
export type SidebarView = 'source-control' | 'run'
export type BottomPanelTab = 'terminal' | 'problems' | 'output'
export type AppMode = 'ide' | 'admin'

interface UiState {
  theme: Theme
  appMode: AppMode
  sidebarOpen: boolean
  sidebarView: SidebarView
  bottomPanelOpen: boolean
  bottomPanelTab: BottomPanelTab
  wordWrap: boolean
  /** Editor text size in pixels (Settings page). */
  editorFontSize: number
  minimap: boolean

  setTheme: (theme: Theme) => void
  setAppMode: (mode: AppMode) => void
  toggleTheme: () => void
  toggleSidebar: () => void
  /** Activity-bar behaviour: clicking the active view closes the panel, another view switches to it. */
  toggleSidebarView: (view: SidebarView) => void
  toggleBottomPanel: () => void
  showBottomPanel: (tab: BottomPanelTab) => void
  toggleWordWrap: () => void
  setWordWrap: (wordWrap: boolean) => void
  setEditorFontSize: (size: number) => void
  setMinimap: (minimap: boolean) => void
  /** Restores the Settings page options (theme and editor) to their defaults. */
  resetSettings: () => void
}

export const EDITOR_FONT_SIZES = [12, 13, 14, 15, 16, 18, 20] as const
const SETTINGS_DEFAULTS = { theme: 'dark' as Theme, wordWrap: false, editorFontSize: 14, minimap: true }

export const UI_STORAGE_KEY = 'ide.ui.v1'

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      theme: 'dark',
      appMode: 'ide',
      sidebarOpen: false,
      sidebarView: 'run',
      bottomPanelOpen: true,
      bottomPanelTab: 'terminal',
      wordWrap: SETTINGS_DEFAULTS.wordWrap,
      editorFontSize: SETTINGS_DEFAULTS.editorFontSize,
      minimap: SETTINGS_DEFAULTS.minimap,

      setTheme: (theme) => set({ theme }),
      setAppMode: (appMode) => set({ appMode }),
      toggleTheme: () => set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
      toggleSidebarView: (view) =>
        set((s) =>
          s.sidebarOpen && s.sidebarView === view ? { sidebarOpen: false } : { sidebarOpen: true, sidebarView: view },
        ),
      toggleBottomPanel: () => set((s) => ({ bottomPanelOpen: !s.bottomPanelOpen })),
      showBottomPanel: (tab) => set({ bottomPanelOpen: true, bottomPanelTab: tab }),
      toggleWordWrap: () => set((s) => ({ wordWrap: !s.wordWrap })),
      setWordWrap: (wordWrap) => set({ wordWrap }),
      setEditorFontSize: (size) => set({ editorFontSize: Math.min(24, Math.max(10, Math.round(size))) }),
      setMinimap: (minimap) => set({ minimap }),
      resetSettings: () => set(SETTINGS_DEFAULTS),
    }),
    {
      name: UI_STORAGE_KEY,
      version: 1,
      partialize: ({
        theme,
        appMode,
        sidebarOpen,
        sidebarView,
        bottomPanelOpen,
        bottomPanelTab,
        wordWrap,
        editorFontSize,
        minimap,
      }) => ({
        theme,
        appMode,
        sidebarOpen,
        sidebarView,
        bottomPanelOpen,
        bottomPanelTab,
        wordWrap,
        editorFontSize,
        minimap,
      }),
    },
  ),
)
