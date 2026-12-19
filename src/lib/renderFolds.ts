// Folding sections in the rendered view (owner, round 8), as pure moves on
// its blocks (lib/render.ts renderBlocks): which blocks are headings, and
// which blocks a set of folds hides. A section runs from its heading to the
// next heading of the same or a higher level, as in the editor
// (editor/folding.ts).
//
// A fold is kept by the heading's key — its level, its text and which of
// the headings with that text it is — so it stays put while the text
// around it changes, as the editor beside it is typed in.

export interface BlockHeading {
  level: number
  key: string
}

// A heading block: <h2 …>, or one centred by \center.
const HEADING = /^\s*(?:<div class="jot-center">\s*)?<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/

const text = (html: string) =>
  html
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()

export function headingsOf(blocks: readonly { html: string }[]): (BlockHeading | null)[] {
  const seen = new Map<string, number>()
  return blocks.map((b) => {
    const m = HEADING.exec(b.html)
    if (!m) return null
    const level = Number(m[1])
    const base = `${level}:${text(m[2])}`
    const n = seen.get(base) ?? 0
    seen.set(base, n + 1)
    return { level, key: `${base}#${n}` }
  })
}

// Which blocks show: everything but what a folded heading's section holds.
// A folded heading itself shows.
export function shownBlocks(heads: readonly (BlockHeading | null)[], folded: ReadonlySet<string>): boolean[] {
  let hiding: number | null = null
  return heads.map((h) => {
    if (hiding !== null) {
      if (!h || h.level > hiding) return false
      hiding = null
    }
    if (h && folded.has(h.key)) hiding = h.level
    return true
  })
}

// Whether a heading's section holds anything to fold.
export function foldable(heads: readonly (BlockHeading | null)[], i: number): boolean {
  const h = heads[i]
  if (!h || i + 1 >= heads.length) return false
  const next = heads[i + 1]
  return !next || next.level > h.level
}
