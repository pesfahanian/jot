import { highlightCode, tagHighlighter } from '@lezer/highlight'
import type { Marked, Token, TokenizerAndRendererExtension, TokensList } from 'marked'
import { CODE_GROUPS, findCodeLanguage } from './code'
import { markSource, unmarkHtml } from './annotatedSource'
import type { Annotation } from './db'
import { directionOf, lineDirections, type DirSetting } from './direction'
import { IMAGE_SCHEME, imageIdsIn, imageUrl } from './imageUrls'
import { asciiListNumbers } from './listDigits'
import { diagramHtml, loadDiagrams, type DiagramTheme } from './diagrams'
import { loadMath, mathExtension } from './math'

// The one markdown → HTML renderer, shared by the rendered pane and PDF
// export so the two never drift apart. GFM, as VSCode's preview renders it:
// tables, task lists, strikethrough, autolinks. marked loads on first use.
//
// Safety: raw HTML in a document is shown as text, never parsed — pasted
// web content can't run inside Jot, which holds the person's API keys.
// Links to anything but http(s), mailto and in-page anchors are dropped, and
// real links open in a new tab.
//
// Fenced code is coloured by its own language with the same grammars and
// colour groups as the editor (lib/code.ts), as code-* classes. A mermaid
// fence renders as its diagram (lib/diagrams.ts) and $…$ / $$…$$ as math
// (lib/math.ts) — each library loading only when a document uses it.

const codeHighlighter = tagHighlighter(CODE_GROUPS.flatMap((g) => g.tags.map((tag) => ({ tag, class: `code-${g.name}` }))))

// Grammars load asynchronously; everything a document's fences name is
// loaded before rendering, so the render itself stays synchronous.
async function loadCodeLanguages(md: string) {
  const names = new Set([...md.matchAll(/^[ \t>]*(?:`{3,}|~{3,})[ \t]*([^\s`]+)/gm)].map((m) => m[1]))
  await Promise.all([...names].map((n) => findCodeLanguage(n)?.load().catch(() => undefined)))
}

let instance: Promise<Marked> | undefined
// The theme diagrams are drawn in for the render in progress (set just
// before each synchronous parse).
let theme: DiagramTheme = 'light'
// Whether list items lay out their own text by their own script (direction
// "auto"); a forced document direction applies to every item instead.
let itemDirs = true

export interface RenderOptions {
  // Diagram colours: the rendered view follows the app theme; print is light.
  theme?: DiagramTheme
  // The document's direction setting (Farsi support). Each block takes the
  // direction lib/direction.ts gives its first line — the same answer the
  // editor shows — and only right-to-left blocks are marked, so an English
  // document renders exactly as before.
  dir?: DirSetting
  // Highlights, underlines and notes (Phase 16), drawn as spans through
  // lib/annotatedSource.ts. Notes as footnotes: the PDF's "+ notes".
  annotations?: Annotation[]
  footnotes?: boolean
}

// Farsi emphasis stays upright and goes bolder (Farsi design): Arabic-script
// runs inside <em> / <strong> get their own span, styled by script. English
// emphasis keeps its italics.
const ARABIC_RUN = /[\p{Script=Arabic}](?:(?:[\p{Script=Arabic}\p{M} ]|\u200c|\u200d)*[\p{Script=Arabic}\p{M}])?/gu
function markFarsiRuns(html: string): string {
  return html
    .split(/(<[^>]+>)/)
    .map((part) => (part.startsWith('<') ? part : part.replace(ARABIC_RUN, '<span class="jot-fa">$&</span>')))
    .join('')
}

// Everything a document needs that loads asynchronously, loaded before the
// synchronous parse: code grammars, KaTeX, drawn diagrams.
async function prepare(md: string, opts: RenderOptions): Promise<Marked> {
  const [m] = await Promise.all([load(), loadCodeLanguages(md), loadMath(md), loadDiagrams(md, opts.theme ?? 'light'), loadStoredImages(md)])
  return m
}

const SAFE_HREF = /^(https?:|mailto:|#)/i

// Images pasted into Jot (lib/images.ts), looked up before the parse so the
// image renderer can stay synchronous. The database loads only for a
// document that has one.
async function loadStoredImages(md: string) {
  if (!imageIdsIn(md).length) return
  try {
    await (await import('./images')).loadImages(md)
  } catch {
    /* no storage here (tests, a locked-down browser): placeholders */
  }
}

// What stands in for an image Jot won't or can't show: its alt text, and
// why on hover.
export const imagePlaceholder = (alt: string, src: string, why = 'only images from the web (https) are shown') =>
  `<span class="jot-img-missing" title="${escape(`${src} · ${why}`)}">${escape(alt || 'image')}</span>`
const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// \newpage on a line of its own (owner, 2026-11-15, as in LaTeX): the PDF
// starts a new page there; the rendered view shows a dashed "page break"
// line. Inside code it's just text — the code block takes the line first.
const NEWPAGE = /^[ \t]*\\newpage[ \t]*(?:\n|$)/
const pageBreak: TokenizerAndRendererExtension = {
  name: 'pagebreak',
  level: 'block',
  // Where one could begin, so it can end a paragraph above it.
  start: (src) => src.match(/^[ \t]*\\newpage[ \t]*$/m)?.index,
  tokenizer(src) {
    const m = NEWPAGE.exec(src)
    if (m) return { type: 'pagebreak', raw: m[0] }
  },
  renderer: () => '<div class="jot-pagebreak" role="separator" aria-label="page break"></div>\n',
}

// \blank on a line of its own (owner, round 7): one empty line of space,
// the body's line height, in the rendered view and the PDF — Markdown
// otherwise folds any run of empty lines into one gap. Several in a row
// stack. Inside code it's just text.
const BLANK = /^[ \t]*\\blank[ \t]*(?:\n|$)/
const blankLine: TokenizerAndRendererExtension = {
  name: 'blank',
  level: 'block',
  start: (src) => src.match(/^[ \t]*\\blank[ \t]*$/m)?.index,
  tokenizer(src) {
    const m = BLANK.exec(src)
    if (m) return { type: 'blank', raw: m[0] }
  },
  renderer: () => '<div class="jot-blank" aria-hidden="true"></div>\n',
}

// \center at the start of a line (owner, 2026-11-27): that line is
// centred in the rendered view and the PDF — a paragraph, or a heading
// (\center # Title). One line only; like \newpage it ends a paragraph above
// it. Inside code it's just text.
const CENTER = /^[ \t]*\\center[ \t]+([^\n]*\S[^\n]*)(?:\n|$)/
const centerLine: TokenizerAndRendererExtension = {
  name: 'center',
  level: 'block',
  start: (src) => src.match(/^[ \t]*\\center[ \t]+\S/m)?.index,
  tokenizer(src) {
    const m = CENTER.exec(src)
    if (m) return { type: 'center', raw: m[0], tokens: this.lexer.blockTokens(m[1].trim(), []) }
  },
  renderer(token) {
    return `<div class="jot-center">${this.parser.parse(token.tokens ?? [])}</div>\n`
  },
}

function load(): Promise<Marked> {
  instance ??= import('marked').then(({ Marked }) => {
    const m = new Marked({ gfm: true })
    m.use(mathExtension)
    m.use({ extensions: [pageBreak, blankLine, centerLine] })
    m.use({
      renderer: {
        html({ text }) {
          return escape(text)
        },
        code({ text, lang }) {
          const name = lang?.trim().split(/\s+/)[0]
          if (name === 'mermaid') {
            const diagram = diagramHtml(text, theme)
            if (diagram) return diagram
          }
          const cls = name ? ` class="language-${escape(name)}"` : ''
          const support = findCodeLanguage(name)?.support
          if (!support) return `<pre><code${cls}>${escape(text)}</code></pre>\n`
          let html = ''
          highlightCode(
            text,
            support.language.parser.parse(text),
            codeHighlighter,
            (piece, classes) => (html += classes ? `<span class="${classes}">${escape(piece)}</span>` : escape(piece)),
            () => (html += '\n'),
          )
          return `<pre><code${cls}>${html}</code></pre>\n`
        },
        // A whole list takes one direction, which puts every marker on one
        // side; each item's own text still reads in its own direction, so a
        // Farsi item in an English list ends with its full stop on the left.
        // The item's direction goes on a wrapper, not the li, so the marker
        // stays put; nested lists sit outside it and decide their own.
        listitem(item) {
          if (!itemDirs) return false
          const own = item.tokens.filter((t) => t.type !== 'list')
          // Code blocks inside an item don't vote, as everywhere else.
          const dir = directionOf(own.filter((t) => t.type !== 'code').map((t) => t.raw).join(''))
          if (!dir) return false
          const nested = item.tokens.filter((t) => t.type === 'list')
          return `<li><div class="jot-li" dir="${dir}">${this.parser.parse(own)}</div>${this.parser.parse(nested)}</li>\n`
        },
        em({ tokens }) {
          return `<em>${markFarsiRuns(this.parser.parseInline(tokens))}</em>`
        },
        strong({ tokens }) {
          return `<strong>${markFarsiRuns(this.parser.parseInline(tokens))}</strong>`
        },
        // Images (owner, 2026-12-06): from the web, as VSCode's preview —
        // https, or data: inline — and, since round 8, the ones pasted into
        // Jot (img:<id>, lib/images.ts). Never fetched with a referrer.
        // Anything else (a local path, http) shows as a quiet placeholder
        // with its alt text; so does an image that fails to load
        // (RenderView, and the PDF waits for each one: lib/export.ts).
        image({ href, title, text }) {
          let src = href.trim()
          const stored = IMAGE_SCHEME.exec(src)
          if (stored) {
            const url = imageUrl(stored[1])
            if (!url) return imagePlaceholder(text, src, "this image isn't in this browser's storage")
            src = url
          }
          if (stored || /^(https:|data:image\/)/i.test(src)) {
            const t = title ? ` title="${escape(title)}"` : ''
            return `<img src="${escape(src)}" alt="${escape(text)}"${t} referrerpolicy="no-referrer" decoding="async">`
          }
          return imagePlaceholder(text, src)
        },
        link({ href, title, tokens }) {
          const text = this.parser.parseInline(tokens)
          if (!SAFE_HREF.test(href.trim())) return text
          const t = title ? ` title="${escape(title)}"` : ''
          const external = href.startsWith('#') ? '' : ' target="_blank" rel="noopener noreferrer"'
          // A bare link shows its URL, which always reads left-to-right.
          const ltr = text === escape(href) || text === href ? ' dir="ltr"' : ''
          return `<a href="${escape(href)}"${t}${external}${ltr}>${text}</a>`
        },
      },
    })
    return m
  })
  return instance
}

export async function renderHtml(md: string, opts: RenderOptions = {}): Promise<string> {
  return (await renderBlocks(md, opts)).map((b) => b.html).join('')
}

// A rendered top-level block and the source line it starts on (0-based) —
// the anchors scroll sync maps between.
export interface RenderedBlock {
  line: number
  html: string
}

// The block's outer element takes dir="rtl" when its direction is
// right-to-left. Code, math and diagrams are always left-to-right.
const withDir = (html: string, rtl: boolean) => (rtl ? html.replace(/^<([a-z][a-z0-9]*)/, '<$1 dir="rtl"') : html)

export async function renderBlocks(md: string, opts: RenderOptions = {}): Promise<RenderedBlock[]> {
  // Lists numbered ۱. ۲. are lists (lib/listDigits.ts); offsets don't move.
  md = asciiListNumbers(md)
  const m = await prepare(md, opts)
  // Set in the same synchronous stretch as the parse, so a concurrent render
  // in the other theme can't interleave.
  theme = opts.theme ?? 'light'
  itemDirs = (opts.dir ?? 'auto') === 'auto'
  // Annotations ride through the parse as invisible markers; every block's
  // HTML turns them into spans (and notes into footnotes, for print).
  const list = opts.annotations ?? []
  const notes = opts.footnotes ? list.filter((a) => a.kind === 'note' && a.body?.trim()).sort((a, b) => a.to - b.to) : []
  const marked = list.length ? markSource(md, list, notes) : null
  if (marked) md = marked.text
  const byId = new Map(list.map((a) => [a.id, a]))
  const open = (i: number) => {
    const ids = marked!.pieces[i]?.ids ?? []
    const cls = ids.map((id) => byId.get(id)).map((a) => (a?.kind === 'highlight' ? `jot-hl jot-hl-${a.color ?? 1}` : a?.kind === 'underline' ? 'jot-ul' : 'jot-note'))
    // A note's id, so the rendered view opens it on a click.
    const note = ids.find((id) => byId.get(id)?.kind === 'note')
    return `<span class="${[...new Set(cls)].join(' ')}"${note ? ` data-note="${note}"` : ''}>`
  }
  const call = (i: number) => (notes[i] ? `<span class="jot-footnote">${escape(notes[i].body!.trim())}</span>` : '')
  const finish = (html: string) => (marked ? unmarkHtml(html, open, call) : html)
  const tokens = m.lexer(md)
  const dirs = lineDirections(md, opts.dir ?? 'auto')
  const out: RenderedBlock[] = []
  let line = 0
  for (const token of tokens as Token[]) {
    if (token.type !== 'space') {
      // One block at a time, sharing the document's link definitions.
      const one = Object.assign([token], { links: (tokens as TokensList).links }) as TokensList
      // A token's raw text can start with blank lines; its direction is its
      // first line with text.
      const lead = (token.raw.match(/^(?:[ \t]*\n)*/)?.[0].match(/\n/g) ?? []).length
      out.push({ line, html: withDir(finish(m.parser(one)), dirs[line + lead] === 'rtl' && token.type !== 'code') })
    }
    line += (token.raw.match(/\n/g) ?? []).length
  }
  return out
}
