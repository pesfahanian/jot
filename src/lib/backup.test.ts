import { describe, expect, it } from 'vitest'
import { unzipSync as unzip } from 'fflate'
import type { JotDocument } from './db'
import { backupName, MANIFEST, packWorkspace, unpackBackup, unpackWorkspace, zipPaths } from './backup'

// The workspace backup must round-trip: every document, its text, and the
// metadata markdown can't hold — and nothing that shouldn't travel.

const doc = (title: string, extra: Partial<JotDocument> = {}): JotDocument => ({
  id: crypto.randomUUID(),
  title,
  content: `# ${title}\n\nBody of ${title}.`,
  color: null,
  pinned: false,
  createdAt: 1000,
  updatedAt: 2000,
  ...extra,
})

describe('zipPaths', () => {
  it('names files after titles, a "/" becoming a folder, collisions numbered', () => {
    expect(zipPaths(['notes', 'notes/2026-08-30', 'Notes', 'a:b', ''])).toEqual(['notes.md', 'notes/2026-08-30.md', 'Notes (2).md', 'a-b.md', 'untitled.md'])
  })
})

describe('backupName', () => {
  it('dates the file', () => {
    expect(backupName(new Date(2026, 9, 4))).toBe('jot-workspace-2026-10-04.zip')
  })
})

describe('pack and unpack', () => {
  it('round-trips text, tags, pins and dates', async () => {
    const docs = [doc('alpha', { color: 3, pinned: true }), doc('notes/beta'), doc('alpha', { content: 'second alpha' })]
    const back = await unpackWorkspace(await packWorkspace(docs), 0)
    expect(back.map((d) => [d.title, d.content, d.color, d.pinned, d.createdAt, d.updatedAt]).sort()).toEqual(
      docs.map((d) => [d.title, d.content, d.color, d.pinned, d.createdAt, d.updatedAt]).sort(),
    )
  })

  it('holds only the documents and the manifest', async () => {
    const { unzipSync } = await import('fflate')
    expect(Object.keys(unzipSync(await packWorkspace([doc('a'), doc('b')]))).sort()).toEqual(['a.md', 'b.md', MANIFEST])
  })

  it('reads a plain zip of markdown files, ignoring everything else', async () => {
    const { zipSync, strToU8 } = await import('fflate')
    const zip = zipSync({ 'one.md': strToU8('One'), 'dir/two.txt': strToU8('Two'), 'pic.png': new Uint8Array([1]), '__MACOSX/one.md': strToU8('x') })
    const back = await unpackWorkspace(zip, 5)
    expect(back.map((d) => [d.title, d.content, d.color, d.createdAt]).sort()).toEqual([
      ['dir/two', 'Two', null, 5],
      ['one', 'One', null, 5],
    ])
  })

  it('distrusts a manifest’s values it cannot use', async () => {
    const { zipSync, strToU8 } = await import('fflate')
    const manifest = { format: 'jot-workspace', version: 1, documents: [{ path: 'a.md', title: 'a', color: 9, pinned: 'yes', createdAt: 'x' }] }
    const back = await unpackWorkspace(zipSync({ 'a.md': strToU8('A'), [MANIFEST]: strToU8(JSON.stringify(manifest)) }), 7)
    expect(back[0]).toEqual({ title: 'a', content: 'A', color: null, pinned: false, createdAt: 7, updatedAt: 7 })
  })
})

describe('annotations in a backup', () => {
  it('travel with their document and come back', async () => {
    const doc = { id: 'd1', title: 'a', content: 'one two', color: null, pinned: false, createdAt: 1, updatedAt: 1 }
    const ann = { id: 'x', documentId: 'd1', kind: 'highlight' as const, color: 2 as const, from: 0, to: 3, quote: 'one', createdAt: 1, updatedAt: 1 }
    const [back] = await unpackWorkspace(await packWorkspace([doc], 1, [ann]))
    expect(back.annotations).toEqual([{ kind: 'highlight', color: 2, from: 0, to: 3, quote: 'one', body: undefined, createdAt: 1, updatedAt: 1 }].map((a) => JSON.parse(JSON.stringify(a))))
  })

  it('carries stored images, by id, in images/', async () => {
    const png = new Uint8Array([137, 80, 78, 71])
    const zip = await packWorkspace([doc('a')], 1, [], [{ id: 'ab12', type: 'image/png', bytes: png }, { id: 'cd34', type: 'image/jpeg', bytes: png }])
    expect(Object.keys(unzip(zip)).sort()).toEqual(['a.md', 'images/ab12.png', 'images/cd34.jpg', MANIFEST])
    const back = await unpackBackup(zip)
    expect(back.documents.map((d) => d.title)).toEqual(['a'])
    expect(back.images.map((i) => [i.id, i.type, [...i.bytes]])).toEqual([
      ['ab12', 'image/png', [137, 80, 78, 71]],
      ['cd34', 'image/jpeg', [137, 80, 78, 71]],
    ])
  })
})
