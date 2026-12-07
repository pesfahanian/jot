import { directionOf, type DirSetting } from './direction'
import { PDF_DEFAULTS, pdfCss, type PdfOptions } from './pdfOptions'
import { renderBlocks, renderHtml, imagePlaceholder } from './render'
import type { Annotation } from './db'
import { getSettings } from './settings'

// Export (T3.6, 6a): three formats, triggered straight from the menu — no
// intermediate dialog of Jot's own.

export function exportFilename(title: string, ext: string): string {
  const base = title.replace(/[/\\:*?"<>|]+/g, '-').trim() || 'untitled'
  return `${base}.${ext}`
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function exportMarkdown(title: string, content: string) {
  download(exportFilename(title, 'md'), content, 'text/markdown;charset=utf-8')
}

// Plain text is the document exactly as written, markdown included, under a
// .txt name (owner, open-decisions #10).
export function exportPlainText(title: string, content: string) {
  download(exportFilename(title, 'txt'), content, 'text/plain;charset=utf-8')
}

// PDF goes through the renderer (6a's note, lib/render.ts — the same one
// the rendered view uses): markdown → HTML, laid out into real pages by
// Paged.js (Phase 9), then the browser's own print-to-PDF. Page, margins,
// font, size, preset, page numbers and custom CSS come from the PDF options
// card (lib/pdfOptions.ts). No code block, diagram, formula, quote or table
// row is split across a page break; a table taller than a page continues
// between rows with its header row repeated; a heading always travels with
// what follows it. Tuned against docs/benchmarks/pdf-benchmark.md and
// docs/benchmarks/farsi-mixed.md.

// Only what the page needs from the app's styles: the bundled fonts
// (offline) and KaTeX's rules. The app's own CSS stays out — it's written
// for the screen, and Paged.js parses every stylesheet it's given.
function printStyles(): string {
  const out: string[] = []
  for (const sheet of document.styleSheets) {
    let rules: CSSRuleList
    try {
      rules = sheet.cssRules
    } catch {
      continue
    }
    for (const rule of rules) {
      if (rule instanceof CSSFontFaceRule || (rule instanceof CSSStyleRule && rule.selectorText.includes('.katex'))) out.push(rule.cssText)
    }
  }
  return out.join('\n')
}

// Paged.js ignores "break-after: avoid", so a heading is bound to the block
// after it in a wrapper that can't break. Not when that block is a table —
// a long table must be free to continue onto the next page.
function keepHeadingsWithNext(doc: Document) {
  for (const h of [...doc.body.querySelectorAll(':scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > h5, :scope > h6')]) {
    const next = h.nextElementSibling
    if (!next || next.tagName === 'TABLE' || /^H[1-6]$/.test(next.tagName)) continue
    const keep = doc.createElement('div')
    keep.className = 'jot-keep'
    h.before(keep)
    keep.append(h, next)
  }
}

interface PagedApi {
  Handler: new (...args: unknown[]) => object
  registerHandlers: (...handlers: unknown[]) => void
}

// A table continued onto a new page gets its header row again. Paged.js
// rebuilds the continued <table> itself without a hook, but each row laid
// into it passes renderNode — so the header goes in with the first one,
// before that row is measured, and its height counts toward the page.
function registerTableHeaders(win: Window) {
  const Paged = (win as Window & { Paged?: PagedApi }).Paged
  if (!Paged) return
  class RepeatTableHeaders extends Paged.Handler {
    renderNode(node: Node, source: Node) {
      // Nodes belong to the frame's realm, so no instanceof against ours.
      const el = (node.nodeType === 1 ? node : node.parentElement) as Element | null
      const table = el?.closest?.('table[data-split-from]')
      if (!table || table.querySelector(':scope > thead')) return
      const src = (source.nodeType === 1 ? source : source.parentElement) as Element | null
      const head = src?.closest?.('table')?.querySelector(':scope > thead')
      if (!head) return
      const copy = head.cloneNode(true) as Element
      for (const e of [copy, ...copy.querySelectorAll('[data-ref]')]) e.removeAttribute('data-ref')
      table.insertBefore(copy, table.firstChild)
    }
  }
  Paged.registerHandlers(RepeatTableHeaders)
}

// Lays a document out into pages in an off-screen frame, exactly as the PDF
// will be: the same renderer, the card's options, the fonts and every web
// image loaded first, then Paged.js. Resolves once the pages exist. The
// print (exportPdf) and the page-break preview (lib/pageBreaks.ts) share it,
// so what the preview shows is what prints. With `lines`, each top-level
// block carries the source line it starts on (data-jot-line).
//
// The Paged.js polyfill runs inside the frame, so its page styles never
// touch the app. Referenced by path: the package exports only its main entry.
export interface LaidOut {
  frame: HTMLIFrameElement
  doc: Document
  win: Window
}
export async function layOutPages(title: string, content: string, options: PdfOptions, dir: DirSetting, annotations: Annotation[], { lines = false } = {}): Promise<LaidOut> {
  // Personal annotations print as chosen on the card: none, the marks, or
  // the marks with notes as footnotes.
  const marks = options.annotations === 'off' ? [] : annotations
  const opts = { theme: 'light' as const, dir, annotations: marks, footnotes: options.annotations === 'notes' }
  const [body, { default: pagedUrl }] = await Promise.all([
    lines
      ? renderBlocks(content, opts).then((blocks) => blocks.map((b) => b.html.replace(/^(\s*<[a-zA-Z][\w-]*)/, `$1 data-jot-line="${b.line}"`)).join(''))
      : renderHtml(content, opts),
    import('../../node_modules/pagedjs/dist/paged.polyfill.min.js?url'),
  ])
  // A document that reads right-to-left as a whole numbers its pages in
  // Persian digits (Farsi design, frame 8).
  const rtl = dir === 'rtl' || (dir === 'auto' && directionOf(content) === 'rtl')
  const settings = await getSettings()
  const printCss = pdfCss(options, rtl, { tables: settings.centerTables ?? true })
  // Off-screen but laid out: Paged.js measures real boxes to paginate.
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:1000px;height:1000px;border:0;visibility:hidden'
  document.body.appendChild(frame)
  const doc = frame.contentDocument!
  const win = frame.contentWindow! as Window & { PagedConfig?: object }
  const safeTitle = exportFilename(title, 'pdf').replace(/\.pdf$/, '').replace(/</g, '&lt;')
  doc.open()
  doc.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${safeTitle}</title><style>${printStyles()}</style><style>${printCss}</style></head><body>${body}</body></html>`)
  doc.close()
  keepHeadingsWithNext(doc)
  // Fonts and images first (Paged.js measures both), then paginate. Each
  // web image is fetched now and goes into the PDF; one that can't load in
  // 15 seconds, or at all, prints as its placeholder.
  await (doc.fonts?.ready ?? Promise.resolve())
  await Promise.all(
    [...doc.images].map((img) =>
      img.complete && img.naturalWidth > 0
        ? Promise.resolve()
        : new Promise<void>((done) => {
            const fail = () => {
              if (img.isConnected) img.outerHTML = imagePlaceholder(img.alt, img.src, "couldn't load it")
              done()
            }
            const timer = setTimeout(fail, 15_000)
            img.addEventListener('load', () => (clearTimeout(timer), done()), { once: true })
            img.addEventListener('error', () => (clearTimeout(timer), fail()), { once: true })
            if (img.complete) {
              clearTimeout(timer)
              if (img.naturalWidth > 0) done()
              else fail()
            }
          }),
    ),
  )
  return new Promise((resolve) => {
    win.PagedConfig = {
      auto: true,
      before: () => registerTableHeaders(win),
      after: () => resolve({ frame, doc, win }),
    }
    const script = doc.createElement('script')
    script.src = pagedUrl
    doc.head.appendChild(script)
  })
}

export async function exportPdf(title: string, content: string, options: PdfOptions = PDF_DEFAULTS, dir: DirSetting = 'auto', annotations: Annotation[] = []) {
  const { frame, win } = await layOutPages(title, content, options, dir, annotations)
  const name = exportFilename(title, 'pdf').replace(/\.pdf$/, '')
  // Chrome names the saved PDF after the top page's title, not the print
  // frame's — so for the print, the app takes the document's name.
  const appTitle = document.title
  const restoreTitle = () => {
    document.title = appTitle
  }
  // The frame (and Paged.js in it) goes once printing is over: on
  // afterprint, or — where that doesn't fire — at the first click or key in
  // the app after print() returns, which can only happen once the dialog is
  // closed (memory report, finding 2: a frame left behind holds ~27 MB).
  let removed = false
  const removeFrame = () => {
    if (removed) return
    removed = true
    window.removeEventListener('pointerdown', later, true)
    window.removeEventListener('keydown', later, true)
    setTimeout(() => frame.remove(), 500)
  }
  const later = () => removeFrame()
  win.addEventListener('afterprint', () => {
    restoreTitle()
    removeFrame()
  })
  document.title = name
  win.focus()
  win.print()
  // print() returns once the dialog closes (afterprint may not fire
  // everywhere).
  restoreTitle()
  if (!removed) {
    window.addEventListener('pointerdown', later, true)
    window.addEventListener('keydown', later, true)
  }
}
