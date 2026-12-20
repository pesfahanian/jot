// Stored images (lib/images.ts) as the renderer sees them: id → an object
// URL for the image, or null when this browser has no image by that id (a
// document from another browser's backup without its images, say). Filled
// by lib/images.ts before a render; kept apart so the renderer needn't load
// the database to read it.

// Larger than this isn't kept (lib/images.ts): a few full-size
// screenshots' worth.
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024

const urls = new Map<string, string | null>()

// A stored image in markdown: ![alt](img:<id>).
export const IMAGE_SCHEME = /^img:([a-z0-9]+)$/i
const REFS = /\]\(\s*img:([a-z0-9]+)/gi

export function imageIdsIn(md: string): string[] {
  return [...new Set([...md.matchAll(REFS)].map((m) => m[1].toLowerCase()))]
}

export const imageUrl = (id: string): string | null | undefined => urls.get(id.toLowerCase())

export function setImageUrl(id: string, url: string | null) {
  const old = urls.get(id)
  if (old && old !== url) URL.revokeObjectURL(old)
  urls.set(id, url)
}
