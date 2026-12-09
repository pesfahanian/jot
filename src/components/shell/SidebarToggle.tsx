import { PanelLeft } from 'lucide-react'
import { useWorkspace } from '@/state/workspace'

// Hide / show the sidebar (round 4, frames 1–2): first in the sidebar's
// header, before the wordmark; with the sidebar hidden, toggle and wordmark
// start the first pane's tab strip in the very same spot (round 7). ⌘B
// either way.
export function SidebarToggle() {
  const open = useWorkspace((s) => s.sidebarOpen)
  const toggle = useWorkspace((s) => s.toggleSidebar)
  return (
    <button
      type="button"
      aria-label={open ? 'hide sidebar' : 'show sidebar'}
      title={`${open ? 'hide' : 'show'} sidebar`}
      onClick={toggle}
      className="flex h-5 w-6 flex-none items-center justify-center rounded-sm text-secondary-foreground hover:bg-hover-lift hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <PanelLeft size={14} strokeWidth={1.75} aria-hidden />
    </button>
  )
}
