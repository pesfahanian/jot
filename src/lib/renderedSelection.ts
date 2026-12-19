import { markdownLanguage } from '@codemirror/lang-markdown'

// Annotating from the rendered view (owner, round 8): a selection there is
// mapped back to the source, block by block, so a highlight, underline or
// note made over the rendered text lands on the same words in the editor.
//
// A rendered block's text is lined up against the source of the lines it
// came from: only the source characters that show as text count — markup
// (heading marks, emphasis, link targets, table bars, escapes, macros) and
// maths are left out — and each rendered character takes the next source
// character equal to it. Whitespace on either side is passed over, so soft
// line breaks and spacing don't matter. A block's mistakes stay in that
// block. Maths, diagrams, image alt text and the view's own buttons are
// left out of the rendered side (blockText in RenderView).

// Source nodes whose text never shows as text.
const HIDDEN = new Set([
  'HeaderMark',
  'EmphasisMark',
  'CodeMark',
  'CodeInfo',
  'QuoteMark',
  'ListMark',
  'TaskMarker',
  'StrikethroughMark',
  'TableDelimiter',
  'HardBreak',
  'HTMLTag',
  'Comment',
  'CommentBlock',
  'ProcessingInstruction',
  'LinkReference',
  'Image',
])

// The source positions, within [from, to) of the text, whose character can
// show as rendered text, in order.
export function visiblePositions(text: string, from = 0, to = text.length): number[] {
  const hidden = new Uint8Array(to - from)
  const hide = (a: number, b: number) => hidden.fill(1, Math.max(0, a - from), Math.max(0, Math.min(to, b) - from))
  markdownLanguage.parser.parse(text.slice(from, to)).iterate({
    enter: (n) => {
      const [a, b] = [n.from + from, n.to + from]
      if (HIDDEN.has(n.name)) {
        hide(a, b)
        return false
      }
      // A link's target and title, not its text; an autolink's address
      // shows, its brackets don't.
      if ((n.name === 'URL' || n.name === 'LinkTitle' || n.name === 'LinkLabel') && n.node.parent?.name === 'Link') hide(a, b)
      if (n.name === 'LinkMark') hide(a, b)
      // \* shows as *.
      if (n.name === 'Escape') hide(a, a + 1)
      // &amp; shows as one character: match it by its first.
      if (n.name === 'Entity') hide(a + 1, b)
    },
  })
  const slice = text.slice(from, to)
  // Maths, rendered by KaTeX, which the rendered side leaves out.
  for (const m of slice.matchAll(/^\$\$[\s\S]*?^\$\$|\$\$[^\n$]+\$\$|\$[^$\s][^$\n]*?\$/gm)) hidden.fill(1, m.index, m.index + m[0].length)
  // Jot's macros (lib/macros.ts).
  for (const m of slice.matchAll(/^[ \t]*\\(?:center\b[ \t]*|newpage[ \t]*$|blank[ \t]*$)/gm)) hidden.fill(1, m.index, m.index + m[0].length)
  const out: number[] = []
  for (let i = 0; i < hidden.length; i++) if (!hidden[i] && !/\s/.test(slice[i])) out.push(i + from)
  return out
}

// How far the next match may be from the last: past a long link target, not
// across the block.
const REACH = 4000

// For each offset into the rendered text (0 … length), the source position
// a selection starting there begins at, and one ending there ends at.
export function alignBlock(rendered: string, text: string, visible: number[]): { start: number[]; end: number[] } {
  const start: number[] = []
  const end: number[] = []
  let v = 0
  // After the last match: where an unmatched character's place is.
  let lastEnd = visible.length ? visible[0] : 0
  const next = () => (v < visible.length ? visible[v] : lastEnd)
  end.push(next())
  for (let k = 0; k < rendered.length; k++) {
    const c = rendered[k]
    let w = v
    if (!/\s/.test(c)) while (w < visible.length && w - v < REACH && text[visible[w]] !== c) w++
    if (!/\s/.test(c) && w < visible.length && text[visible[w]] === c) {
      start.push(visible[w])
      v = w + 1
      lastEnd = visible[w] + 1
    } else start.push(next())
    end.push(lastEnd)
  }
  start.push(next())
  return { start, end }
}
