import { Prec } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import { RangeSetBuilder } from '@codemirror/state'
import { syntaxTree } from '@codemirror/language'
import { MAX_IMAGE_BYTES } from '@/lib/imageUrls'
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
