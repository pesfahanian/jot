import { create } from 'zustand'
import { db, type Comparison, type JotDocument, type PaneLayout, type TagColor, type Workspace } from '@/lib/db'
import type { SortMode } from '@/lib/docList'
import { getSettings, updateSettings } from '@/lib/settings'
import { columnsOf, comparisonIdOf, docIdOf, isDiffTab, insertPane, MAX_COLUMNS, MAX_PANES, moveTab, parkFor, removePane, renderPlace, renderTab, resize, splitWithTab, tidy, unpark, type DraggedTab, type Edge, type Parked, type RenderPlace } from './layout'

// Shell state: panes and their tabs, which pane has focus, and the sidebar's
// own controls. Document records live in IndexedDB and are read live; this
// store only holds ids.

export { MAX_PANES }
export const SIDEBAR_MIN = 180
export const SIDEBAR_MAX = 460
export const SIDEBAR_DEFAULT = 248

// Where a draft's name field goes (components/shell/Draft.tsx): the sidebar
// while it's showing, else the draft's own tab. One place only.
export const draftFieldInSidebar = (s: { sidebarOpen: boolean }) => s.sidebarOpen

export interface DeletedEntry {
  doc: JotDocument
  // Where it was open, so undo can put the tabs back.
  placements: { paneId: string; index: number; wasActive: boolean }[]
}

export type Toast =
  | { kind: 'deleted'; id: number; entry: DeletedEntry }
  // A comparison cleared (diff checker), with undo; or a plain notice.
  | { kind: 'cleared'; id: number; comparison: Comparison }
  | { kind: 'notice'; id: number; lead: string; detail: string }

interface WorkspaceState {
  loaded: boolean
  panes: PaneLayout[]
  focusedPaneId: string
  sidebarWidth: number
  sidebarOpen: boolean
  // Comfy mode (owner, 2026-11-15): one pane's document alone, centred,
  // larger, with nothing else on screen; the other panes are parked and
  // come back as they were.
  comfy: { paneId: string; parked: Parked } | null
  sort: SortMode
  colorFilter: ReadonlySet<TagColor>
  searchOpen: boolean
  searchQuery: string
  renamingId: string | null
  // A new document not created yet (owner, 2026-10-31): its name field and
  // an empty page in a pane. Typing a name and ↩ creates it with that name,
  // clicking into the page creates it untitled; anything else drops it,
  // and nothing is written. Never part of the saved layout.
  draft: { paneId: string; nonce: number } | null
  // A pending "move the cursor here" for a document, e.g. from a search hit.
  reveal: { documentId: string; line: number; nonce: number } | null
  toast: Toast | null
  // The tab being dragged (Phase 8), while a drag is in flight: panes show
  // their drop zones from it.
  dragTab: DraggedTab | null

  hydrate(ws: Workspace | undefined, docs: JotDocument[]): void
  openDocument(documentId: string, opts?: { paneId?: string; line?: number }): void
  activateTab(paneId: string, documentId: string): void
  closeTab(paneId: string, documentId: string): void
  focusPane(paneId: string): void
  split(): void
  openBeside(documentId: string): void
  toggleRender(): void
  render(how: RenderPlace, remember?: boolean): void
  setDragTab(tab: DraggedTab | null): void
  dropTabOnStrip(to: string, index: number): void
  dropTabOnEdge(target: string, side: Edge | 'center'): void
  resizePanes(sizes: Record<string, { size?: number; split?: number }>): void
  closeDocumentEverywhere(documentId: string): DeletedEntry['placements']
  restorePlacements(documentId: string, placements: DeletedEntry['placements']): void
  setSidebarWidth(px: number): void
  // Hides the sidebar entirely, or brings it back (Cmd+B, as VS Code).
  toggleSidebar(): void
  // Into comfy mode on the focused pane, and back out.
  enterComfy(): void
  leaveComfy(): void
  toggleSort(): void
  toggleColor(color: TagColor): void
  clearColorFilter(): void
  setSearch(open: boolean, query?: string): void
  setRenaming(id: string | null): void
  startDraft(): void
  cancelDraft(): void
  showToast(t: Toast | null): void
}

let paneSeq = 0
const newPaneId = () => `pane-${Date.now().toString(36)}-${paneSeq++}`

const clampWidth = (px: number) => Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(px)))

export const useWorkspace = create<WorkspaceState>()((set, get) => ({
  loaded: false,
  panes: [],
  focusedPaneId: '',
  sidebarWidth: SIDEBAR_DEFAULT,
  sidebarOpen: true,
  comfy: null,
  sort: 'date',
  colorFilter: new Set(),
  searchOpen: false,
  searchQuery: '',
  renamingId: null,
  draft: null,
  reveal: null,
  toast: null,
  dragTab: null,

  // Restores the saved layout, dropping tabs whose documents no longer
  // exist. With nothing saved, opens the most recently edited document.
  // Layouts saved before rendered views became tabs had whole "render"
  // panes; those become panes of rendered tabs.
  hydrate(ws, docs) {
    const ids = new Set(docs.map((d) => d.id))
    let panes: PaneLayout[] = (ws?.panes ?? [])
      .map(({ render, ...p }) => (render ? { ...p, tabs: p.tabs.map(renderTab), active: p.active && renderTab(p.active) } : p))
      .map((p) => {
        // Diff tabs keep their place; a missing comparison opens empty.
        const tabs = p.tabs.filter((t) => isDiffTab(t) || ids.has(docIdOf(t)))
        return { ...p, tabs, active: p.active && tabs.includes(p.active) ? p.active : (tabs[0] ?? null) }
      })
    // Panes left empty close the way a closed pane does, so the grid holds.
    for (const p of panes) if (p.tabs.length === 0) panes = removePane(panes, p.id)
    panes = tidy(panes)
    if (panes.length === 0) {
      const recent = docs.reduce<JotDocument | null>((a, b) => (!a || b.updatedAt > a.updatedAt ? b : a), null)
      panes = [{ id: newPaneId(), tabs: recent ? [recent.id] : [], active: recent?.id ?? null }]
    }
    const focusedPaneId = panes.some((p) => p.id === ws?.focusedPaneId) ? ws!.focusedPaneId : panes[0].id
    set({
      loaded: true,
      panes,
      focusedPaneId,
      sidebarWidth: clampWidth(ws?.sidebarWidth ?? SIDEBAR_DEFAULT),
      sidebarOpen: ws?.sidebarOpen ?? true,
      sort: ws?.sort ?? 'date',
    })
  },

  // Opens in the focused pane (or the given one): activates the tab if it's
  // already there, otherwise inserts it right after the active tab.
  openDocument(documentId, opts) {
    const { panes } = get()
    const paneId = opts?.paneId ?? get().focusedPaneId
    set({
      panes: panes.map((p) => {
        if (p.id !== paneId) return p
        if (p.tabs.includes(documentId)) return { ...p, active: documentId }
        const at = p.active ? p.tabs.indexOf(p.active) + 1 : p.tabs.length
        const tabs = [...p.tabs.slice(0, at), documentId, ...p.tabs.slice(at)]
        return { ...p, tabs, active: documentId }
      }),
      focusedPaneId: paneId,
      draft: null,
      reveal: opts?.line ? { documentId, line: opts.line, nonce: Date.now() } : get().reveal,
    })
  },

  activateTab(paneId, documentId) {
    set({ panes: get().panes.map((p) => (p.id === paneId ? { ...p, active: documentId } : p)), focusedPaneId: paneId, draft: null })
  },

  // Closing a tab activates its neighbour. Closing the last tab closes the
  // pane (6f) — unless it's the only pane, which stays, empty.
  closeTab(paneId, documentId) {
    const { panes, focusedPaneId } = get()
    const p = panes.find((q) => q.id === paneId)
    const i = p ? p.tabs.indexOf(documentId) : -1
    if (!p || i === -1) return
    const tabs = p.tabs.filter((t) => t !== documentId)
    const active = p.active === documentId ? (tabs[Math.min(i, tabs.length - 1)] ?? null) : p.active
    const next = tabs.length === 0 && panes.length > 1 ? removePane(panes, paneId) : panes.map((q) => (q.id === paneId ? { ...q, tabs, active } : q))
    const focus = next.some((p) => p.id === focusedPaneId) ? focusedPaneId : next[Math.max(0, panes.findIndex((p) => p.id === paneId) - 1)].id
    set({ panes: next, focusedPaneId: focus })
    // A comparison lives as long as its tab.
    if (isDiffTab(documentId) && !next.some((q) => q.tabs.includes(documentId))) void db.comparisons.delete(comparisonIdOf(documentId))
  },

  focusPane(paneId) {
    if (get().focusedPaneId !== paneId) set({ focusedPaneId: paneId, draft: null })
  },

  // Split opens the current document in a new pane (6f): a new column to
  // the right while there's room for one, else below, in its own column.
  split() {
    const { panes, focusedPaneId } = get()
    const current = panes.find((p) => p.id === focusedPaneId)?.active
    const edge = splitEdge(panes, focusedPaneId)
    // A comparison stays in one tab.
    if (!current || !edge || isDiffTab(current)) return
    const pane: PaneLayout = { id: newPaneId(), tabs: [current], active: current }
    const next = insertPane(panes, focusedPaneId, edge, pane)
    if (next) set({ panes: next, focusedPaneId: pane.id })
  },

  // Opens a document beside the focused pane (the palette's ⌘↵): where
  // split would put it, or in the focused pane when the grid is full.
  openBeside(documentId) {
    const { panes, focusedPaneId } = get()
    const edge = splitEdge(panes, focusedPaneId)
    if (!edge) return get().openDocument(documentId)
    const pane: PaneLayout = { id: newPaneId(), tabs: [documentId], active: documentId }
    const next = insertPane(panes, focusedPaneId, edge, pane)
    if (next) set({ panes: next, focusedPaneId: pane.id })
  },

  // The render control (owner, round 7) is two halves: render in a tab,
  // beside the document's own in its pane, or render beside, in a pane of
  // its own (right, else below; with no room, as a tab in the neighbouring
  // pane). A document has one rendered view. The half matching where it is
  // now (layout.ts renderPlace) closes it; the other half moves it there.
  // Every click is remembered as the way Cmd/Ctrl+Shift+V opens it
  // (settings.renderIn, once the "rendered view" setting).
  render(how, remember = true) {
    const { panes, focusedPaneId } = get()
    const active = panes.find((p) => p.id === focusedPaneId)?.active
    if (!active || isDiffTab(active)) return
    const docId = docIdOf(active)
    const rid = renderTab(docId)
    if (remember) void updateSettings({ renderIn: how === 'tab' ? 'tab' : 'split' })
    const was = renderPlace(panes, docId)
    // The document's own pane: the focused one if its tab is there, else
    // the first that has it.
    const home = (ps: PaneLayout[]) => ps.find((p) => p.id === get().focusedPaneId && p.tabs.includes(docId)) ?? ps.find((p) => p.tabs.includes(docId))
    if (was === 'beside' && how === 'tab' && !home(panes)) {
      // Its document's tab was closed: it comes back, just before the
      // rendered tab, which stays where it is.
      return set({ panes: panes.map((p) => (p.tabs.includes(rid) ? { ...p, tabs: p.tabs.flatMap((t) => (t === rid ? [docId, rid] : [t])) } : p)) })
    }
    if (was) {
      // A pane that has the document as well shows it in the rendered
      // tab's stead (un-render, owner 2026-11-27); any other rendered tab
      // just closes, its pane with it if that leaves it empty.
      set({
        panes: get().panes.map((p) =>
          p.tabs.includes(rid) && p.tabs.includes(docId) ? { ...p, tabs: p.tabs.filter((t) => t !== rid), active: p.active === rid ? docId : p.active } : p,
        ),
      })
      for (const p of get().panes) if (p.tabs.includes(rid)) get().closeTab(p.id, rid)
      if (was === how) return
    }
    const ps = get().panes
    const at = home(ps)
    if (!at) return
    const i = ps.indexOf(at)
    const besideIn = (j: number, focus: boolean) =>
      set({
        panes: ps.map((p, k) => {
          if (k !== j) return p
          const after = p.tabs.includes(docId) ? p.tabs.indexOf(docId) + 1 : p.active ? p.tabs.indexOf(p.active) + 1 : p.tabs.length
          return { ...p, tabs: [...p.tabs.slice(0, after), rid, ...p.tabs.slice(after)], active: rid }
        }),
        focusedPaneId: focus ? ps[j].id : at.id,
      })
    if (how === 'tab') return besideIn(i, true)
    // Beside: focus stays with the document.
    const edge = splitEdge(ps, at.id)
    const next = edge && insertPane(ps, at.id, edge, { id: newPaneId(), tabs: [rid], active: rid })
    if (next) return set({ panes: next, focusedPaneId: at.id })
    besideIn(i + 1 < ps.length ? i + 1 : Math.max(0, i - 1), false)
  },

  // Cmd/Ctrl+Shift+V: closes the focused document's rendered view if it has
  // one, else opens it the way the render control was last clicked.
  toggleRender() {
    const { panes, focusedPaneId } = get()
    const active = panes.find((p) => p.id === focusedPaneId)?.active
    if (!active || isDiffTab(active)) return
    const was = renderPlace(panes, docIdOf(active))
    if (was) return get().render(was, false)
    void getSettings().then(({ renderIn }) => get().render((renderIn ?? 'tab') === 'tab' ? 'tab' : 'beside', false))
  },

  setDragTab: (tab) => set({ dragTab: tab }),

  dropTabOnStrip(to, index) {
    const tab = get().dragTab
    if (!tab) return
    const r = moveTab(get().panes, tab, to, index)
    set(r ? { panes: r.panes, focusedPaneId: r.focus, dragTab: null } : { dragTab: null })
  },

  // A pane's left/right edge opens a new column beside it, its top/bottom
  // edge a pane stacked in its column; its middle takes the tab into that
  // pane's strip, at the end.
  dropTabOnEdge(target, side) {
    const tab = get().dragTab
    if (!tab) return
    // Its own pane's middle: nothing to do.
    if (side === 'center' && tab.from === target) return set({ dragTab: null })
    const panes = get().panes
    const r =
      side === 'center'
        ? moveTab(panes, tab, target, panes.find((p) => p.id === target)?.tabs.length ?? 0)
        : splitWithTab(panes, tab, target, side, newPaneId())
    set(r ? { panes: r.panes, focusedPaneId: r.focus, dragTab: null } : { dragTab: null })
  },

  resizePanes: (sizes) => set({ panes: resize(get().panes, sizes) }),

  closeDocumentEverywhere(documentId) {
    const placements: DeletedEntry['placements'] = []
    for (const p of get().panes) {
      const index = p.tabs.indexOf(documentId)
      if (index !== -1) placements.push({ paneId: p.id, index, wasActive: p.active === documentId })
    }
    for (const pl of placements) get().closeTab(pl.paneId, documentId)
    // Its rendered views go too (undo restores the editor tabs only).
    const rid = renderTab(documentId)
    for (const p of get().panes) if (p.tabs.includes(rid)) get().closeTab(p.id, rid)
    return placements
  },

  // Undo of a delete: put the tabs back where they were, as far as the
  // panes still exist; otherwise open it in the focused pane.
  restorePlacements(documentId, placements) {
    let panes = get().panes
    let placed = false
    for (const pl of placements) {
      panes = panes.map((p) => {
        if (p.id !== pl.paneId || p.tabs.includes(documentId)) return p
        placed = true
        const tabs = [...p.tabs.slice(0, pl.index), documentId, ...p.tabs.slice(pl.index)]
        return { ...p, tabs, active: pl.wasActive || !p.active ? documentId : p.active }
      })
    }
    set({ panes })
    if (!placed && placements.length) get().openDocument(documentId)
  },

  setSidebarWidth: (px) => set({ sidebarWidth: clampWidth(px) }),
  toggleSidebar: () => set({ sidebarOpen: !get().sidebarOpen }),
  enterComfy() {
    const { panes, focusedPaneId, comfy } = get()
    if (comfy) return
    const pane = panes.find((p) => p.id === focusedPaneId)
    const tab = pane?.active
    if (!pane || !tab || isDiffTab(tab)) return
    set({ comfy: { paneId: pane.id, parked: { panes, focusedPaneId } }, panes: parkFor(panes, pane.id, tab), focusedPaneId: pane.id })
  },
  leaveComfy() {
    const { comfy, panes } = get()
    if (!comfy) return
    set({ comfy: null, panes: tidy(unpark(comfy.parked, panes, comfy.paneId)), focusedPaneId: comfy.paneId })
  },
  toggleSort: () => set({ sort: get().sort === 'date' ? 'name' : 'date' }),
  toggleColor(color) {
    const next = new Set(get().colorFilter)
    if (next.has(color)) next.delete(color)
    else next.add(color)
    set({ colorFilter: next })
  },
  clearColorFilter: () => set({ colorFilter: new Set() }),
  setSearch: (open, query) => set({ searchOpen: open, searchQuery: open ? (query ?? get().searchQuery) : '' }),
  setRenaming: (id) => set({ renamingId: id }),
  // Its name field should be visible: a filter or an open search would hide
  // the row.
  startDraft() {
    // A new document's name field needs the sidebar or the tabs.
    get().leaveComfy()
    const ws = get()
    ws.clearColorFilter()
    ws.setSearch(false)
    set({ draft: { paneId: ws.focusedPaneId, nonce: Date.now() }, renamingId: null })
  },
  cancelDraft: () => get().draft && set({ draft: null }),
  showToast: (t) => set({ toast: t }),
}))

// Persist the layout whenever it changes. Debounced lightly — this is UI
// state, not document content.
let saveTimer: ReturnType<typeof setTimeout> | undefined
useWorkspace.subscribe((s, prev) => {
  if (!s.loaded) return
  if (s.panes === prev.panes && s.focusedPaneId === prev.focusedPaneId && s.sidebarWidth === prev.sidebarWidth && s.sidebarOpen === prev.sidebarOpen && s.sort === prev.sort) return
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    const { panes: live, focusedPaneId: liveFocus, sidebarWidth, sidebarOpen, sort, comfy } = useWorkspace.getState()
    // In comfy mode the saved layout is the one leaving would restore, so a
    // reload never loses the parked panes.
    const panes = comfy ? tidy(unpark(comfy.parked, live, comfy.paneId)) : live
    const focusedPaneId = comfy ? comfy.paneId : liveFocus
    void db.workspace.put({ id: 'workspace', panes, focusedPaneId, sidebarWidth, sidebarOpen, sort })
  }, 200)
})

// Where split (and render) would open a pane beside `paneId`: a new column
// to the right while there's room, else below it when its column has one
// pane; null when the grid is full there.
export function splitEdge(panes: PaneLayout[], paneId: string): Edge | null {
  const cols = columnsOf(panes)
  if (cols.length < MAX_COLUMNS) return 'right'
  return cols.find((c) => c.some((p) => p.id === paneId))?.length === 1 ? 'bottom' : null
}

export function focusedPane(s: Pick<WorkspaceState, 'panes' | 'focusedPaneId'>): PaneLayout | undefined {
  return s.panes.find((p) => p.id === s.focusedPaneId)
}
