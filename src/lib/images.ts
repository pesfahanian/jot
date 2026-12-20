import { db } from './db'
import { imageIdsIn, imageUrl, setImageUrl } from './imageUrls'

// Images pasted or dropped into a document (owner, round 8): kept in
// IndexedDB, referred to from the markdown as ![alt](img:<id>). The rendered
// view and the PDF show them (lib/render.ts); the backup carries them
// (lib/backup.ts); markdown export keeps the reference as it is.

// The id: the first 12 hex digits of the image's SHA-256 — the same image
// pasted twice is stored once.
export async function imageId(data: Blob | Uint8Array): Promise<string> {
  const bytes = data instanceof Blob ? await data.arrayBuffer() : data
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource))
  return [...hash.slice(0, 6)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function storeImage(data: Blob): Promise<string> {
  const id = await imageId(data)
  if (!(await db.images.get(id))) await db.images.put({ id, type: data.type || 'image/png', data, createdAt: Date.now() })
  if (!imageUrl(id)) setImageUrl(id, URL.createObjectURL(data))
  return id
}

// Every stored image a document refers to, ready for the renderer. One
// not found is looked for again next time (a backup may bring it).
export async function loadImages(md: string): Promise<void> {
  const ids = imageIdsIn(md).filter((id) => !imageUrl(id))
  if (!ids.length) return
  const found = await db.images.bulkGet(ids)
  ids.forEach((id, i) => setImageUrl(id, found[i] ? URL.createObjectURL(found[i]!.data) : null))
}

// Images no document refers to any more go — once a session, soon after
// it starts, and only those stored before it began, so an image whose
// reference was deleted in this session comes back with undo, and one
// pasted a moment ago isn't taken before its document saves. `also`: text
// that isn't stored but still counts (a deleted document waiting on its
// undo).
export async function sweepImages(before: number, also: string[] = []): Promise<number> {
  const keys = (await db.images.filter((i) => i.createdAt < before).toArray()).map((i) => i.id)
  if (!keys.length) return 0
  const used = new Set<string>(also.flatMap(imageIdsIn))
  await db.documents.each((d) => imageIdsIn(d.content).forEach((id) => used.add(id)))
  await db.comparisons.each((c) => [c.left, c.right].forEach((s) => s.kind === 'paste' && imageIdsIn(s.text).forEach((id) => used.add(id))))
  const unused = keys.filter((id) => !used.has(id))
  if (unused.length) await db.images.bulkDelete(unused)
  return unused.length
}
