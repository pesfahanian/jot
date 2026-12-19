import { describe, expect, it } from 'vitest'
import { alignBlock, visiblePositions } from './renderedSelection'

// The source stretch a selection of `pick` in the rendered text maps to.
function map(source: string, rendered: string, pick: string, nth = 0) {
  let at = -1
  for (let i = 0; i <= nth; i++) at = rendered.indexOf(pick, at + 1)
  const { start, end } = alignBlock(rendered, source, visiblePositions(source))
  return source.slice(start[at], end[at + pick.length])
}

describe('rendered selection → source', () => {
  it('skips heading marks and emphasis', () => {
    expect(map('## The *quiet* place', 'The quiet place', 'quiet place')).toBe('quiet* place')
    expect(map('## The *quiet* place', 'The quiet place', 'The quiet')).toBe('The *quiet')
  })
  it('passes over a link target that holds the same letters', () => {
    const src = 'see [docs](https://cdn.example.com/c) can help'
    expect(map(src, 'see docs can help', 'can')).toBe('can')
    expect(map(src, 'see docs can help', 'docs')).toBe('docs')
  })
  it('keeps an autolink and a bare URL, which show', () => {
    expect(map('go to <https://a.b> now', 'go to https://a.b now', 'a.b now')).toBe('a.b> now')
  })
  it('joins soft-wrapped lines', () => {
    expect(map('one two\nthree four', 'one two three four', 'two three')).toBe('two\nthree')
  })
  it('handles escapes, entities, inline code and list marks', () => {
    expect(map('- a \\*star\\* & `code` here', 'a *star* & code here', 'star* & code')).toBe('star\\* & `code')
    expect(map('1. AT&amp;T rules', 'AT&T rules', 'T rules')).toBe('T rules')
  })
  it('leaves maths and macros out', () => {
    expect(map('\\center $a$ and a', ' and a', 'a', 0)).toBe('a')
    expect(map('\\center $a$ and a', ' and a', 'and a')).toBe('and a')
  })
  it('maps table cells', () => {
    const src = '| name | role |\n|---|---|\n| Ada | maths |'
    expect(map(src, 'name role\nAda maths', 'Ada maths')).toBe('Ada | maths')
  })
  it('maps right-to-left text the same way', () => {
    expect(map('## سلام **دنیا** خوب', 'سلام دنیا خوب', 'دنیا')).toBe('دنیا')
  })
})
