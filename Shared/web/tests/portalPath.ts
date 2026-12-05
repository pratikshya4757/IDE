/**
 * ============================================================================
 * SHARED · Which portal is this page open in?
 * ============================================================================
 *
 * The test pages (list, editor, results) live in Company/web, but the admin
 * portal shows the very same pages inside its own layout:
 *
 *   /company/tests/...   → company layout   → links must stay under /company
 *   /admin/tests/...     → admin layout     → links must stay under /admin
 *
 * Instead of hard-coding "/admin" or "/company" in links, those pages call
 * usePortalBase() and build links from it, e.g. `${base}/tests/new`.
 */
import { useLocation } from 'react-router-dom'

export type PortalBase = '/company' | '/admin'

export function usePortalBase(): PortalBase {
  return useLocation().pathname.startsWith('/admin') ? '/admin' : '/company'
}
