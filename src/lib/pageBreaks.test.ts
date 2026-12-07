import { describe, expect, it } from 'vitest'
import { pageLabels } from './pageBreaks'

describe('pageLabels', () => {
  it('names the page each line starts, and every page a long block runs over', () => {
    const labels = pageLabels([
      { page: 2, line: 29, within: false },
      { page: 3, line: 80, within: true },
      { page: 4, line: 80, within: true },
    ])
    expect(Object.fromEntries(labels)).toEqual({ 29: 'page 2', 80: 'pages 3, 4 · within' })
  })
})
