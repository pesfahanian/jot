import { liveQuery } from 'dexie'
import { create } from 'zustand'
import { openContent } from '@/editor/sessions'
import { db } from '@/lib/db'
import { findPageBreaks, type PageBreak } from '@/lib/pageBreaks'
import { PDF_DEFAULTS, type PdfOptions } from '@/lib/pdfOptions'
import { useAnnotations } from './annotations'

// Page breaks as they'll print, for the documents open in editors (owner,
// 2026-12-06; lib/pageBreaks.ts does the layout). Off unless turned on
// (settings.pageBreaks: the PDF card, or the palette). Worked out when a
// document opens, again once typing has paused, and for every open document
// when the PDF card's options change — so the lines always follow the
// options the PDF will use.

interface PageBreaksState {
  on: boolean
  byDoc: Record<string, PageBreak[]>
}

export const usePageBreaks = create<PageBreaksState>()(() => ({ on: false, byDoc: {} }))

const PAUSE = 1500
let saved: PdfOptions = PDF_DEFAULTS
// The PDF card's choices while it's open, so the lines move as they change.
let draft: PdfOptions | null = null
const options = () => draft ?? saved
const watched = new Map<string, number>()
const timers = new Map<string, ReturnType<typeof setTimeout>>()

liveQuery(() => db.settings.get('settings')).subscribe({
  next: (s) => {
    const on = s?.pageBreaks ?? false
    const next = { ...PDF_DEFAULTS, ...s?.pdf }
    const changed = on !== usePageBreaks.getState().on || (!draft && JSON.stringify(next) !== JSON.stringify(saved))
    saved = next
    if (!changed) return
    usePageBreaks.setState({ on, byDoc: on ? usePageBreaks.getState().byDoc : {} })
    if (on) for (const id of watched.keys()) schedule(id, 0)
  },
})

function schedule(documentId: string, delay: number) {
  clearTimeout(timers.get(documentId))
  if (!usePageBreaks.getState().on) return
  timers.set(
    documentId,
    setTimeout(() => void run(documentId), delay),
  )
}

async function run(documentId: string) {
  if (!usePageBreaks.getState().on || !watched.has(documentId)) return
  const doc = await db.documents.get(documentId)
  const content = openContent(documentId) ?? doc?.content
  if (content === undefined) return
  const marks = useAnnotations.getState().byDoc[documentId] ?? []
  const breaks = await findPageBreaks(content, options(), doc?.dir ?? 'auto', marks).catch(() => null)
  // Only if the text is still what was laid out; an edit since will ask again.
  if (!breaks || (openContent(documentId) ?? content) !== content || !usePageBreaks.getState().on) return
  usePageBreaks.setState({ byDoc: { ...usePageBreaks.getState().byDoc, [documentId]: breaks } })
}

// An editor showing the document: its breaks are kept while any is open.
export function watchPageBreaks(documentId: string): () => void {
  watched.set(documentId, (watched.get(documentId) ?? 0) + 1)
  schedule(documentId, 0)
  return () => {
    const n = (watched.get(documentId) ?? 1) - 1
    if (n > 0) return void watched.set(documentId, n)
    watched.delete(documentId)
    clearTimeout(timers.get(documentId))
    const { [documentId]: _gone, ...rest } = usePageBreaks.getState().byDoc
    usePageBreaks.setState({ byDoc: rest })
  }
}

// The PDF card's unsaved choices, while it's open (null when it closes).
export function previewPdfOptions(next: PdfOptions | null) {
  const before = JSON.stringify(options())
  draft = next
  if (JSON.stringify(options()) === before) return
  for (const id of watched.keys()) schedule(id, 400)
}

// The text changed: work them out again once typing pauses.
export const pageBreaksStale = (documentId: string) => schedule(documentId, PAUSE)
