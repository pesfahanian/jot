import { markdownLanguage } from '@codemirror/lang-markdown'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { sectionsOf } from './folding'

const state = (doc: string) => EditorState.create({ doc, extensions: [markdownLanguage] })
const folds = (doc: string) => {
  const s = state(doc)
  return sectionsOf(s, true).map((x) => ({ level: x.level, heading: s.doc.lineAt(x.line).text, body: s.sliceDoc(x.from, x.to) }))
}

describe('sectionsOf', () => {
  it('runs a section to the next heading of the same or a higher level', () => {
    expect(folds('# A\n\ntext\n\n## B\n\nmore\n\n## C\n\nlast\n\n# D\n\nend')).toEqual([
      { level: 1, heading: '# A', body: '\n\ntext\n\n## B\n\nmore\n\n## C\n\nlast' },
      { level: 2, heading: '## B', body: '\n\nmore' },
      { level: 2, heading: '## C', body: '\n\nlast' },
      { level: 1, heading: '# D', body: '\n\nend' },
    ])
  })
  it('has nothing to fold under a heading followed by its sibling, or at the end', () => {
    expect(folds('## A\n## B\n\ntext\n### C')).toEqual([{ level: 2, heading: '## B', body: '\n\ntext\n### C' }])
  })
  it('folds Setext headings, not headings inside quotes or lists, nor "#" in code', () => {
    expect(folds('Title\n=====\n\nbody\n\n> # quoted\n\n- # listed\n\n```\n# code\n```').map((f) => f.heading)).toEqual(['Title'])
  })
})
