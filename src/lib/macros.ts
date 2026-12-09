// Jot's macros (owner): LaTeX-style instructions on a line of their own, or
// at a line's start. lib/render.ts turns them into layout for the rendered
// view and the PDF; the editor dims them (editor/theme.ts) and offers them
// when a line starts with a backslash (editor/macros.ts); the guide card
// lists them. One list for all three.
export interface Macro {
  name: string
  // What it does, in a few words.
  does: string
  // Alone on its line (\newpage), or followed by the line it acts on
  // (\center Title).
  alone: boolean
}

export const MACROS: readonly Macro[] = [
  { name: '\\newpage', does: 'start a new page in the PDF', alone: true },
  { name: '\\center', does: 'centre the rest of the line', alone: false },
  { name: '\\blank', does: 'an empty line of space', alone: true },
]
