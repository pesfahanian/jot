import type { EditorView } from '@codemirror/view'

// Where you are in a document, carried between its editor and its rendered
// view (owner, 2026-12-07): each records the source line at its top as it
// scrolls, and the other, when it opens, starts there — close the rendered
// tab half-way down and the editor is half-way down too, and the other way
// round. (Side by side, the two scroll together anyway: RenderView's sync.)
// In memory only. Lines are fractional, 0-based.

type Kind = 'editor' | 'rendered'
const places = new Map<string, { line: number; from: Kind }>()

export function rememberPlace(documentId: string, line: number, from: Kind) {
  places.set(documentId, { line, from })
}

// The place the other kind of view last left this document at, if it was
// the other kind that moved last.
export function placeFor(documentId: string, kind: Kind): number | undefined {
  const p = places.get(documentId)
  return p && p.from !== kind ? p.line : undefined
}

// The editor's top visible line as a fractional, 0-based line number.
export function topLine(view: EditorView): number {
  const y = view.scrollDOM.scrollTop - view.documentPadding.top
  const block = view.lineBlockAtHeight(Math.max(0, y))
  const line = view.state.doc.lineAt(block.from).number - 1
  return line + Math.min(1, Math.max(0, (y - block.top) / Math.max(1, block.height)))
}
