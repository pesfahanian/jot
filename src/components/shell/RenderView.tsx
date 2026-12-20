import type { EditorView } from '@codemirror/view'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { pageLabels } from '@/lib/pageBreaks'
import { foldable, headingsOf, shownBlocks, type BlockHeading } from '@/lib/renderFolds'
import { offerRenderedFolds } from '@/state/folding'
import { offerRenderedText, renderedSelection } from '@/state/renderedSelection'
import { useOverlays } from '@/state/overlays'
import { anchorOf } from '@/editor/annotations'
import { usePageBreaks, watchPageBreaks } from '@/state/pageBreaks'
import { followContent, openContent, viewsOf } from '@/editor/sessions'
import { placeFor, rememberPlace, topLine } from '@/editor/viewPlace'
import type { JotDocument } from '@/lib/db'
import { getSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import { renderBlocks, type RenderedBlock, imagePlaceholder } from '@/lib/render'
import { useWorkspace } from '@/state/workspace'
import { useAnnotations } from '@/state/annotations'

// The rendered view (2g): one document, rendered — the body of a rendered
// tab ("render:" + id), which moves like any tab. It follows the text as
// it's typed, and scrolls in step with every editor
// showing the same document, the way VSCode's preview does — by source line,
// not by percentage, so a tall table or code block on one side doesn't pull
// the two apart.

const RENDER_DELAY = 120

// Code blocks get a copy button, top right on hover, as GitHub has it —
// added here, so the PDF never shows one. The block is wrapped so the
// button stays put while wide code scrolls sideways.
const COPY_ICON = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>'
const DONE_ICON = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>'

function addCopyButtons(root: HTMLElement) {
  for (const pre of root.querySelectorAll<HTMLPreElement>('pre')) {
    if (pre.parentElement?.classList.contains('jot-code')) continue
    const wrap = document.createElement('div')
    wrap.className = 'jot-code'
    pre.replaceWith(wrap)
    wrap.append(pre)
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'jot-copy'
    button.title = 'copy'
    button.setAttribute('aria-label', 'copy code')
    button.innerHTML = COPY_ICON
    let reset: ReturnType<typeof setTimeout> | undefined
    const done = () => {
      button.innerHTML = DONE_ICON
      button.title = 'copied'
      clearTimeout(reset)
      reset = setTimeout(() => {
        button.innerHTML = COPY_ICON
        button.title = 'copy'
      }, 1200)
    }
    button.addEventListener('click', () => {
      const text = pre.textContent ?? ''
      // Where the clipboard API is refused, the older copy command.
      navigator.clipboard.writeText(text).then(done, () => {
        const area = document.createElement('textarea')
        area.value = text
        area.style.cssText = 'position:fixed;opacity:0'
        document.body.append(area)
        area.select()
        if (document.execCommand('copy')) done()
        area.remove()
      })
    })
    wrap.append(button)
  }
}

export function RenderView({ doc, paneId }: { doc: JotDocument; paneId: string }) {
  const [blocks, setBlocks] = useState<RenderedBlock[] | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  // The text the blocks on screen came from, and the blocks — for mapping a
  // selection here back to the source (state/renderedSelection.ts).
  const rendered = useRef<{ text: string; blocks: RenderedBlock[] } | null>(null)
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    return offerRenderedText(el, { documentId: doc.id, text: () => rendered.current?.text ?? null, lines: () => rendered.current?.blocks.map((b) => b.line) ?? [] })
  }, [doc.id])
  // Folded sections (round 8): by heading key (lib/renderFolds.ts), kept
  // while this view is open, apart from the editor's.
  const [folded, setFolded] = useState<ReadonlySet<string>>(() => new Set())
  const heads = useMemo(() => headingsOf(blocks ?? []), [blocks])
  const shown = useMemo(() => shownBlocks(heads, folded), [heads, folded])
  useEffect(() => {
    const keys = (level?: number) => heads.flatMap((h, i) => (h && foldable(heads, i) && (level === undefined || h.level === level) ? [h.key] : []))
    return offerRenderedFolds(paneId, {
      foldAll: () => setFolded(new Set(keys())),
      unfoldAll: () => setFolded(new Set()),
      // Level N's sections fold; the levels above it open.
      foldLevel: (n) => setFolded((f) => new Set([...[...f].filter((k) => Number(k.split(':')[0]) > n), ...keys(n)])),
    })
  }, [paneId, heads])
  useFoldButtons(scroller, blocks, heads, folded)

  // Live text: every keystroke in any editor of this document, rendered
  // after a short pause; the stored text covers a document no editor holds.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let latest = 0
    let text = openContent(doc.id) ?? doc.content
    // Diagrams are drawn in the app's current theme, and redrawn on a switch.
    const theme = () => (document.documentElement.classList.contains('dark') ? 'dark' : 'light')
    const render = () => {
      const n = ++latest
      const annotations = useAnnotations.getState().byDoc[doc.id] ?? []
      const from = text
      void renderBlocks(from, { theme: theme(), dir: doc.dir ?? 'auto', annotations }).then((b) => {
        if (n !== latest) return
        rendered.current = { text: from, blocks: b }
        setBlocks(b)
      })
    }
    render()
    // Highlights, underlines and notes show here too, and redraw as they
    // change (the editor maps them before this view hears of an edit).
    void useAnnotations.getState().load(doc.id, text).then(render)
    let marks = useAnnotations.getState().byDoc[doc.id]
    const stopMarks = useAnnotations.subscribe((st) => {
      if (st.byDoc[doc.id] === marks) return
      marks = st.byDoc[doc.id]
      clearTimeout(timer)
      timer = setTimeout(render, RENDER_DELAY)
    })
    const stop = followContent(doc.id, (next) => {
      text = next
      clearTimeout(timer)
      timer = setTimeout(render, RENDER_DELAY)
    })
    const themeWatch = new MutationObserver(render)
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => {
      clearTimeout(timer)
      stop()
      stopMarks()
      themeWatch.disconnect()
    }
    // doc.content: a change saved from elsewhere (e.g. another pane);
    // doc.dir: the document's direction setting changed.
  }, [doc.id, doc.content, doc.dir])

  useScrollSync(doc.id, scroller, blocks)
  usePlace(doc.id, scroller, blocks, doc.content)
  useEffect(() => {
    if (scroller.current) addCopyButtons(scroller.current)
  }, [blocks])
  // A web image that can't load (offline, gone, blocked) gives way to the
  // placeholder with its alt text (lib/render.ts). Load errors don't bubble,
  // so this listens while they travel down.
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const failed = (e: Event) => {
      const img = e.target
      if (img instanceof HTMLImageElement) img.outerHTML = imagePlaceholder(img.alt, img.src, "couldn't load it")
    }
    el.addEventListener('error', failed, true)
    return () => el.removeEventListener('error', failed, true)
  }, [])
  const settings = useLiveQuery(() => getSettings(), [])
  // Where printed pages start (state/pageBreaks.ts, worked out by the
  // document's editor): a rule over that block, "page N" at its end.
  const breaks = usePageBreaks((s) => s.byDoc[doc.id])
  // Kept alive by this view too, so they show while the document's editor
  // tab isn't the one on screen.
  useEffect(() => watchPageBreaks(doc.id), [doc.id])
  const pageAt = pageLabels(breaks ?? [])

  return (
    // Full pane width, as VSCode's preview (owner) — no measure cap.
    <div
      ref={scroller}
      className="relative min-h-0 flex-auto overflow-y-auto px-7 py-6"
      data-rendered-doc={doc.id}
      // Annotating from here (round 8): Jot's right-click menu over a
      // selection, as in the editor; a click on a note reads it.
      onContextMenu={(e) => {
        const s = renderedSelection()
        const range = window.getSelection()?.getRangeAt(0)
        if (!s || !range || ![...range.getClientRects()].some((r) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom)) return
        e.preventDefault()
        useOverlays.getState().set({ menu: { documentId: s.documentId, from: s.from, to: s.to, x: e.clientX, y: e.clientY, rendered: { text: s.text, shown: s.shown, anchor: s.anchor } }, note: null })
      }}
      onClick={(e) => {
        const note = (e.target as Element).closest<HTMLElement>('.jot-note[data-note]')
        if (note && window.getSelection()?.isCollapsed !== false) {
          useOverlays.getState().set({ note: { documentId: doc.id, id: note.dataset.note!, anchor: anchorOf(note), editing: false, rendered: true }, menu: null })
          return
        }
        const key = (e.target as Element).closest<HTMLElement>('[data-fold-key]')?.dataset.foldKey
        if (!key) return
        setFolded((f) => {
          const next = new Set(f)
          if (!next.delete(key)) next.add(key)
          return next
        })
      }}
    >
      <div className={cn('jot-rendered', (settings?.centerTables ?? true) && 'jot-center-tables', (settings?.renderColors ?? true) && 'jot-colors')}>
        {blocks?.map((b, i) =>
          shown[i] ? <div key={`${b.line}:${b.html.length}`} data-line={b.line} data-page-start={pageAt.get(b.line)} dangerouslySetInnerHTML={{ __html: b.html }} /> : null,
        )}
        {blocks?.length === 0 && <p className="text-muted-foreground">Nothing to render yet.</p>}
      </div>
    </div>
  )
}

// The fold arrow on each heading that has a section, and "…" after a
// folded one — put into the rendered headings after each render, as the
// copy buttons are, so the PDF never has them. Inside the heading, absolutely
// placed in the margin at its start (right, in a right-to-left heading).
const FOLD_ICON = '<svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path d="M2.5 3.75 5 6.25 7.5 3.75" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
function useFoldButtons(scroller: React.RefObject<HTMLDivElement | null>, blocks: RenderedBlock[] | null, heads: (BlockHeading | null)[], folded: ReadonlySet<string>) {
  useEffect(() => {
    const box = scroller.current
    if (!box || !blocks) return
    for (const el of box.querySelectorAll<HTMLElement>('[data-line]')) {
      const i = blocks.findIndex((b) => b.line === Number(el.dataset.line))
      const h = heads[i]
      const heading = el.querySelector<HTMLElement>('h1, h2, h3, h4, h5, h6')
      if (!heading) continue
      heading.querySelectorAll('.jot-fold, .jot-fold-more').forEach((n) => n.remove())
      if (!h || !foldable(heads, i)) continue
      const isFolded = folded.has(h.key)
      const button = document.createElement('button')
      button.type = 'button'
      button.className = `jot-fold${isFolded ? ' jot-folded' : ''}`
      button.dataset.foldKey = h.key
      button.title = isFolded ? 'unfold' : 'fold'
      button.setAttribute('aria-label', isFolded ? 'unfold section' : 'fold section')
      button.setAttribute('aria-expanded', String(!isFolded))
      button.innerHTML = FOLD_ICON
      heading.append(button)
      if (isFolded) {
        const more = document.createElement('button')
        more.type = 'button'
        more.className = 'jot-fold-more'
        more.dataset.foldKey = h.key
        more.title = 'unfold'
        more.textContent = '…'
        heading.append(more)
      }
    }
  }, [scroller, blocks, heads, folded])
}

// ── Scroll sync ────────────────────────────────────────────────────────────
//
// Anchors are the rendered blocks, each tagged with the source line it
// starts on. Editor → rendered: the editor's top line (fractional) is placed
// between the two anchors around it, by line. Rendered → editor: the reverse.
// A scroll this code sets is remembered by its position, and the event it
// fires is recognised by landing there and ignored — so the two sides never
// chase each other, whatever the frame timing.

interface Anchor {
  line: number
  top: number
}

function anchorsOf(container: HTMLElement): Anchor[] {
  const base = container.getBoundingClientRect().top - container.scrollTop
  return [...container.querySelectorAll<HTMLElement>('[data-line]')].map((el) => ({
    line: Number(el.dataset.line),
    top: el.getBoundingClientRect().top - base,
  }))
}

// Positions set by sync, per element, so their echo events can be told apart.
const echoes = new WeakMap<HTMLElement, number>()
function setScroll(el: HTMLElement, y: number) {
  const before = el.scrollTop
  el.scrollTop = y
  // Read back: the browser clamps. No movement means no event to expect.
  if (Math.abs(el.scrollTop - before) >= 1) echoes.set(el, el.scrollTop)
}
function isEcho(el: HTMLElement) {
  const at = echoes.get(el)
  echoes.delete(el)
  return at !== undefined && Math.abs(el.scrollTop - at) < 2
}

function scrollEditorToLine(view: EditorView, line: number) {
  const doc = view.state.doc
  const n = Math.min(doc.lines, Math.max(1, Math.floor(line) + 1))
  const block = view.lineBlockAt(doc.line(n).from)
  setScroll(view.scrollDOM, view.documentPadding.top + block.top + (line - Math.floor(line)) * block.height)
}

const atBottom = (el: HTMLElement) => el.scrollTop + el.clientHeight >= el.scrollHeight - 2
const toBottom = (el: HTMLElement) => setScroll(el, el.scrollHeight)

// The source line at the rendered view's top (fractional, 0-based), and
// the scroll position that puts a line there: between the two block anchors
// around it, in proportion.
function renderedTopLine(box: HTMLElement, lines: number): number {
  const anchors = anchorsOf(box)
  if (!anchors.length || box.scrollTop <= 0) return 0
  const y = box.scrollTop
  let i = anchors.findLastIndex((a) => a.top <= y)
  if (i === -1) i = 0
  const a = anchors[i]
  const b = anchors[i + 1] ?? { line: lines, top: box.scrollHeight }
  const t = b.top > a.top ? (y - a.top) / (b.top - a.top) : 0
  return a.line + Math.max(0, Math.min(1, t)) * (b.line - a.line)
}
function scrollRenderedToLine(box: HTMLElement, line: number, lines: number) {
  const anchors = anchorsOf(box)
  if (!anchors.length) return
  let i = anchors.findLastIndex((a) => a.line <= line)
  if (i === -1) i = 0
  const a = anchors[i]
  const b = anchors[i + 1] ?? { line: lines, top: box.scrollHeight }
  const t = b.line > a.line ? (line - a.line) / (b.line - a.line) : 0
  setScroll(box, a.top + Math.max(0, Math.min(1, t)) * (b.top - a.top))
}

// Where you were (editor/viewPlace.ts): opening, the rendered view starts at
// the line the editor was last at; scrolling, it records its own for the
// editor to start from when the rendered tab closes.
function usePlace(documentId: string, scroller: React.RefObject<HTMLDivElement | null>, blocks: RenderedBlock[] | null, saved: string) {
  const placed = useRef(false)
  useEffect(() => {
    const box = scroller.current
    if (!box || !blocks?.length) return
    const lines = (openContent(documentId) ?? saved).split('\n').length
    if (!placed.current) {
      placed.current = true
      const line = placeFor(documentId, 'rendered')
      if (line !== undefined && line > 0) scrollRenderedToLine(box, line, lines)
    }
    const record = () => rememberPlace(documentId, renderedTopLine(box, lines), 'rendered')
    box.addEventListener('scroll', record, { passive: true })
    return () => box.removeEventListener('scroll', record)
  }, [documentId, scroller, blocks, saved])
}

function useScrollSync(documentId: string, scroller: React.RefObject<HTMLDivElement | null>, blocks: RenderedBlock[] | null) {
  // Re-bind when panes change: editors of this document come and go.
  const panes = useWorkspace((s) => s.panes)
  const [views, setViews] = useState<EditorView[]>([])
  useEffect(() => {
    // After the panes' editors have mounted.
    const id = setTimeout(() => setViews(viewsOf(documentId)))
    return () => clearTimeout(id)
  }, [documentId, panes])

  useEffect(() => {
    const box = scroller.current
    if (!box || !blocks || views.length === 0) return
    const fromEditor = (view: EditorView) => () => {
      if (isEcho(view.scrollDOM)) return
      for (const other of views) if (other !== view && other.dom.isConnected) scrollEditorToLine(other, topLine(view))
      if (atBottom(view.scrollDOM)) return toBottom(box)
      if (view.scrollDOM.scrollTop <= 0) return setScroll(box, 0)
      const line = topLine(view)
      const anchors = anchorsOf(box)
      if (!anchors.length) return
      let i = anchors.findLastIndex((a) => a.line <= line)
      if (i === -1) i = 0
      const a = anchors[i]
      const b = anchors[i + 1] ?? { line: view.state.doc.lines, top: box.scrollHeight }
      const t = b.line > a.line ? (line - a.line) / (b.line - a.line) : 0
      setScroll(box, a.top + Math.max(0, Math.min(1, t)) * (b.top - a.top))
    }

    const fromRendered = () => {
      if (isEcho(box)) return
      const live = views.filter((v) => v.dom.isConnected)
      if (atBottom(box)) return live.forEach((v) => toBottom(v.scrollDOM))
      if (box.scrollTop <= 0) return live.forEach((v) => setScroll(v.scrollDOM, 0))
      const anchors = anchorsOf(box)
      if (!anchors.length) return
      const y = box.scrollTop
      let i = anchors.findLastIndex((a) => a.top <= y)
      if (i === -1) i = 0
      for (const v of live) {
        const a = anchors[i]
        const b = anchors[i + 1] ?? { line: v.state.doc.lines, top: box.scrollHeight }
        const t = b.top > a.top ? (y - a.top) / (b.top - a.top) : 0
        scrollEditorToLine(v, a.line + Math.max(0, Math.min(1, t)) * (b.line - a.line))
      }
    }

    const handlers = views.map((v) => [v, fromEditor(v)] as const)
    for (const [v, h] of handlers) v.scrollDOM.addEventListener('scroll', h)
    box.addEventListener('scroll', fromRendered)
    return () => {
      for (const [v, h] of handlers) v.scrollDOM.removeEventListener('scroll', h)
      box.removeEventListener('scroll', fromRendered)
    }
  }, [scroller, blocks, views])
}
