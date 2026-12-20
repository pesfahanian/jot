import { openContent } from '@/editor/sessions'
import { alignBlock, visiblePositions } from '@/lib/renderedSelection'
import type { Anchor } from './overlays'

// The selection in a rendered view, in source terms (owner, round 8), for
// highlighting, underlining, notes and translation from there
// (state/annotate.ts). Each rendered view offers its document, the text it
// rendered and its blocks' first lines; the mapping is lib/renderedSelection.ts.

interface Rendered {
  documentId: string
  // The text the blocks on screen were rendered from.
  text: () => string | null
  // Each rendered block's first source line, in order (folded ones too).
  lines: () => number[]
}
const views = new Map<HTMLElement, Rendered>()

export function offerRenderedText(el: HTMLElement, rendered: Rendered) {
  views.set(el, rendered)
  return () => void views.delete(el)
}

// Rendered text the source has no part in, left out on this side: maths,
// diagrams, a missing image's alt text, the view's own buttons.
const SKIP = '.katex, .jot-diagram, .jot-diagram-error, .jot-img-missing, button, svg, .jot-footnote, [aria-hidden="true"]'

function textNodes(block: HTMLElement): Text[] {
  const out: Text[] = []
  const walk = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const skip = n.parentElement?.closest(SKIP)
    if (!skip || !block.contains(skip)) out.push(n as Text)
  }
  return out
}

// How many characters of the block's text come before a point in it.
function offsetIn(nodes: Text[], node: Node, offset: number): number {
  const at = document.createRange()
  at.setStart(node, offset)
  let n = 0
  for (const t of nodes) {
    if (t === node) return n + offset
    // Wholly before the point: counted; otherwise, done.
    if (at.comparePoint(t, t.length) < 0) n += t.length
    else break
  }
  return n
}

const lineStarts = (text: string) => {
  const out = [0]
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) out.push(i + 1)
  return out
}

export interface RenderedSelection {
  documentId: string
  from: number
  to: number
  // The whole source text, as the editor's selection gives it.
  text: string
  // What's selected, as shown (for copying).
  shown: string
  anchor: Anchor
}

export function renderedSelection(): RenderedSelection | null {
  const sel = window.getSelection()
  if (!sel || sel.isCollapsed || !sel.rangeCount) return null
  const range = sel.getRangeAt(0)
  const host = (range.commonAncestorContainer instanceof Element ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement)?.closest<HTMLElement>('[data-rendered-doc]')
  const view = host && views.get(host)
  if (!view) return null
  const text = view.text()
  // Only while the view shows the document as it is.
  if (text === null || text !== (openContent(view.documentId) ?? text)) return null
  const blocks = [...host.querySelectorAll<HTMLElement>('[data-line]')].filter((b) => range.intersectsNode(b))
  if (!blocks.length) return null
  const starts = lineStarts(text)
  const lines = view.lines()
  const sourceOf = (block: HTMLElement) => {
    const line = Number(block.dataset.line)
    const next = lines.find((l) => l > line)
    return [starts[line] ?? text.length, next === undefined ? text.length : (starts[next] ?? text.length)] as const
  }
  const point = (block: HTMLElement, side: 'start' | 'end') => {
    const nodes = textNodes(block)
    const rendered = nodes.map((t) => t.data).join('')
    const [from, to] = sourceOf(block)
    const map = alignBlock(rendered, text, visiblePositions(text, from, to))
    const node = side === 'start' ? range.startContainer : range.endContainer
    const inside = block.contains(node)
    const k = inside ? offsetIn(nodes, node, side === 'start' ? range.startOffset : range.endOffset) : side === 'start' ? 0 : rendered.length
    return side === 'start' ? map.start[k] : map.end[k]
  }
  const from = point(blocks[0], 'start')
  const to = point(blocks[blocks.length - 1], 'end')
  if (to <= from) return null
  const r = range.getBoundingClientRect()
  return { documentId: view.documentId, from, to, text, shown: sel.toString(), anchor: { left: r.left, top: r.top, bottom: r.bottom } }
}
