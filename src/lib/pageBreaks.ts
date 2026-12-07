import type { Annotation } from './db'
import type { DirSetting } from './direction'
import { layOutPages } from './export'
import type { PdfOptions } from './pdfOptions'

// Where the PDF's pages will start (owner, 2026-12-06): the document laid
// out exactly as it will print (lib/export.ts layOutPages, with the PDF
// card's saved options), then each page from the second on traced back to
// the source line of the first block on it. `within`: the page starts part
// way through that block (a long paragraph, list or table carried over).
//
// What it can't see: margins, paper or scale changed in the browser's own
// print dialog. With those left on Default and 100%, the breaks match.
export interface PageBreak {
  page: number
  line: number
  within: boolean
}

// What each marked line says: "page 3", or for a block that runs over
// several pages "pages 6, 7 · within".
export function pageLabels(breaks: readonly PageBreak[]): Map<number, string> {
  const byLine = new Map<number, PageBreak[]>()
  for (const b of breaks) byLine.set(b.line, [...(byLine.get(b.line) ?? []), b])
  const out = new Map<number, string>()
  for (const [line, list] of byLine) {
    const pages = list.map((b) => b.page)
    out.set(line, `${pages.length > 1 ? 'pages' : 'page'} ${pages.join(', ')}${list[0].within ? ' · within' : ''}`)
  }
  return out
}

export function breaksIn(doc: Document): PageBreak[] {
  const out: PageBreak[] = []
  const pages = [...doc.querySelectorAll('.pagedjs_page')]
  pages.forEach((page, i) => {
    if (i === 0) return
    const first = page.querySelector('.pagedjs_page_content [data-jot-line]')
    if (!first) return
    const line = Number(first.getAttribute('data-jot-line'))
    if (!Number.isFinite(line)) return
    out.push({ page: i + 1, line, within: first.hasAttribute('data-split-from') })
  })
  return out
}

// One layout at a time: each takes a hidden frame and up to a second or so
// for a long document.
let queue: Promise<unknown> = Promise.resolve()

export function findPageBreaks(content: string, options: PdfOptions, dir: DirSetting, annotations: Annotation[]): Promise<PageBreak[]> {
  const run = queue.then(async () => {
    const { frame, doc } = await layOutPages('page breaks', content, options, dir, annotations, { lines: true })
    try {
      return breaksIn(doc)
    } finally {
      frame.remove()
    }
  })
  queue = run.catch(() => {})
  return run
}
