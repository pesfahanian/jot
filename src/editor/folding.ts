import { codeFolding, ensureSyntaxTree, foldEffect, foldedRanges, foldService, syntaxTree, unfoldEffect } from '@codemirror/language'
import { RangeSetBuilder, type EditorState, type Extension } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from '@codemirror/view'

// Folding sections by their headings (owner, round 8). Only headings fold —
// not paragraphs, lists, code or tables, which lang-markdown's parser would
// also offer: a heading's section runs to the next heading of the same or a
// higher level, as in VSCode's outline. A triangle in the margin just left
// of the heading's text (inside the line's own padding, so nothing moves)
// shows while the line is hovered, and stays while the section is folded.
// Folds live in the editor's state: kept while the document is open, gone
// on reload, and separate from the rendered view's (owner).

export interface Section {
  // The heading's line start, and its level (1 for #).
  line: number
  level: number
  // What folds: from the end of the heading to the end of the section.
  from: number
  to: number
}

const HEADING = /^(?:ATX|Setext)Heading(\d)$/

// Every top-level heading's section, in order. Headings inside a quote or
// a list item don't fold.
export function sectionsOf(state: EditorState, complete = false): Section[] {
  const tree = (complete && ensureSyntaxTree(state, state.doc.length, 500)) || syntaxTree(state)
  const tops: { from: number; to: number; level: number | null }[] = []
  for (let n = tree.topNode.firstChild; n; n = n.nextSibling) {
    const m = HEADING.exec(n.type.name)
    tops.push({ from: n.from, to: n.to, level: m ? Number(m[1]) : null })
  }
  const out: Section[] = []
  tops.forEach((h, i) => {
    if (h.level == null) return
    let end = h.to
    for (let j = i + 1; j < tops.length; j++) {
      const next = tops[j]
      if (next.level != null && next.level <= h.level) break
      end = next.to
    }
    const from = state.doc.lineAt(h.to).to
    if (end > from) out.push({ line: state.doc.lineAt(h.from).from, level: h.level, from, to: end })
  })
  return out
}

const isFolded = (state: EditorState, s: Section) => {
  let found = false
  foldedRanges(state).between(s.from, s.from, (from, to) => {
    if (from === s.from && to === s.to) found = true
  })
  return found
}

// The editor's own fold-at-cursor keys (⌥⌘[ / ⌥⌘]) fold the section of
// the heading the cursor is on, and nothing else.
const headingFolds = foldService.of((state, lineStart) => {
  const s = sectionsOf(state).find((x) => x.line === lineStart)
  return s ? { from: s.from, to: s.to } : null
})

class Triangle extends WidgetType {
  readonly folded: boolean
  constructor(folded: boolean) {
    super()
    this.folded = folded
  }
  eq(other: Triangle) {
    return other.folded === this.folded
  }
  toDOM() {
    const el = document.createElement('span')
    el.className = `cm-jot-fold${this.folded ? ' cm-jot-folded' : ''}`
    el.setAttribute('aria-label', this.folded ? 'unfold section' : 'fold section')
    el.title = this.folded ? 'unfold' : 'fold'
    // A chevron, down while open, right (or left in a right-to-left line,
    // by CSS) while folded.
    el.innerHTML = '<svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path d="M2.5 3.75 5 6.25 7.5 3.75" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    return el
  }
  ignoreEvent(e: Event) {
    return e.type !== 'mousedown'
  }
}

function triangles(view: EditorView): DecorationSet {
  const b = new RangeSetBuilder<Decoration>()
  const { from, to } = view.viewport
  for (const s of sectionsOf(view.state)) {
    if (s.line < from || s.line > to) continue
    b.add(s.line, s.line, Decoration.widget({ widget: new Triangle(isFolded(view.state, s)), side: -1 }))
  }
  return b.finish()
}

const foldChanged = (u: ViewUpdate) => u.transactions.some((t) => t.effects.some((e) => e.is(foldEffect) || e.is(unfoldEffect)))

const trianglePlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = triangles(view)
    }
    update(u: ViewUpdate) {
      if (u.docChanged || u.viewportChanged || foldChanged(u) || syntaxTree(u.startState) !== syntaxTree(u.state)) this.decorations = triangles(u.view)
    }
  },
  {
    decorations: (p) => p.decorations,
    eventHandlers: {
      mousedown(e, view) {
        const el = (e.target as Element).closest?.('.cm-jot-fold')
        if (!el) return false
        const s = sectionsOf(view.state).find((x) => x.line === view.state.doc.lineAt(view.posAtDOM(el)).from)
        if (!s) return false
        e.preventDefault()
        view.dispatch({ effects: isFolded(view.state, s) ? unfoldEffect.of({ from: s.from, to: s.to }) : foldEffect.of({ from: s.from, to: s.to }) })
        return true
      },
    },
  },
)

// Fold every section — nested ones too, so opening a chapter shows its
// sections still folded, as VSCode does.
export function foldAllSections(view: EditorView): boolean {
  const effects = sectionsOf(view.state, true)
    .filter((s) => !isFolded(view.state, s))
    .map((s) => foldEffect.of({ from: s.from, to: s.to }))
  if (effects.length) view.dispatch({ effects })
  return true
}

export function unfoldAllSections(view: EditorView): boolean {
  const effects: ReturnType<typeof unfoldEffect.of>[] = []
  foldedRanges(view.state).between(0, view.state.doc.length, (from, to) => {
    effects.push(unfoldEffect.of({ from, to }))
  })
  if (effects.length) view.dispatch({ effects })
  return true
}

// Fold level N (⌘K then N): every section of a level-N heading folds, so
// the headings above it and level N's own stay in view.
export function foldLevel(view: EditorView, level: number): boolean {
  const sections = sectionsOf(view.state, true)
  const effects = [
    ...sections.filter((s) => s.level < level && isFolded(view.state, s)).map((s) => unfoldEffect.of({ from: s.from, to: s.to })),
    ...sections.filter((s) => s.level === level && !isFolded(view.state, s)).map((s) => foldEffect.of({ from: s.from, to: s.to })),
  ]
  if (effects.length) view.dispatch({ effects })
  return true
}

const theme = EditorView.theme({
  // Just left of the heading's text, in the line's padding: takes no room.
  '.cm-jot-fold': {
    position: 'absolute',
    transform: 'translateX(calc(-100% - 2px))',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '12px',
    height: '1lh',
    color: 'var(--ink-tertiary)',
    cursor: 'pointer',
    opacity: '0',
    userSelect: 'none',
  },
  '.cm-jot-fold:dir(rtl)': { transform: 'translateX(calc(100% + 2px))' },
  '.cm-jot-fold.cm-jot-folded svg': { transform: 'rotate(-90deg)' },
  '.cm-jot-fold.cm-jot-folded:dir(rtl) svg': { transform: 'rotate(90deg)' },
  '.cm-line:hover .cm-jot-fold, .cm-jot-fold.cm-jot-folded': { opacity: '1' },
  '.cm-jot-fold:hover': { color: 'var(--foreground)' },
  '.cm-foldPlaceholder': {
    margin: '0 6px',
    padding: '0 5px',
    border: '1px solid var(--border-strong)',
    borderRadius: '4px',
    background: 'transparent',
    color: 'var(--ink-tertiary)',
    fontFamily: 'var(--font-sans)',
    fontSize: '11px',
    cursor: 'pointer',
  },
  '.cm-foldPlaceholder:hover': { color: 'var(--foreground)' },
})

export const sectionFolding: Extension = [codeFolding({ placeholderText: '…' }), headingFolds, trianglePlugin, theme]
