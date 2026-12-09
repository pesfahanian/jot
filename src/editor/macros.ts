import { autocompletion, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete'
import { syntaxTree } from '@codemirror/language'
import { EditorView } from '@codemirror/view'
import { MACROS } from '@/lib/macros'

// A backslash at the start of a line offers Jot's macros (owner, round 7):
// a small list, each with what it does, narrowed as you type. Nowhere else
// does anything pop up — mid-line, in code, or after any other character
// the editor stays quiet. Keys are the vscode keymap's own (editor/
// keymap.ts): arrows move, Enter or Tab take one, Esc closes.
const AT_LINE_START = /^[ \t]*(\\[a-z]*)$/

function macroSource(ctx: CompletionContext): CompletionResult | null {
  const line = ctx.state.doc.lineAt(ctx.pos)
  const m = AT_LINE_START.exec(line.text.slice(0, ctx.pos - line.from))
  if (!m) return null
  const from = ctx.pos - m[1].length
  if (/Code|CodeText|CodeBlock|FencedCode/.test(syntaxTree(ctx.state).resolveInner(from, 1).name)) return null
  return {
    from,
    options: MACROS.map((macro, i) => ({
      label: macro.name,
      detail: macro.does,
      // \center takes the line it centres: a space, ready for it.
      apply: macro.alone ? macro.name : `${macro.name} `,
      boost: -i,
    })),
    validFor: /^\\[a-z]*$/,
  }
}

const macroMenuTheme = EditorView.theme({
  // Laid out as Jot's menus (components/ui/dropdown-menu): popover surface,
  // the floating border, rows of 12.5px text; flat, no shadow.
  '.cm-tooltip.cm-tooltip-autocomplete': {
    background: 'var(--popover)',
    color: 'var(--popover-foreground)',
    border: '1px solid var(--border-float)',
    borderRadius: 'var(--radius-panel)',
    padding: '4px',
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': { fontFamily: 'var(--font-sans)', maxHeight: 'none' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li': {
    display: 'flex',
    alignItems: 'baseline',
    gap: '12px',
    padding: '5px 10px',
    borderRadius: 'var(--radius)',
    fontSize: '12.5px',
    color: 'var(--secondary-foreground)',
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': { background: 'var(--hover-lift)', color: 'var(--foreground)' },
  '.cm-completionLabel': { fontFamily: 'var(--font-mono)', fontSize: '12px' },
  '.cm-completionMatchedText': { textDecoration: 'none', color: 'var(--foreground)' },
  '.cm-completionDetail': { fontStyle: 'normal', marginLeft: 'auto', color: 'var(--muted-foreground)' },
})

export const macroCompletion = [
  autocompletion({ override: [macroSource], icons: false, defaultKeymap: false, closeOnBlur: true }),
  macroMenuTheme,
]
