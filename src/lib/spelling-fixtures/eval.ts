// Node's types, for the tests that read files (they came in through
// nspell's own types until nspell was dropped in the round 8 run-in).
/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { markdownLanguage } from '@codemirror/lang-markdown'
import { hunspellSpeller } from '@/lib/hunspell'
import { levelOf, setFrequencies, slipCost, suggestionFor, type Speller } from '@/lib/spelling'

// Measuring the English checker (round 8 spelling run-in, owner: "آب بندی"),
// shared by the gate (gate.test.ts, every `pnpm test`) and the full report
// (eval.test.ts, on request). Three sets:
// - the fixture (en-typos.tsv): real human misspellings, and words that
//   must be left alone;
// - slips: common words (SCOWL levels 10–35) with one or two keyboard slips
//   made by a seeded generator — swapped, dropped, doubled, undoubled,
//   neighbouring or extra letters — kept only where the result isn't a word;
// - prose: every word of the repo's English docs, picked the way the editor
//   picks them; anything marked there is a false alarm, unless it is one of
//   the typos the docs quote on purpose (QUOTED).

const DIR = 'src/lib/spelling-fixtures'

// The speller as the app's worker builds it (lib/speller.worker.ts), read
// from disk instead of fetched.
export async function englishSpeller() {
  setFrequencies(readFileSync('public/dict/en.freq', 'utf8'))
  return hunspellSpeller(readFileSync('public/dict/en.aff', 'utf8'), readFileSync('public/dict/en.dic', 'utf8'), { ownSuggestions: true })
}

export function fixture(): Case[] {
  const [header, ...lines] = readFileSync(`${DIR}/en-typos.tsv`, 'utf8').trimEnd().split('\n')
  if (header !== 'typed\texpected\tkind\tsource\tbefore') throw new Error('en-typos.tsv: unexpected columns')
  return lines.map((l) => {
    const [typed, want, kind, , before = ''] = l.split('\t')
    return { typed, want: want || null, kind, before }
  })
}

// Typos the docs quote as examples.
export const QUOTED = new Set(['abnd', 'abd', 'frim', 'persue', 'doesn', 'caf', 'proffesional', 'maintainance', 'teh', 'hte', 'adn', 'thier', 'freind', 'recieve', 'definately', 'occured', 'wierd', 'accidently', 'incidently', 'tounge', 'ise', 'immedietly', 'seperate', 'happend', 'usefull', 'comited', 'alot'])

// A seeded generator, so the slips are the same on every run.
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']
const near = (ch: string, r: () => number) => {
  const row = ROWS.findIndex((x) => x.includes(ch))
  if (row < 0) return ch
  const c = ROWS[row].indexOf(ch)
  const opts = [ROWS[row][c - 1], ROWS[row][c + 1], ROWS[row - 1]?.[c], ROWS[row - 1]?.[c + 1], ROWS[row + 1]?.[c - 1], ROWS[row + 1]?.[c]].filter(Boolean) as string[]
  return opts[Math.floor(r() * opts.length)]
}
const KINDS = ['swap', 'drop', 'double', 'undouble', 'neighbour', 'extra'] as const
function slip(w: string, kind: (typeof KINDS)[number], r: () => number): string | null {
  const i = 1 + Math.floor(r() * (w.length - 1))
  switch (kind) {
    case 'swap':
      return i < w.length - 1 && w[i] !== w[i + 1] ? w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2) : null
    case 'drop':
      return w.slice(0, i) + w.slice(i + 1)
    case 'double':
      return w.slice(0, i) + w[i] + w.slice(i)
    case 'undouble': {
      const m = [...w.matchAll(/(.)\1/g)]
      if (!m.length) return null
      const at = m[Math.floor(r() * m.length)].index
      return w.slice(0, at) + w.slice(at + 1)
    }
    case 'neighbour':
      return w.slice(0, i) + near(w[i], r) + w.slice(i + 1)
    case 'extra':
      return w.slice(0, i) + near(w[i], r) + w.slice(i)
  }
}

export interface Case {
  typed: string
  want: string | null
  kind: string
  before: string
}

export function slips(spell: Speller, count: number, twice: boolean, seed: number): Case[] {
  const freq = readFileSync('public/dict/en.freq', 'utf8').split('\n')
  const words = freq
    .filter((l) => /^(10|20|35) /.test(l))
    .flatMap((l) => l.split(' ').slice(1))
    .filter((w) => /^[a-z]{4,12}$/.test(w) && spell.correct(w))
  const r = rng(seed)
  const out: Case[] = []
  const seen = new Set<string>()
  while (out.length < count) {
    const w = words[Math.floor(r() * words.length)]
    const k1 = KINDS[Math.floor(r() * KINDS.length)]
    let t = slip(w, k1, r)
    let kind: string = k1
    if (t && twice) {
      const k2 = KINDS[Math.floor(r() * KINDS.length)]
      t = slip(t, k2, r)
      kind = `${k1}+${k2}`
    }
    if (!t || t === w || seen.has(t) || spell.correct(t) || t.length < 3) continue
    seen.add(t)
    out.push({ typed: t, want: w, kind: twice ? 'two slips' : kind, before: '' })
  }
  return out
}

const WORD = /\p{Script=Latin}+(?:['’]\p{Script=Latin}+)*/gu
const SKIP = new Set(['InlineCode', 'FencedCode', 'CodeBlock', 'URL', 'Autolink', 'LinkLabel', 'HTMLTag', 'HTMLBlock', 'CodeText', 'CodeInfo'])
const codeLike = (text: string, from: number, to: number) => {
  const before = text[from - 1] ?? ''
  const after = text[to] ?? ''
  return /[\\/_@#\d]/.test(before) || /[/_@\d]/.test(after) || (after === '.' && /[A-Za-z]/.test(text[to + 1] ?? '')) || (before === '.' && /[A-Za-z]/.test(text[from - 2] ?? ''))
}
const mdFiles = (d: string): string[] =>
  readdirSync(d).flatMap((f) => {
    const p = join(d, f)
    return statSync(p).isDirectory() ? mdFiles(p) : p.endsWith('.md') && !/farsi|research\/memory-prompt/.test(p) ? [p] : []
  })
export function prose(): { word: string; before: string; where: string }[] {
  const out: { word: string; before: string; where: string }[] = []
  for (const f of [...mdFiles('docs'), 'README.md']) {
    const text = readFileSync(f, 'utf8')
    const skip = new Uint8Array(text.length)
    markdownLanguage.parser.parse(text).iterate({
      enter: (n) => {
        if (!SKIP.has(n.name)) return
        skip.fill(1, n.from, n.to)
        return false
      },
    })
    let at = 0
    for (const line of text.split('\n')) {
      for (const m of line.matchAll(WORD)) {
        if (skip[at + m.index] || /\$[^$]*$/.test(line.slice(0, m.index)) || codeLike(line, m.index, m.index + m[0].length)) continue
        out.push({ word: m[0], before: m[0][0] !== m[0][0].toLowerCase() ? line.slice(0, m.index) : '', where: f })
      }
      at += line.length + 1
    }
  }
  return out
}

export interface Row {
  typos: number
  marked: number
  top1: number
  top4: number
  sure: number
  // "fix" would change it to the wrong word: must stay at zero.
  sureWrong: number
  // Sure of another word one slip away, where the slips made that word's
  // typo ("debates" → "deabte", one swap from "debate"): no checker could know.
  unrecoverable: number
  alone: number
  wronglyMarked: number
}
const emptyRow = (): Row => ({ typos: 0, marked: 0, top1: 0, top4: 0, sure: 0, sureWrong: 0, unrecoverable: 0, alone: 0, wronglyMarked: 0 })

export function measure(spell: Speller, cases: Case[]): { kinds: Map<string, Row>; all: Row; wrong: string[] } {
  const kinds = new Map<string, Row>()
  const all = emptyRow()
  const wrong: string[] = []
  const add = (kind: string, k: keyof Row) => {
    const row = kinds.get(kind) ?? emptyRow()
    kinds.set(kind, row)
    row[k]++
    all[k]++
  }
  for (const c of cases) {
    const s = suggestionFor(spell, c.typed, c.before)
    if (c.want === null) {
      add(c.kind, 'alone')
      if (s) {
        add(c.kind, 'wronglyMarked')
        wrong.push(`- wrongly marked: \`${c.typed}\` → ${s.fixes.join(', ')}${s.sure ? ' **(sure)**' : ''}`)
      }
      continue
    }
    add(c.kind, 'typos')
    if (!s) continue
    add(c.kind, 'marked')
    const hit = (f: string) => f.toLowerCase() === c.want!.toLowerCase()
    if (hit(s.fixes[0])) add(c.kind, 'top1')
    if (s.fixes.some(hit)) add(c.kind, 'top4')
    if (!s.sure) continue
    add(c.kind, 'sure')
    if (hit(s.fixes[0])) continue
    if (slipCost(c.typed, c.want) > slipCost(c.typed, s.fixes[0]) + 0.3) add(c.kind, 'unrecoverable')
    else {
      add(c.kind, 'sureWrong')
      wrong.push(`- sure but wrong: \`${c.typed}\` → ${s.fixes.join(', ')} (meant ${c.want}, level ${levelOf(c.want) ?? '–'}; cost ${slipCost(c.typed, s.fixes[0]).toFixed(2)} vs ${slipCost(c.typed, c.want).toFixed(2)})`)
    }
  }
  return { kinds, all, wrong }
}

// False alarms in correct prose: each word marked, how often, and whether
// "fix" would change it.
export function proseAlarms(spell: Speller) {
  const words = prose()
  const marked = new Map<string, { n: number; fixes: string[]; sure: boolean }>()
  for (const w of words) {
    if (QUOTED.has(w.word.toLowerCase())) continue
    const s = suggestionFor(spell, w.word, w.before)
    if (!s) continue
    const m = marked.get(w.word) ?? { n: 0, fixes: s.fixes, sure: s.sure }
    m.n++
    marked.set(w.word, m)
  }
  return { words: words.length, alarms: [...marked].sort((a, b) => b[1].n - a[1].n) }
}
