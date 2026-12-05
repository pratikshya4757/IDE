import { EditorArea } from '@/components/editor/EditorArea'
import { EditorTabs } from '@/components/editor/EditorTabs'
import { ActivityBar } from '@/components/layout/ActivityBar'
import { BottomPanel } from '@/components/layout/BottomPanel'
import { SidePanel } from '@/components/layout/SidePanel'
import { StatusBar } from '@/components/layout/StatusBar'
import { TopBar } from '@/components/layout/TopBar'
import { TestNotice } from '@/components/tests/TestNotice'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import { useUiStore } from '@/store/uiStore'

/**
 * ┌──────────────────────── TopBar ────────────────────────┐
 * │ Activity │ Tabs + Monaco                    │ SidePanel │
 * ├──────────┴─────────────────────────────────┴───────────┤
 * │                Terminal / Problems / Output             │
 * ├──────────────────────── StatusBar ─────────────────────┤
 *
 * Optional panels are rendered after the editor panel so toggling them never
 * remounts (and therefore never recreates) the Monaco instance.
 */
export function IdeShell() {
  const sidebarOpen = useUiStore((s) => s.sidebarOpen)
  const bottomPanelOpen = useUiStore((s) => s.bottomPanelOpen)

  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <TestNotice />
      <ResizablePanelGroup orientation="vertical" className="min-h-0 flex-1 flex-col">
        <ResizablePanel id="workbench" minSize={160}>
          <div className="flex h-full">
            <ActivityBar />
            <ResizablePanelGroup orientation="horizontal" className="min-w-0 flex-1">
              <ResizablePanel id="editor" minSize={320}>
                <main className="flex h-full flex-col">
                  <EditorTabs />
                  <div className="min-h-0 flex-1">
                    <EditorArea />
                  </div>
                </main>
              </ResizablePanel>
              {sidebarOpen && (
                <>
                  <ResizableHandle />
                  <ResizablePanel id="side-panel" defaultSize={300} minSize={220} maxSize="50%">
                    <SidePanel />
                  </ResizablePanel>
                </>
              )}
            </ResizablePanelGroup>
          </div>
        </ResizablePanel>
        {bottomPanelOpen && (
          <>
            <ResizableHandle />
            <ResizablePanel id="bottom-panel" defaultSize={200} minSize={90} maxSize="70%">
              <BottomPanel />
            </ResizablePanel>
          </>
        )}
      </ResizablePanelGroup>
      <StatusBar />
    </div>
  )
}
