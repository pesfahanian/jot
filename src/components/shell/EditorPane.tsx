import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { DraftPage, DraftTab } from './Draft'
import { Editor } from '@/editor/Editor'
import { openContent } from '@/editor/sessions'
import { useLiveQuery } from 'dexie-react-hooks'
import { Armchair, Download, Eye } from 'lucide-react'
import { db, type DiffSide, type JotDocument, type PaneLayout } from '@/lib/db'
import { exportMarkdown, exportPlainText } from '@/lib/export'
import { cn } from '@/lib/utils'
import { newComparison } from '@/state/actions'
import { useDocuments } from '@/state/hooks'
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from '@/components/ui/context-menu'
import { canSplit, columnsOf, comparisonIdOf, docIdOf, isDiffTab, isRenderTab, renderPlace, type Edge, type RenderPlace } from '@/state/layout'
import { splitEdge, useWorkspace } from '@/state/workspace'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { PdfOptionsCard } from './PdfOptionsCard'
import { RenderView } from './RenderView'
import { DocumentMenu } from './DocumentMenu'
import { BesideIcon, DiffIcon, PlusIcon, SplitIcon } from './icons'
import { QuietButton } from './Sidebar'
import { TagMark } from './TagMark'
import { useUi } from '@/state/ui'
import { SidebarToggle } from './SidebarToggle'
import { Wordmark } from './Wordmark'
import { annotatedMarkdown } from '@/lib/annotatedSource'
import { useAnnotations } from '@/state/annotations'

// The diff checker loads the first time a comparison opens.
const DiffView = lazy(() => import('@/components/diff/DiffView').then((m) => ({ default: m.DiffView })))

// Below this pane width, render and export fold into the ⋯ menu and split
// drops its label (6f). Two panes at 1400 keep the full set (2g); three fold.
const NARROW_PANE = 460

// Editor sizing per column count (6f, §1.9): one pane at the full 13.5 with a
// 46/10/22 gutter; two at 13 with 40/8/16; three at 13 with 34/8/12.
const density: Record<number, CSSProperties> = {
  1: {},
  2: { '--editor-size': '13px', '--gutter-width': '40px', '--gutter-pad': '8px', '--text-inset': '16px' } as CSSProperties,
  3: { '--editor-size': '13px', '--gutter-width': '34px', '--gutter-pad': '8px', '--text-inset': '12px' } as CSSProperties,
}

const control =
  'flex h-6 items-center gap-1.5 rounded-md border border-border-strong bg-control px-[9px] font-mono text-[11px] text-secondary-foreground hover:text-foreground data-[state=open]:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:text-ink-dim'

const liveText = (doc: JotDocument) => openContent(doc.id) ?? doc.content

function ExportItems({ doc, onPdf }: { doc: JotDocument; onPdf: () => void }) {
  // With highlights or notes, markdown asks first, clean as the default
  // (round 4, frame 9c): highlights become ==text==, notes [^n] footnotes;
  // underline has no markdown form.
  const annotations = useAnnotations((s) => s.byDoc[doc.id])
  const annotated = !!annotations?.some((a) => a.kind === 'highlight' || (a.kind === 'note' && a.body?.trim()))
  return (
    <>
      {annotated ? (
        <>
          <div className="flex items-center px-2.5 pt-1 pb-0.5 text-[12.5px]">
            <span className="flex-auto">Markdown</span>
            <span className="font-mono text-[11px] text-muted-foreground">.md</span>
          </div>
          <DropdownMenuItem onSelect={() => exportMarkdown(doc.title, liveText(doc))} className="pl-5">
            <span className="flex-auto">clean</span>
            <span className="font-mono text-[11px] text-muted-foreground">↵</span>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => exportMarkdown(doc.title, annotatedMarkdown(liveText(doc), annotations ?? []))} className="pl-5" title="underline has no markdown form and is left out">
            <span className="flex-auto">with annotations</span>
            <span className="font-mono text-[10.5px] text-muted-foreground">==hl==, [^1]</span>
          </DropdownMenuItem>
        </>
      ) : (
        <DropdownMenuItem onSelect={() => exportMarkdown(doc.title, liveText(doc))}>
          <span className="flex-auto">Markdown</span>
          <span className="font-mono text-[11px] text-muted-foreground">.md</span>
        </DropdownMenuItem>
      )}
      <DropdownMenuItem onSelect={() => exportPlainText(doc.title, liveText(doc))}>
        <span className="flex-auto">plain text</span>
        <span className="font-mono text-[11px] text-muted-foreground">.txt</span>
      </DropdownMenuItem>
      {/* PDF opens the options card first (PDF options design). */}
      <DropdownMenuItem onSelect={onPdf}>
        <span className="flex-auto">PDF</span>
        <span className="font-mono text-[11px] text-muted-foreground">.pdf</span>
      </DropdownMenuItem>
    </>
  )
}

function PaneControls({ paneId, doc, narrow }: { paneId: string; doc: JotDocument | undefined; narrow: boolean }) {
  const split = useWorkspace((s) => s.split)
  const render = useWorkspace((s) => s.render)
  const edge = useWorkspace((s) => splitEdge(s.panes, s.focusedPaneId))
  // Where this document's rendered view is, if open: in a tab beside its
  // own, or beside in another pane (round 7: the render control's halves).
  const place = useWorkspace((s) => (doc ? renderPlace(s.panes, doc.id) : null))
  const enterComfy = useWorkspace((s) => s.enterComfy)
  const canSplit = !!doc && !!edge
  const canRender = !!doc
  const renderTitle = (how: RenderPlace) =>
    place === how ? 'close render' : how === 'tab' ? (place ? 'move render to a tab' : 'render in a tab') : place ? 'move render beside' : 'render beside'
  // The PDF options card opens where the export menu was, anchored to the
  // same button, once the menu has closed.
  //
  // Opened only once the menu has finished closing — never sooner. The menu
  // hands focus back to its button when its close animation ends; if the
  // card were already open, that focus would land "outside" it and close it
  // again (on a large document, the animation ends late enough to lose that
  // race). So choosing PDF only asks, and the menu's own close opens the card.
  const [pdfOpen, setPdfOpen] = useState(false)
  // ⇧⌘E and the palette's "export as pdf…" open this pane's card.
  const pdfRequest = useUi((s) => s.pdfRequest)
  const [seenRequest, setSeenRequest] = useState(pdfRequest?.nonce)
  if (pdfRequest && pdfRequest.nonce !== seenRequest) {
    setSeenRequest(pdfRequest.nonce)
    if (pdfRequest.paneId === paneId && doc) setPdfOpen(true)
  }
  const pdfAsked = useRef(false)
  const openPdf = () => {
    pdfAsked.current = true
  }
  const menuClosed = (e: Event) => {
    if (!pdfAsked.current) return
    pdfAsked.current = false
    e.preventDefault()
    setPdfOpen(true)
  }
  const pdfCard = doc && (
    <PopoverContent
      align="end"
      className="w-auto p-0"
      onOpenAutoFocus={(e) => e.preventDefault()}
      // Focus returning to the export / ⋯ button is not "leaving" the card.
      onFocusOutside={(e) => (e.target as Element).closest?.('[data-pdf-anchor]') && e.preventDefault()}
    >
      <PdfOptionsCard doc={doc} text={() => liveText(doc)} onDone={() => setPdfOpen(false)} />
    </PopoverContent>
  )
  const splitButton = (
    <button
      type="button"
      className={control}
      disabled={!canSplit}
      onClick={split}
      title={edge ? 'split' : 'no room for another pane here'}
      aria-label="split"
    >
      <SplitIcon down={edge === 'bottom'} />
    </button>
  )
  if (narrow) {
    return (
      <>
        {splitButton}
        <Popover open={pdfOpen} onOpenChange={setPdfOpen}>
          <DropdownMenu>
            <PopoverAnchor asChild>
              <DropdownMenuTrigger asChild>
                <button type="button" className={control} disabled={!doc} title="more" data-pdf-anchor="">
                  ⋯
                </button>
              </DropdownMenuTrigger>
            </PopoverAnchor>
            {doc && (
              <DropdownMenuContent align="end" className="w-[232px]" onCloseAutoFocus={menuClosed}>
                <DropdownMenuItem disabled={!canRender} onSelect={() => render('tab')}>
                  {renderTitle('tab')}
                </DropdownMenuItem>
                <DropdownMenuItem disabled={!canRender} onSelect={() => render('beside')}>
                  {renderTitle('beside')}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={enterComfy}>comfy mode</DropdownMenuItem>
                <DropdownMenuSeparator />
                <div className="px-2.5 pt-1 pb-0.5 font-mono text-[11px] text-muted-foreground">export</div>
                <ExportItems doc={doc} onPdf={openPdf} />
              </DropdownMenuContent>
            )}
          </DropdownMenu>
          {pdfCard}
        </Popover>
      </>
    )
  }
  return (
    <>
      {splitButton}
      {/* Render, in two halves (owner, round 7): in a tab beside the
          document's own, or beside it in a pane of its own. The half
          matching where the rendered view is lights up and closes it; the
          other half moves it there. */}
      <div role="group" aria-label="render" className={cn(control, 'gap-0 overflow-hidden p-0', place && 'border-foreground')}>
        {(['tab', 'beside'] as const).map((how) => (
          <button
            key={how}
            type="button"
            disabled={!canRender}
            aria-pressed={place === how}
            title={renderTitle(how)}
            aria-label={how === 'tab' ? 'render in a tab' : 'render beside'}
            onClick={() => render(how)}
            className={cn(
              'flex h-full items-center px-[8px] text-secondary-foreground hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:text-ink-dim',
              how === 'beside' && 'border-l border-border-strong',
              place === how && 'bg-hover-lift text-foreground',
            )}
          >
            {how === 'tab' ? <Eye size={13} strokeWidth={1.75} aria-hidden /> : <BesideIcon down={edge === 'bottom'} />}
          </button>
        ))}
      </div>
      {/* Comfy mode: this document alone, centred and larger. */}
      <button type="button" className={control} disabled={!doc} title="comfy mode" aria-label="comfy mode" onClick={enterComfy}>
        <Armchair size={13} strokeWidth={1.75} aria-hidden />
      </button>
      <Popover open={pdfOpen} onOpenChange={setPdfOpen}>
        <DropdownMenu>
          <PopoverAnchor asChild>
            <DropdownMenuTrigger asChild>
              {/* Held while the card is open: the card stands in for this menu. */}
              <button type="button" className={cn(control, pdfOpen && 'text-foreground')} disabled={!doc} title="export" aria-label="export" data-pdf-anchor="">
                <Download size={13} strokeWidth={1.75} aria-hidden />
              </button>
            </DropdownMenuTrigger>
          </PopoverAnchor>
          {doc && (
            <DropdownMenuContent align="end" className="w-[232px]" onCloseAutoFocus={menuClosed}>
              <ExportItems doc={doc} onPdf={openPdf} />
            </DropdownMenuContent>
          )}
        </DropdownMenu>
        {pdfCard}
      </Popover>
    </>
  )
}

// A tab is a document's editor, or its rendered view (tabId "render:" + id,
// labelled "rendered") — both move, close and reorder the same way.
function Tab({ tabId, doc, active, focused, paneId }: { tabId: string; doc: JotDocument; active: boolean; focused: boolean; paneId: string }) {
  const rendered = isRenderTab(tabId)
  const activateTab = useWorkspace((s) => s.activateTab)
  const closeTab = useWorkspace((s) => s.closeTab)
  const setDragTab = useWorkspace((s) => s.setDragTab)
  return (
    <DocumentMenu doc={doc}>
      <div
        // Drag to reorder, into another pane, or onto a pane's edge (Phase
        // 8).
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData('application/x-jot-tab', tabId)
          e.dataTransfer.effectAllowed = 'move'
          setDragTab({ docId: tabId, from: paneId })
        }}
        onDragEnd={() => setDragTab(null)}
        role="tab"
        aria-selected={active}
        tabIndex={0}
        data-tab-id={tabId}
        onClick={() => activateTab(paneId, tabId)}
        onAuxClick={(e) => e.button === 1 && closeTab(paneId, tabId)}
        // Double-click closes it too (owner, 2026-12-06), any tab, rendered
        // ones included. The document stays in the sidebar.
        onDoubleClick={(e) => {
          e.stopPropagation()
          closeTab(paneId, tabId)
        }}
        onKeyDown={(e) => e.key === 'Enter' && activateTab(paneId, tabId)}
        className={cn(
          'group flex max-w-[220px] flex-none cursor-default items-center gap-2.5 border-r border-border px-3.5 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
          active
            ? cn('-mb-px border-b-2 bg-document text-foreground', focused ? 'border-b-primary' : 'border-b-ink-dim')
            : 'rounded-t-md text-secondary-foreground hover:bg-row-hover hover:text-foreground',
        )}
      >
        <TagMark color={doc.color} className="size-[7px]" />
        <span className={cn('truncate text-[13px]', active && 'font-medium')}>{doc.title}</span>
        {rendered && <span className="font-mono text-[11px] text-muted-foreground">rendered</span>}
        <button
          type="button"
          aria-label={`close ${rendered ? 'rendered ' : ''}${doc.title}`}
          onClick={(e) => {
            e.stopPropagation()
            closeTab(paneId, tabId)
          }}
          className={cn('flex-none font-mono text-[13px] hover:text-foreground', active ? 'text-muted-foreground' : 'text-ink-dim')}
        >
          ×
        </button>
      </div>
    </DocumentMenu>
  )
}

// Tab overflow (T3.2): tabs keep their width and the strip scrolls
// sideways (wheel or trackpad), always bringing the active tab into view.
// When any tab is out of view, a count button at the strip's end lists every
// tab in the pane.
interface PaneTab {
  id: string
  // Missing for a diff tab, which shows a comparison rather than a document.
  doc?: JotDocument
}

// A diff tab's name (diff checker): "original ↔ changed" by document name
// or "pasted text", "…" for a side still empty; "new comparison" while
// both are.
function useComparisonLabel(tabId: string): string {
  const docs = useDocuments()
  const cmp = useLiveQuery(() => db.comparisons.get(comparisonIdOf(tabId)), [tabId])
  if (!cmp) return 'new comparison'
  const name = (s: DiffSide) => (s.kind === 'doc' ? (docs?.find((d) => d.id === s.docId)?.title ?? '…') : s.kind === 'paste' ? 'pasted text' : '…')
  if (cmp.left.kind === 'empty' && cmp.right.kind === 'empty') return 'new comparison'
  return `${name(cmp.left)} ↔ ${name(cmp.right)}`
}

function DiffTabLabel({ tabId, active }: { tabId: string; active?: boolean }) {
  const label = useComparisonLabel(tabId)
  return (
    <>
      <DiffIcon className={active ? 'text-foreground' : 'text-muted-foreground'} />
      <span className={cn('truncate text-[13px]', active && 'font-medium')}>{label}</span>
    </>
  )
}

// A diff tab: the same shape as a document tab, without the document menu.
function DiffTab({ tabId, active, focused, paneId }: { tabId: string; active: boolean; focused: boolean; paneId: string }) {
  const activateTab = useWorkspace((s) => s.activateTab)
  const closeTab = useWorkspace((s) => s.closeTab)
  const setDragTab = useWorkspace((s) => s.setDragTab)
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('application/x-jot-tab', tabId)
        e.dataTransfer.effectAllowed = 'move'
        setDragTab({ docId: tabId, from: paneId })
      }}
      onDragEnd={() => setDragTab(null)}
      role="tab"
      aria-selected={active}
      tabIndex={0}
      data-tab-id={tabId}
      onClick={() => activateTab(paneId, tabId)}
      onAuxClick={(e) => e.button === 1 && closeTab(paneId, tabId)}
      onKeyDown={(e) => e.key === 'Enter' && activateTab(paneId, tabId)}
      className={cn(
        'group flex max-w-[220px] flex-none cursor-default items-center gap-2.5 border-r border-border px-3.5 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
        active
          ? cn('-mb-px border-b-2 bg-document text-foreground', focused ? 'border-b-primary' : 'border-b-ink-dim')
          : 'rounded-t-md text-secondary-foreground hover:bg-row-hover hover:text-foreground',
      )}
    >
      <DiffTabLabel tabId={tabId} active={active} />
      <button
        type="button"
        aria-label="close comparison"
        onClick={(e) => {
          e.stopPropagation()
          closeTab(paneId, tabId)
        }}
        className={cn('flex-none font-mono text-[13px] hover:text-foreground', active ? 'text-muted-foreground' : 'text-ink-dim')}
      >
        ×
      </button>
    </div>
  )
}

function TabStrip({ pane, tabs, focused }: { pane: PaneLayout; tabs: PaneTab[]; focused: boolean }) {
  const strip = useRef<HTMLDivElement>(null)
  const drafting = useWorkspace((s) => s.draft?.paneId === pane.id)
  const startDraft = useWorkspace((s) => s.startDraft)
  // A draft here takes the active look from the tab that was active.
  const active = drafting ? null : pane.active
  const [hidden, setHidden] = useState(0)
  const activateTab = useWorkspace((s) => s.activateTab)
  const dragging = useWorkspace((s) => !!s.dragTab)
  const dropTabOnStrip = useWorkspace((s) => s.dropTabOnStrip)
  // Where a dragged tab would land: the slot index and the bar's x.
  const [slot, setSlot] = useState<{ index: number; x: number } | null>(null)
  const slotAt = (clientX: number) => {
    const tabs = [...(strip.current?.querySelectorAll<HTMLElement>('[data-tab-id]') ?? [])]
    for (let i = 0; i < tabs.length; i++) {
      const r = tabs[i].getBoundingClientRect()
      if (clientX < r.left + r.width / 2) return { index: i, x: tabs[i].offsetLeft }
    }
    const last = tabs[tabs.length - 1]
    return { index: tabs.length, x: last ? last.offsetLeft + last.offsetWidth : 0 }
  }

  const measure = () => {
    const el = strip.current
    if (!el) return
    const box = el.getBoundingClientRect()
    let n = 0
    for (const t of el.querySelectorAll<HTMLElement>('[data-tab-id]')) {
      const r = t.getBoundingClientRect()
      if (r.left < box.left - 1 || r.right > box.right + 1) n++
    }
    setHidden(n)
  }

  useLayoutEffect(() => {
    strip.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    measure()
  })
  useEffect(() => {
    const el = strip.current
    if (!el) return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <>
      <div
        ref={strip}
        role="tablist"
        onScroll={measure}
        onDragOver={(e) => {
          if (!dragging) return
          e.preventDefault()
          e.dataTransfer.dropEffect = 'move'
          setSlot(slotAt(e.clientX))
        }}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setSlot(null)}
        onDrop={(e) => {
          if (!dragging) return
          e.preventDefault()
          dropTabOnStrip(pane.id, slotAt(e.clientX).index)
          setSlot(null)
        }}
        onWheel={(e) => {
          if (strip.current && Math.abs(e.deltaY) > Math.abs(e.deltaX)) strip.current.scrollLeft += e.deltaY
        }}
        className="relative flex min-w-0 flex-[0_1_auto] items-stretch overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((t) => (
          t.doc ? (
            <Tab key={t.id} tabId={t.id} doc={t.doc} active={t.id === active} focused={focused} paneId={pane.id} />
          ) : (
            <DiffTab key={t.id} tabId={t.id} active={t.id === active} focused={focused} paneId={pane.id} />
          )
        ))}
        {drafting && <DraftTab focused={focused} />}
        {dragging && slot && <span aria-hidden className="pointer-events-none absolute top-1.5 bottom-1.5 z-10 w-[2px] -translate-x-1/2 rounded-full bg-primary" style={{ left: Math.max(1, slot.x) }} />}
      </div>
      {/* New tab, as in a browser's tab bar (owner): right after the last
          tab, pinned at the edge once the tabs overflow. It does exactly
          what the sidebar's + does, in this pane (the click focuses it). */}
      <div className="flex flex-none items-center px-1">
        <button
          type="button"
          aria-label="new document"
          title="new document"
          onClick={startDraft}
          className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-hover-lift hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <PlusIcon />
        </button>
      </div>
      {/* The rest of the bar: a drop target at the end of the strip,
          double-click for a new document (a browser habit friends reached
          for), and right-click for a new document or a new comparison in
          this pane. */}
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div
            className="min-w-0 flex-auto"
            onDoubleClick={startDraft}
            onDragOver={(e) => {
              if (!dragging) return
              e.preventDefault()
              e.dataTransfer.dropEffect = 'move'
            }}
            onDrop={(e) => {
              if (!dragging) return
              e.preventDefault()
              dropTabOnStrip(pane.id, tabs.length)
              setSlot(null)
            }}
          />
        </ContextMenuTrigger>
        <ContextMenuContent className="w-[220px]">
            <ContextMenuItem onSelect={startDraft}>new document</ContextMenuItem>
            <ContextMenuItem onSelect={() => void newComparison({ paneId: pane.id })}>new comparison</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      {hidden > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              title={`${hidden} more ${hidden === 1 ? 'tab' : 'tabs'}`}
              className="flex flex-none items-center gap-1 border-l border-border px-2.5 font-mono text-[11px] text-secondary-foreground hover:text-foreground data-[state=open]:text-foreground"
            >
              +{hidden} <span className="text-muted-foreground">▾</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-[232px]">
            {tabs.map((t) => (
              <DropdownMenuItem key={t.id} onSelect={() => activateTab(pane.id, t.id)} className={cn(t.id === pane.active && 'text-foreground')}>
                {t.doc ? (
                  <>
                    <TagMark color={t.doc.color} className="size-[7px]" />
                    <span className={cn('flex-auto truncate', t.id === pane.active && 'font-medium')}>{t.doc.title}</span>
                    {isRenderTab(t.id) && <span className="font-mono text-[11px] text-muted-foreground">rendered</span>}
                  </>
                ) : (
                  <DiffTabLabel tabId={t.id} active={t.id === pane.active} />
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </>
  )
}

// Drop zones over a pane's body while a tab is dragged (Phase 8; top and
// bottom in Phase 13): the outer quarter on each side opens a pane there —
// left/right a new column, top/bottom stacked in this column — with the
// half it would take shown; the middle moves the tab into this pane. Sides
// with no room in the grid are part of the middle.
const ZONE: Record<Edge | 'center', string> = {
  left: 'inset-y-2 left-2 w-[calc(50%-12px)]',
  right: 'inset-y-2 right-2 w-[calc(50%-12px)]',
  top: 'inset-x-2 top-2 h-[calc(50%-12px)]',
  bottom: 'inset-x-2 bottom-2 h-[calc(50%-12px)]',
  center: 'inset-2',
}

function DropZones({ paneId }: { paneId: string }) {
  const dragTab = useWorkspace((s) => s.dragTab)
  const panes = useWorkspace((s) => s.panes)
  const dropTabOnEdge = useWorkspace((s) => s.dropTabOnEdge)
  const [zone, setZone] = useState<Edge | 'center' | null>(null)
  if (!dragTab) return null
  const open = (edge: Edge) => canSplit(panes, dragTab, paneId, edge)
  const own = dragTab.from === paneId
  // The nearest edge within the outer quarter, if a pane can open there.
  const zoneAt = (e: React.DragEvent): Edge | 'center' => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width
    const y = (e.clientY - r.top) / r.height
    const near = (
      [
        ['left', x],
        ['right', 1 - x],
        ['top', y],
        ['bottom', 1 - y],
      ] as [Edge, number][]
    )
      .filter(([edge, d]) => d < 0.25 && open(edge))
      .sort((a, b) => a[1] - b[1])
    return near[0]?.[0] ?? 'center'
  }
  return (
    <div
      className="absolute inset-x-0 top-[38px] bottom-0 z-20"
      onDragOver={(e) => {
        const z = zoneAt(e)
        // Its own pane's middle is no drop at all.
        if (z === 'center' && own) return setZone(null)
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        setZone(z)
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setZone(null)}
      onDrop={(e) => {
        e.preventDefault()
        const z = zoneAt(e)
        setZone(null)
        dropTabOnEdge(paneId, z)
      }}
    >
      {zone && <div className={cn('pointer-events-none absolute rounded-md border-2 border-primary/70 bg-primary/10', ZONE[zone])} />}
    </div>
  )
}

function PaneEmpty({ children }: { children: ReactNode }) {
  return <div className="flex flex-auto flex-col justify-center gap-4 px-[72px] pb-10">{children}</div>
}

export function EditorPane({ pane, docsById, style }: { pane: PaneLayout; docsById: Map<string, JotDocument>; style?: CSSProperties }) {
  const columnCount = useWorkspace((s) => columnsOf(s.panes).length)
  const focused = useWorkspace((s) => s.focusedPaneId === pane.id)
  const focusPane = useWorkspace((s) => s.focusPane)
  const sidebarOpen = useWorkspace((s) => s.sidebarOpen)
  // A pane opened after the first second fades in as it arrives (motion
  // spec); the layout restored on load just appears.
  const [fresh] = useState(() => performance.now() > 1500)
  const first = useWorkspace((s) => columnsOf(s.panes)[0]?.[0]?.id === pane.id)
  const self = useRef<HTMLElement>(null)
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const el = self.current
    if (!el) return
    setNarrow(el.getBoundingClientRect().width < NARROW_PANE)
    const ro = new ResizeObserver(([e]) => setNarrow(e.contentRect.width < NARROW_PANE))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const tabs: PaneTab[] = pane.tabs.flatMap((id) => {
    if (isDiffTab(id)) return [{ id }]
    const doc = docsById.get(docIdOf(id))
    return doc ? [{ id, doc }] : []
  })
  // The active tab's document; the pane shows its editor, or its rendered
  // view when the active tab is a rendered one.
  const doc = pane.active ? docsById.get(docIdOf(pane.active)) : undefined
  const showRendered = isRenderTab(pane.active)
  const drafting = useWorkspace((s) => s.draft?.paneId === pane.id)
  const startDraft = useWorkspace((s) => s.startDraft)

  return (
    <section
      ref={self}
      onMouseDownCapture={() => focusPane(pane.id)}
      style={{ ...density[columnCount], ...style }}
      className={cn('jot-pane absolute flex min-h-0 min-w-0 flex-col overflow-hidden rounded-(--radius-panel) border border-border-strong bg-document', fresh && 'jot-pane-new')}
    >
      <DropZones paneId={pane.id} />
      <div data-pane-header="" className="flex h-[38px] flex-none items-stretch border-b border-border bg-card">
        {/* With the sidebar hidden, its toggle and the wordmark start the
            first pane's tab strip, so the app is still named (round 4, 2). */}
        {first && !sidebarOpen && (
          <div className="flex flex-none items-center gap-1 border-r border-border pr-2 pl-2.5">
            <SidebarToggle />
            <span className="pl-1 text-foreground">
              <Wordmark />
            </span>
          </div>
        )}
        <TabStrip pane={pane} tabs={tabs} focused={focused} />
        {/* Controls sit on the focused pane only (6f). */}
        {focused && (
          <div className="flex flex-none items-center gap-1.5 border-l border-border pr-2 pl-3">
            <PaneControls paneId={pane.id} doc={doc} narrow={narrow} />
          </div>
        )}
      </div>
      {drafting ? (
        <DraftPage />
      ) : isDiffTab(pane.active) ? (
        <Suspense fallback={<div className="flex-auto" />}>
          <DiffView key={pane.active} tabId={pane.active!} paneId={pane.id} />
        </Suspense>
      ) : doc && showRendered ? (
        <RenderView key={doc.id} doc={doc} paneId={pane.id} />
      ) : doc ? (
        <div className="flex min-h-0 flex-auto flex-col">
          <Editor key={doc.id} documentId={doc.id} initialContent={doc.content} paneId={pane.id} focused={focused} />
        </div>
      ) : (
        // A pane with nothing open — only possible for the last pane, since
        // closing the last tab of any other pane closes that pane.
        <PaneEmpty>
          <div className="text-[13px] text-muted-foreground">no document open</div>
          <QuietButton onClick={startDraft}>new document</QuietButton>
        </PaneEmpty>
      )}
    </section>
  )
}

export { PaneEmpty }
