import { useEffect } from 'react'
import { Outlet } from 'react-router-dom'

import { AdminHeader } from '@admin/layout/AdminHeader'
import { AdminSidebar } from '@admin/layout/AdminSidebar'
import { CodeViewerModal } from '@admin/modals/CodeViewerModal'
import { HeatmapModal } from '@admin/modals/HeatmapModal'
import { useAdminStore } from '@admin/store/adminStore'
import { connectLive } from '@admin/store/liveStore'

export function AdminPanel() {
  const fetchCandidates = useAdminStore((s) => s.fetchCandidates)

  const error = useAdminStore((s) => s.error)

  useEffect(() => {
    void fetchCandidates()
    // New submissions refresh the stored data as soon as they happen.
    return connectLive(() => void fetchCandidates())
  }, [fetchCandidates])

  return (
    <div className="flex h-full w-full overflow-hidden bg-background font-sans text-foreground">
      {/* Navigation Sidebar */}
      <AdminSidebar />

      {/* Main Admin Content Container */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Header with Breadcrumb & Quick Actions */}
        <AdminHeader />

        {/* Dynamic Route View rendered by Router Outlet */}
        <main className="flex-1 overflow-y-auto bg-surface/40">
          {error && (
            <p role="alert" className="border-b border-border px-5 py-2 text-xs text-destructive">
              Could not load candidates: {error}
            </p>
          )}
          <Outlet />
        </main>
      </div>

      {/* Reusable Modals */}
      <CodeViewerModal />
      <HeatmapModal />
    </div>
  )
}
