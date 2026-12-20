// Which words of a document the spell-checker looks at (editor/spelling.ts),
// kept apart from the editor so the gate (spelling-fixtures/eval.ts)
// picks the docs' words exactly as the editor does.

// Latin words, apostrophes (straight or curly) and accented letters in them
// — English too since the round 8 run-in: "doesn’t" was checked as
// "doesn", "café" as "caf". An accent typed as a combining mark (NFD, as
// some keyboards and pasted text give it) and a soft hyphen are part of the
// word too (spelling hammer): "résumé" in NFD was checked as "re" and
// "sume".
export const LATIN_WORD = /\p{Script=Latin}[\p{Script=Latin}\p{M}\u00ad]*(?:['’]\p{Script=Latin}[\p{Script=Latin}\p{M}\u00ad]*)*/gu
// Farsi and Arabic: letters and their marks, joined by the ZWNJ; never digits.
export const ARABIC_WORD = /(?:(?=\p{Script=Arabic})[\p{L}\p{M}])+(?:\u200c(?:(?=\p{Script=Arabic})[\p{L}\p{M}])+)*/gu

// A Latin word as the dictionaries spell it: accents composed (NFC), soft
// hyphens gone.
export const checkedForm = (word: string) => word.replace(/\u00ad/g, '').normalize('NFC')

// Syntax never checked: code, links' addresses, HTML.
export const SKIP_NODES = new Set(['InlineCode', 'FencedCode', 'CodeBlock', 'URL', 'Autolink', 'LinkLabel', 'HTMLTag', 'HTMLBlock', 'CodeText', 'CodeInfo'])

// A LaTeX-style command (\newpage), not a word; nor one glued to a slash,
// underscore, digit or a file name's dot (Cmd/Ctrl, snake_case, file.ts) —
// code-like, left alone as code is.
export const codeLike = (text: string, from: number, to: number) => {
  const before = text[from - 1] ?? ''
  const after = text[to] ?? ''
  return /[\\/_@#\d]/.test(before) || /[/_@\d]/.test(after) || (after === '.' && /[A-Za-z]/.test(text[to + 1] ?? '')) || (before === '.' && /[A-Za-z]/.test(text[from - 2] ?? ''))
}

// Maths, by the renderer's own rules (lib/math.ts): $…$ inline (the opening
// $ not followed by a space, the closing one not preceded by one nor
// followed by a digit, so "$5 and $10" stays text) and $$…$$, inline or as
// a block over several lines. Before the spelling hammer any $ hid the rest
// of its line ("costs $5, teh" went unchecked) and a block's lines were
// checked ("pmatrix").
const INLINE_MATHS = /\$\$(?!\s)[^$]+?(?<!\s)\$\$|\$(?![\s$])(?:\\.|[^\\$\n])+?(?<!\s)\$(?!\d)/g
const BLOCK_MATHS = /^\$\$[ \t]*\n?[\s\S]+?\n?[ \t]*\$\$[ \t]*$/gm

// The maths in a text, as [from, to) ranges.
export function mathsRanges(text: string): [number, number][] {
  if (!text.includes('$')) return []
  const out: [number, number][] = []
  for (const m of text.matchAll(BLOCK_MATHS)) out.push([m.index, m.index + m[0].length])
  for (const m of text.matchAll(INLINE_MATHS)) if (!out.some(([f, t]) => m.index >= f && m.index < t)) out.push([m.index, m.index + m[0].length])
  return out.sort((a, b) => a[0] - b[0])
}
export const inRanges = (ranges: readonly [number, number][], pos: number) => ranges.some(([f, t]) => pos >= f && pos < t)
