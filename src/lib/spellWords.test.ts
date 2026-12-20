import { describe, expect, it } from 'vitest'
import { checkedForm, inRanges, LATIN_WORD, mathsRanges } from './spellWords'

const words = (text: string) => [...text.matchAll(LATIN_WORD)].map((m) => m[0])

describe('the words the spell-checker looks at', () => {
  it('keeps apostrophes, accents, combining marks and soft hyphens inside a word', () => {
    expect(words("doesn't doesn’t café 'quoted' students’")).toEqual(["doesn't", 'doesn’t', 'café', 'quoted', 'students'])
    const nfd = 're\u0301sume\u0301'
    expect(words(`my ${nfd} here`)).toEqual(['my', nfd, 'here'])
    expect(checkedForm(nfd)).toBe('résumé')
    expect(words('hy\u00adphen')).toEqual(['hy\u00adphen'])
    expect(checkedForm('hy\u00adphen')).toBe('hyphen')
  })
  it('finds maths by the renderer’s rules', () => {
    const at = (text: string, word: string) => inRanges(mathsRanges(text), text.indexOf(word))
    // A dollar amount isn't maths: the rest of the line is still checked.
    expect(at('It costs $5 and teh rest', 'teh')).toBe(false)
    expect(at('From $5 to $10, teh', 'teh')).toBe(false)
    expect(at('Inline $\\text{pmatrix}$ then teh', 'pmatrix')).toBe(true)
    expect(at('Inline $\\text{pmatrix}$ then teh', 'teh')).toBe(false)
    expect(at('Inline $$\\alpha \\text{pmatrix}$$ then teh', 'pmatrix')).toBe(true)
    // A block over several lines.
    const block = 'Before teh\n\n$$\n\\begin{pmatrix} a \\\\ b \\end{pmatrix}\n$$\n\nafter teh'
    expect(at(block, 'pmatrix')).toBe(true)
    expect(at(block, 'Before')).toBe(false)
    expect(at(block, 'after')).toBe(false)
    expect(mathsRanges('no maths here')).toEqual([])
  })
})
