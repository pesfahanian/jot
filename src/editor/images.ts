import { Compartment, Prec, StateField, type EditorState } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import { RangeSetBuilder } from '@codemirror/state'
import { foldedRanges, syntaxTree } from '@codemirror/language'
import { directionOf } from '@/lib/direction'
import { IMAGE_SCHEME, MAX_IMAGE_BYTES, imageUrl } from '@/lib/imageUrls'
import { useWorkspace } from '@/state/workspace'

// Pasting or dropping an image into the editor (owner, round 8). An image
// copied from a web page keeps its address: ![alt](https://…), nothing
// stored. Anything else — a screenshot, an image from Preview or Finder —
// is stored in the browser (lib/images.ts) and referred to as
// ![alt](img:<id>). A paste that also carries text (cells from a
// spreadsheet, a passage from a word processor) pastes the text, as before.

const isImage = (f: File) => f.type.startsWith('image/')

// The one web image in copied HTML, if that's all it is.
export function webImage(html: string): { src: string; alt: string } | null {
  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)]
  if (imgs.length !== 1) return null
  const attr = (name: string) => imgs[0][0].match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'))
  const src = attr('src')
  const url = src?.[2] ?? src?.[3] ?? ''
  if (!/^https:\/\/\S+$/i.test(url)) return null
  const alt = attr('alt')
  return { src: url.replace(/&amp;/g, '&'), alt: (alt?.[2] ?? alt?.[3] ?? '').replace(/[[\]\n]/g, ' ').trim() }
}

// Alt text from a file's name; a clipboard image's generic "image.png" says
// nothing, so it's just "image".
export function altFor(name: string): string {
  const base = name.replace(/\.[a-z0-9]+$/i, '').replace(/[[\]\n]/g, ' ').trim()
  return !base || /^image$/i.test(base) ? 'image' : base
}

function tooLarge() {
  useWorkspace.getState().showToast({ kind: 'notice', id: Date.now(), lead: 'image not added', detail: 'Jot keeps images up to 10 MB' })
}

async function insertImages(view: EditorView, files: File[], at: number) {
  const kept = files.filter((f) => f.size <= MAX_IMAGE_BYTES)
  if (kept.length < files.length) tooLarge()
  if (!kept.length) return
  const before = view.state.doc
  const { storeImage } = await import('@/lib/images')
  const refs: string[] = []
  for (const f of kept) refs.push(`![${altFor(f.name)}](img:${await storeImage(f)})`)
  // The text may have changed while the images were stored: then they go
  // where the cursor is now.
  const pos = view.state.doc === before ? at : view.state.selection.main.head
  insert(view, refs.join('\n'), pos, view.state.doc === before ? view.state.selection.main : null)
}

function insert(view: EditorView, text: string, at: number, sel: { from: number; to: number } | null) {
  const range = sel && sel.from <= at && at <= sel.to ? sel : { from: at, to: at }
  view.dispatch({
    changes: { from: range.from, to: range.to, insert: text },
    selection: { anchor: range.from + text.length },
    userEvent: 'input.paste',
    scrollIntoView: true,
  })
}

export const imageInput = Prec.high(
  EditorView.domEventHandlers({
    paste(event, view) {
      const data = event.clipboardData
      if (!data || view.state.readOnly) return false
      const files = [...data.files].filter(isImage)
      if (!files.length || data.getData('text/plain').trim()) return false
      event.preventDefault()
      const web = webImage(data.getData('text/html'))
      const { from } = view.state.selection.main
      if (web) insert(view, `![${web.alt || 'image'}](${web.src})`, from, view.state.selection.main)
      else void insertImages(view, files, from)
      return true
    },
    // Image files dropped on the editor go in where they're dropped; any
    // other file is left to the window's import (editor/keymap.ts
    // declineFileDrops, Shell).
    drop(event, view) {
      const files = [...(event.dataTransfer?.files ?? [])].filter(isImage)
      if (!files.length || view.state.readOnly) return false
      const at = view.posAtCoords({ x: event.clientX, y: event.clientY }) ?? view.state.selection.main.head
      void insertImages(view, files, at)
      // Still bubbles: other files in the same drop are imported.
      return true
    },
  }),
)

// The reference is an instruction, not text: dimmed, as the macros are.
const STORED_REF = /!\[[^\]\n]*\]\(img:[a-z0-9]+\)/gi
// The whole reference, colours of its parts included, in the macros' grey.
const dim = Decoration.mark({ class: 'cm-jot-imgref' })
const dimTheme = EditorView.baseTheme({ '.cm-jot-imgref, .cm-jot-imgref *': { color: 'var(--ink-tertiary) !important' } })
function storedRefs(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>()
  for (const { from, to } of view.visibleRanges) {
    const text = view.state.doc.sliceString(from, to)
    for (const m of text.matchAll(STORED_REF)) {
      const start = from + m.index!
      if (/Code/.test(syntaxTree(view.state).resolveInner(start, 1).name)) continue
      builder.add(start, start + m[0].length, dim)
    }
  }
  return builder.finish()
}
const storedRefPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = storedRefs(view)
    }
    update(u: ViewUpdate) {
      if (u.docChanged || u.viewportChanged || syntaxTree(u.startState) !== syntaxTree(u.state)) this.decorations = storedRefs(u.view)
    }
  },
  { decorations: (v) => v.decorations },
)
export const storedImageRefs = [storedRefPlugin, dimTheme]

// Previews (owner, round 8): under a line with images in it, each one small
// — at most 160px tall — stored ones and web ones alike; the reference
// above it stays as it is. Not text: the cursor goes round it, and copying,
// search and counts never see it. A click on it puts the cursor at the end
// of its line. An image that's missing or won't load shows nothing here
// (the rendered view has the placeholder). A setting, on unless turned off
// (settings → editor).
const IMAGE_REF = /!\[[^\]\n]*\]\(\s*<?(img:[a-z0-9]+|https:\/\/[^\s)>]+)>?(?:\s+(?:"[^"\n]*"|'[^'\n]*'))?\s*\)/gi

class Previews extends WidgetType {
  readonly srcs: string[]
  readonly rtl: boolean
  constructor(srcs: string[], rtl: boolean) {
    super()
    this.srcs = srcs
    this.rtl = rtl
  }
  eq(other: Previews) {
    return other.rtl === this.rtl && other.srcs.join('\n') === this.srcs.join('\n')
  }
  toDOM(view: EditorView) {
    const row = document.createElement('div')
    row.className = 'cm-jot-previews'
    if (this.rtl) row.dir = 'rtl'
    row.setAttribute('aria-hidden', 'true')
    for (const src of this.srcs) {
      const img = document.createElement('img')
      img.alt = ''
      img.decoding = 'async'
      img.referrerPolicy = 'no-referrer'
      img.draggable = false
      img.hidden = true
      img.addEventListener('load', () => ((img.hidden = false), view.requestMeasure()))
      img.addEventListener('error', () => ((img.hidden = true), view.requestMeasure()))
      row.append(img)
      const stored = IMAGE_SCHEME.exec(src)
      if (!stored) {
        img.src = src
        continue
      }
      const url = imageUrl(stored[1])
      if (url) img.src = url
      else if (url === undefined)
        void import('@/lib/images')
          .then(({ loadImages }) => loadImages(`](${src})`))
          .then(() => {
            const loaded = imageUrl(stored[1])
            if (loaded) img.src = loaded
          })
    }
    row.addEventListener('mousedown', (e) => {
      e.preventDefault()
      const pos = view.posAtDOM(row)
      const line = view.state.doc.lineAt(Math.max(0, Math.min(pos, view.state.doc.length)))
      view.dispatch({ selection: { anchor: line.to } })
      view.focus()
    })
    return row
  }
  // Clicks are this widget's own (above); the editor leaves them alone.
  ignoreEvent() {
    return true
  }
}

function previews(state: EditorState): DecorationSet {
  const text = state.doc.toString()
  if (!text.includes('](')) return Decoration.none
  const tree = syntaxTree(state)
  const byLine = new Map<number, string[]>()
  for (const m of text.matchAll(IMAGE_REF)) {
    if (/Code/.test(tree.resolveInner(m.index!, 1).name)) continue
    const line = state.doc.lineAt(m.index!)
    const list = byLine.get(line.number) ?? []
    list.push(m[1].replace(/^img:/i, 'img:'))
    byLine.set(line.number, list)
  }
  const builder = new RangeSetBuilder<Decoration>()
  // A folded section hides its previews: the fold ends where its last line
  // does, so a preview there would sit outside it.
  const folded = foldedRanges(state)
  for (const [n, srcs] of byLine) {
    const line = state.doc.line(n)
    let hidden = false
    folded.between(line.to, line.to, (from, to) => {
      if (from < line.to && to >= line.to) hidden = true
    })
    if (hidden) continue
    builder.add(line.to, line.to, Decoration.widget({ widget: new Previews(srcs, directionOf(line.text) === 'rtl'), block: true, side: 1 }))
  }
  return builder.finish()
}

const previewField = StateField.define<DecorationSet>({
  create: previews,
  update(deco, tr) {
    const changed = tr.docChanged || syntaxTree(tr.startState) !== syntaxTree(tr.state) || foldedRanges(tr.startState) !== foldedRanges(tr.state)
    return changed ? previews(tr.state) : deco
  },
  provide: (f) => EditorView.decorations.from(f),
})

const previewTheme = EditorView.baseTheme({
  '.cm-jot-previews': { display: 'flex', flexWrap: 'wrap', gap: '8px', padding: '4px 0 6px', cursor: 'pointer' },
  '.cm-jot-previews img': { display: 'block', maxHeight: '160px', maxWidth: '100%', borderRadius: '4px', objectFit: 'contain' },
  '.cm-jot-previews img[hidden]': { display: 'none' },
  // Nothing loaded (missing, broken, still on its way): no gap either.
  '.cm-jot-previews:not(:has(img:not([hidden])))': { display: 'none' },
})

export const previewCompartment = new Compartment()
export const previewsFor = (on: boolean) => (on ? [previewField, previewTheme] : [])

