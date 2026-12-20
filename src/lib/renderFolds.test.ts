import { describe, expect, it } from 'vitest'
import { foldable, headingsOf, shownBlocks } from './renderFolds'

const blocks = ['<h1>A</h1>', '<p>a</p>', '<h2>B &amp; C</h2>', '<p>b</p>', '<h3>D</h3>', '<p>d</p>', '<h2>B &amp; C</h2>', '<div class="jot-center"><h1 dir="rtl">E</h1>\n</div>', '<p>e</p>'].map((html) => ({ html }))

describe('rendered folds', () => {
  const heads = headingsOf(blocks)
  it('keys headings by level, text and occurrence', () => {
    expect(heads.map((h) => h?.key ?? null)).toEqual(['1:A#0', null, '2:B & C#0', null, '3:D#0', null, '2:B & C#1', '1:E#0', null])
  })
  it('hides a folded section down to the next heading of the same or higher level', () => {
    expect(shownBlocks(heads, new Set(['2:B & C#0']))).toEqual([true, true, true, false, false, false, true, true, true])
    expect(shownBlocks(heads, new Set(['1:A#0']))).toEqual([true, false, false, false, false, false, false, true, true])
    expect(shownBlocks(heads, new Set(['1:A#0', '3:D#0']))).toEqual([true, false, false, false, false, false, false, true, true])
    expect(shownBlocks(heads, new Set())).toEqual(blocks.map(() => true))
  })
  it('offers a fold only where a section has something under its heading', () => {
    expect(heads.map((_, i) => foldable(heads, i))).toEqual([true, false, true, false, true, false, false, true, false])
  })
})
