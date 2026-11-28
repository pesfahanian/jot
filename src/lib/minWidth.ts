// The narrowest window each layout works in (ADR-011, owner 2026-11-28):
// the full shell 1000px; without the sidebar 760; comfy mode, one column of
// text, 640. Below it the app shows only the too-narrow notice (App.tsx).
export const MIN_WIDTH = { full: 1000, noSidebar: 760, comfy: 640 } as const

export const minWidthFor = (s: { comfy: unknown; sidebarOpen: boolean }) => (s.comfy ? MIN_WIDTH.comfy : s.sidebarOpen ? MIN_WIDTH.full : MIN_WIDTH.noSidebar)
