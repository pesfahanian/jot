import { readFileSync } from 'node:fs'
import { hunspellSpeller } from './hunspell'
import { describe, expect, it } from 'vitest'
import { fixFor, levelOf, setFrequencies, suggestionFor, suggestionsFor } from './spelling'

// The suggestion ranking against the real dictionary and word levels
// (public/dict/), with the speller built as the worker builds it.
const spell = await hunspellSpeller(readFileSync('public/dict/en.aff', 'utf8'), readFileSync('public/dict/en.dic', 'utf8'), { ownSuggestions: true })
setFrequencies(readFileSync('public/dict/en.freq', 'utf8'))

describe('spelling suggestions', () => {
  it('puts the likeliest fix first', () => {
    const words = ['teh', 'adn', 'thier', 'recieve', 'definately', 'occured', 'seperate', 'freind', 'happend', 'wierd', 'cannpt', 'usefull', 'wouldnt', 'dont', 'realy', 'helo']
    expect(Object.fromEntries(words.map((w) => [w, fixFor(spell, w)]))).toEqual({
      teh: 'the',
      adn: 'and',
      thier: 'their',
      recieve: 'receive',
      definately: 'definitely',
      occured: 'occurred',
      seperate: 'separate',
      freind: 'friend',
      happend: 'happened',
      wierd: 'weird',
      cannpt: 'cannot',
      usefull: 'useful',
      wouldnt: "wouldn't",
      dont: "don't",
      realy: 'really',
      helo: 'hello',
    })
  })
  it('is sure only when nothing else comes close', () => {
    expect(suggestionsFor(spell, 'teh')?.sure).toBe(true)
    expect(suggestionsFor(spell, 'recieve')?.sure).toBe(true)
    // happened, happens, happen: a click takes the first; fix all leaves it.
    expect(suggestionsFor(spell, 'happend')).toMatchObject({ fixes: ['happened', 'happens', 'happen', 'append'], sure: false })
  })
  it('capitalises a name, day, month or language written in lowercase', () => {
    expect(['october', 'monday', 'english'].map((w) => fixFor(spell, w))).toEqual(['October', 'Monday', 'English'])
  })
  it('never marks a real word, a name, or a word it has no near fix for', () => {
    for (const w of ['form', 'colour', 'color', 'jot', 'Kubernetes', 'kubernetes', 'alot', 'ok', 'x2']) expect(fixFor(spell, w)).toBeNull()
  })
  it('checks a capitalised word only where a sentence starts, and keeps the capital', () => {
    const first = (word: string, before: string) => suggestionFor(spell, word, before)?.fixes[0] ?? null
    expect(first('Teh', '')).toBe('The')
    expect(first('Teh', 'It works. ')).toBe('The')
    expect(first('Teh', '## ')).toBe('The')
    expect(first('Teh', '- ')).toBe('The')
    expect(first('Teh', '- [ ] ')).toBe('The')
    expect(first('Teh', '> - ')).toBe('The')
    expect(first('Teh', '**')).toBe('The')
    expect(first('Teh', 'It works. “')).toBe('The')
    expect(first('Teh', 'I met **')).toBeNull()
    expect(first('Teh', 'I met ')).toBeNull()
    expect(first('TEH', '')).toBeNull()
    expect(first('teh', 'I met ')).toBe('the')
    // Already right, at a sentence's start or anywhere: never marked.
    expect(first('Tuesday', '')).toBeNull()
    expect(first('Thursday', 'It was. ')).toBeNull()
  })
})

// Found in the round 8 run-in (spelling-fixtures/eval-report.md).
describe('spelling hard cases', () => {
  it('reaches long typos two slips from the word', () => {
    expect(['immedietly', 'proffesional', 'maintainance', 'accidently', 'incidently'].map((w) => fixFor(spell, w))).toEqual(['immediately', 'professional', 'maintenance', 'accidentally', 'incidentally'])
  })
  it('leaves alone a run of letters longer than any word, quickly', () => {
    const t0 = performance.now()
    expect(suggestionFor(spell, 'qwhrtkl'.repeat(30), '')).toBeNull()
    expect(performance.now() - t0).toBeLessThan(50)
  })
  it('is never sure when a commoner word is as near', () => {
    for (const w of ['abd', 'frim', 'persue']) expect(suggestionFor(spell, w, '')?.sure, w).toBe(false)
    for (const w of ['teh', 'adn', 'recieve']) expect(suggestionFor(spell, w, '')?.sure, w).toBe(true)
  })
  it('leaves acronyms and abbreviations in small letters alone, not a missed vowel key', () => {
    for (const w of ['html', 'pdf', 'http', 'txt', 'css']) expect(suggestionFor(spell, w, ''), w).toBeNull()
    expect(fixFor(spell, 'wprk')).toBe('work')
    expect(fixFor(spell, 'thw')).toBe('the')
  })
  it('is never sure of a capital alone onto a rare name', () => {
    expect(suggestionFor(spell, 'lang', '')?.sure ?? false).toBe(false)
    expect(suggestionFor(spell, 'dir', '')?.sure ?? false).toBe(false)
  })
  it('is never sure of a fix for a known word behind a prefix', () => {
    // A stand-in dictionary: "debounce" (de + bounce) was "fixed" to "denounce".
    const words = new Set(['bounce', 'denounce'])
    const small = { correct: (w: string) => words.has(w), suggest: () => ['denounce'] }
    expect(suggestionFor(small, 'debounce', '')).toEqual({ fixes: ['denounce'], sure: false })
    expect(suggestionFor(small, 'denoucne', '')).toEqual({ fixes: ['denounce'], sure: true })
  })
  it('checks a word with an apostrophe, in the apostrophe typed', () => {
    expect(["does'nt", 'would’nt', "freind's", 'freind’s'].map((w) => fixFor(spell, w))).toEqual(["doesn't", 'wouldn’t', "friend's", 'friend’s'])
    for (const w of ["doesn't", 'doesn’t', "y'all", "o'clock", "rock'n'roll", "y'know", "where'd", "children's"]) expect(suggestionFor(spell, w, ''), w).toBeNull()
    expect(suggestionFor(spell, "Does'nt", '')?.fixes[0]).toBe("Doesn't")
  })
  it('takes one vowel for another as a near slip, but never a sure one alone', () => {
    // "humerous" was surely "numerous" (a neighbouring key) over "humorous".
    expect(suggestionFor(spell, 'humerous', '')).toMatchObject({ fixes: ['numerous', 'humorous', 'humerus'], sure: false })
    expect(['visable', 'seperate', 'definately', 'independant'].map((w) => fixFor(spell, w))).toEqual(['visible', 'separate', 'definitely', 'independent'])
  })
  it('ranks a contraction as common as its word', () => {
    expect(['theres', 'arent', 'itll', 'aint', 'ive'].map((w) => fixFor(spell, w))).toEqual(["there's", "aren't", "it'll", "ain't", "I've"])
    for (const w of ['theres', 'arent', 'youre']) expect(suggestionFor(spell, w, '')?.sure, w).toBe(true)
  })
  it('is never sure of a fix for a regular form of a known verb', () => {
    // "formatter" beside "formatted" and "formatting" was "fixed" to "formatted".
    const words = new Set(['format', 'formatted', 'formatting'])
    const small = { correct: (w: string) => words.has(w), suggest: () => ['formatted'] }
    expect(suggestionFor(small, 'formatter', '')).toEqual({ fixes: ['formatted'], sure: false })
    // A misspelled ending has no such family: "formating" isn't known.
    expect(suggestionFor(small, 'formated', '')).toEqual({ fixes: ['formatted'], sure: true })
    for (const w of ['occured', 'begining', 'prefered', 'noticable', 'managable']) expect(suggestionFor(spell, w, '')?.sure, w).toBe(true)
  })
  it('knows plurals and modern words the SCOWL lists lacked', () => {
    for (const w of ['durations', 'dialogs', 'workspaces', 'backend', 'debounce', 'minimap', 'roadmap', 'tooltip', 'memoised']) expect(suggestionFor(spell, w, ''), w).toBeNull()
    // Spelling hammer: "fix" changed formatter, deps and avif; json, yaml as acronyms.
    for (const w of ['formatter', 'deps', 'avif', 'minifier', 'transpiled', 'deserialized', 'hostname', 'json', 'yaml', 'stdout']) expect(suggestionFor(spell, w, ''), w).toBeNull()
  })
})

describe('word levels', () => {
  it('are looked up exactly as the list says', () => {
    const freq = readFileSync('public/dict/en.freq', 'utf8')
    const lines = freq.split('\n').filter(Boolean).map((l) => l.split(' '))
    // Every 997th word of every level, plus some that aren't listed.
    for (const [level, ...words] of lines) for (let i = 0; i < words.length; i += 997) expect(levelOf(words[i])).toBe(Number(level))
    expect(levelOf('qzxv')).toBeUndefined()
    expect(levelOf('')).toBeUndefined()
  })
})
