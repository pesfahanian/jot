import { StateEffect, type Extension } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import { pageLabels, type PageBreak } from '@/lib/pageBreaks'
import { pageBreaksStale, usePageBreaks, watchPageBreaks } from '@/state/pageBreaks'

// Where each printed page starts, in the editor (state/pageBreaks.ts): a
// thin rule over the line, with "page N" at its end — a line decoration, so
// no text moves. "within": the page starts part way through that block.
// An edit clears them at once; they return, worked out again, once typing
// pauses (state/pageBreaks.ts).

const refresh = StateEffect.define<null>()

function build(view: EditorView, breaks: readonly PageBreak[] | undefined): DecorationSet {
  if (!breaks?.length) return Decoration.none
  const doc = view.state.doc
  const ranges = []
  for (const [line, label] of pageLabels(breaks)) {
    if (line + 1 > doc.lines) continue
    ranges.push(Decoration.line({ class: 'cm-jot-pagestart', attributes: { 'data-page': label } }).range(doc.line(line + 1).from))
  }
  return Decoration.set(ranges, true)
}

export function pageBreaksExtension(documentId: string): Extension {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet
      off: () => void
      unwatch: () => void
      constructor(view: EditorView) {
        this.decorations = build(view, usePageBreaks.getState().byDoc[documentId])
        this.unwatch = watchPageBreaks(documentId)
        let last = usePageBreaks.getState().byDoc[documentId]
        this.off = usePageBreaks.subscribe((s) => {
          const now = s.byDoc[documentId]
          if (now === last) return
          last = now
          queueMicrotask(() => view.dom.isConnected && view.dispatch({ effects: refresh.of(null) }))
        })
      }
      update(u: ViewUpdate) {
        if (u.transactions.some((tr) => tr.effects.some((e) => e.is(refresh)))) {
          this.decorations = build(u.view, usePageBreaks.getState().byDoc[documentId])
          return
        }
        if (u.docChanged) {
          this.decorations = Decoration.none
          pageBreaksStale(documentId)
        }
      }
      destroy() {
        this.off()
        this.unwatch()
      }
    },
    { decorations: (v) => v.decorations },
  )
}
