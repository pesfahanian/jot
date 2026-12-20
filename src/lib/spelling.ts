// The ranking layer of spelling suggestions. It runs inside the speller
// worker (lib/speller.worker.ts), on top of Hunspell (lib/hunspell.ts;
// open decision #30, 2026-11-21 — nspell before). English keeps exactly the
// suggestions it had: the candidates are generated the way nspell did
// (lib/candidates.ts), and the fixture in spelling-fixtures/ holds the
// engine to it.
//
// Spelling suggestions (Phase 16, made suggestions on 2026-11-15; research
// in docs/research/phase-16-2026-10.md): a merged en_US + en_GB Hunspell
// dictionary (public/dict/, built by scripts/build-dictionary.mjs), loaded
// only when the setting is on; other languages from packs (lib/packs.ts).
//
// Any word the dictionary doesn't know is marked when a fix is near enough
// (owner, 2026-11-16: best guess, like the browser's first suggestion). The
// dictionary's suggestions come in no useful order, so Jot ranks them:
// first by the kind of slip — two letters swapped, a letter left out, a
// neighbouring key — then by how common the word is (en.freq, SCOWL's
// levels; English only), then by the dictionary's own order. "happend" →
// "happened" (a letter left out) before "happens" (a neighbouring key). A
// real word is never marked, so "form" for "from" is left alone.
//
// The top suggestion is what a click applies; the right-click menu offers
// the next few. A fix is "sure" when nothing else comes close — "fix all"
// applies only those, so a batch never makes a silent wrong guess.

import { ENGLISH, type SpellLanguage } from './languages'

// What the ranking needs from an engine.
export interface Speller {
  correct(word: string): boolean
  suggest(word: string): string[]
}

// Typos whose best fix is wrong ("alot" is two words, not "alto").
const NEVER = new Set(['alot'])

// How common each word is: its SCOWL level (10 the most common, to 50).
// Kept compactly (memory report, finding 3): each level's words sorted into
// one string with their start offsets, looked up by binary search — a
// fraction of the 3.5 MB a Map of 63,000 words took, with the same answers.
interface Level {
  level: number
  text: string
  starts: Uint32Array
}
let levels: Level[] = []
export function setFrequencies(text: string) {
  levels = []
  for (const line of text.split('\n')) {
    const [level, ...words] = line.split(' ')
    if (!words.length) continue
    words.sort()
    const starts = new Uint32Array(words.length + 1)
    let at = 0
    words.forEach((w, i) => {
      starts[i] = at
      at += w.length + 1
    })
    starts[words.length] = at
    levels.push({ level: Number(level), text: words.join('\n') + '\n', starts })
  }
}
export function levelOf(word: string): number | undefined {
  for (const { level, text, starts } of levels) {
    let lo = 0
    let hi = starts.length - 2
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      const w = text.slice(starts[mid], starts[mid + 1] - 1)
      if (w === word) return level
      if (w < word) lo = mid + 1
      else hi = mid - 1
    }
  }
  return undefined
}
// How common a word is, for ranking: its level, in small letters if need be.
// SCOWL's lists have no word with an apostrophe, so a contraction counts as
// its word ("there's" as "there", "doesn't" as "does", "they'll" as "they"),
// one of no word ("can't", "won't", "ain't") as a common one (spelling
// hammer: "theres" came out "threes", "arent" "parent", "itll" "till"). A
// possessive stays unlisted, below the plural ("tomatos" → "tomatoes", not
// "tomato's"): 's counts as "is" only after these.
const IS = new Set(['it', 'that', 'there', 'here', 'what', 'who', 'where', 'how', 'when', 'why', 'he', 'she', 'let'])
const commonness = (w: string): number | undefined => {
  const found = levelOf(w) ?? levelOf(w.toLowerCase())
  if (found !== undefined || !w.includes("'")) return found
  const base = w.replace(/n't$|'(?:s|d|ll|re|ve|m)$/, '')
  if (base === w || (w.endsWith("'s") && !IS.has(base.toLowerCase()))) return undefined
  return commonness(base) ?? (w.endsWith("n't") ? 20 : undefined)
}
// A small push down the list for rarer words; one not listed is rarer still.
const RARITY: Record<number, number> = { 10: 0, 20: 0.1, 35: 0.2, 40: 0.25, 50: 0.3 }
const rarity = (w: string) => RARITY[commonness(w) ?? 0] ?? 0.45

// The cost of each kind of slip (a weighted Damerau–Levenshtein distance
// from what was typed to the candidate). Lower is likelier.
// A doubled letter typed once or once too often ("usefull", "comited")
// and a contraction's missing apostrophe ("dont") are the commonest of all.
// A wrong accent (é for è, a for ä) is the smallest slip of a letter;
// English, all a–z, never meets it. In English one vowel for another
// ("seperate", "humerous") is the commonest misspelling of all, the
// unstressed vowels sounding alike: nearer than any other wrong letter, but
// never sure on its own (spelling hammer: "humerous" was surely "numerous";
// on 4,000 vowel and spelling-rule typos, top-1 83% → 87% and sure-wrong
// 32 → 7).
const COST = { swap: 0.5, doubled: 0.5, apostrophe: 0.3, accent: 0.3, missing: 0.7, neighbour: 0.8, vowel: 0.85, extra: 0.9, other: 1 }
const base = (ch: string) => ch.normalize('NFD').replace(/\p{M}+/gu, '')
// Beyond this the candidate is a different word, not a fix.
const MAX_COST = 2.2

// Each key's neighbours on a language's keyboard (its rows, offset as on a
// real keyboard).
const neighbourMaps = new Map<string, Map<string, Set<string>>>()
function neighboursOf(lang: SpellLanguage): Map<string, Set<string>> {
  let map = neighbourMaps.get(lang.code)
  if (map) return map
  map = new Map()
  const rows = lang.rows.map((r) => [...r])
  rows.forEach((row, r) =>
    row.forEach((ch, c) => {
      const near = new Set<string>()
      for (const [dr, dc] of [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, -1], [1, 0]]) {
        const k = rows[r + dr]?.[c + dc]
        if (k) near.add(k)
      }
      map!.set(ch, near)
    }),
  )
  neighbourMaps.set(lang.code, map)
  return map
}

export function slipCost(typed: string, word: string, lang: SpellLanguage = ENGLISH): number {
  const NEIGHBOURS = neighboursOf(lang)
  const a = [...typed.toLowerCase()]
  const b = [...word.toLowerCase()]
  // A capital alone ("october" → "October") is barely a change.
  const caseOnly = a.join('') === b.join('') ? 0.05 : 0
  const d: number[][] = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0))
  // Typed a letter too many; left one out.
  const extra = (i: number) => (i > 1 && a[i - 1] === a[i - 2] ? COST.doubled : COST.extra)
  const missing = (j: number) => (b[j - 1] === "'" ? COST.apostrophe : j > 1 && b[j - 1] === b[j - 2] ? COST.doubled : COST.missing)
  for (let i = 1; i <= a.length; i++) d[i][0] = d[i - 1][0] + extra(i)
  for (let j = 1; j <= b.length; j++) d[0][j] = d[0][j - 1] + missing(j)
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const sub = a[i - 1] === b[j - 1] ? 0 : base(a[i - 1]) === base(b[j - 1]) ? COST.accent : NEIGHBOURS.get(a[i - 1])?.has(b[j - 1]) ? COST.neighbour : lang.code === 'en' && /[aeiou]/.test(a[i - 1]) && /[aeiou]/.test(b[j - 1]) ? COST.vowel : COST.other
      d[i][j] = Math.min(d[i - 1][j] + extra(i), d[i][j - 1] + missing(j), d[i - 1][j - 1] + sub)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + COST.swap)
    }
  return d[a.length][b.length] + caseOnly
}

export interface Suggestion {
  // Best first; the first is what a click applies.
  fixes: string[]
  // Nothing else comes close: safe for "fix all".
  sure: boolean
}

// Sure: one small slip away (a swap, a missing or doubled letter, a
// neighbouring key, a capital), and nothing else close behind.
const SURE_GAP = 0.25
const SURE_COST = 0.8
const SHOWN = 4

// Each word is looked up once per dictionary: suggest() is slow, and a
// document repeats its words.
const memo = new WeakMap<object, Map<string, Suggestion | null>>()

// What a word may look like in each language: English in plain a–z, with
// apostrophes (straight or curly) since the spelling hammer; other Latin
// languages with their accented letters; Arabic script with its marks and
// the ZWNJ.
interface Shape {
  lower: RegExp
  fix: RegExp
  capital: RegExp
}
const SHAPES: Record<'en' | 'latin' | 'arabic', Shape> = {
  en: { lower: /^[a-z]+(?:['’][a-z]+)*$/, fix: /^[A-Za-z]+(?:'[A-Za-z]+)?$/, capital: /^[A-Z](?:[a-z]+(?:['’][a-z]+)*|(?:['’][a-z]+)+)$/ },
  latin: { lower: /^\p{Ll}+$/u, fix: /^[\p{L}]+(?:['’-][\p{L}]+)*$/u, capital: /^\p{Lu}\p{Ll}+$/u },
  arabic: { lower: /^[\p{Script=Arabic}\p{M}\u200c]+$/u, fix: /^[\p{Script=Arabic}\p{M}\u200c]+$/u, capital: /(?!)/ },
}
const shapeOf = (lang: SpellLanguage) => (lang.code === 'en' ? SHAPES.en : SHAPES[lang.script])

export function suggestionsFor(spell: Speller, word: string, lang: SpellLanguage = ENGLISH): Suggestion | null {
  let known = memo.get(spell)
  if (!known) memo.set(spell, (known = new Map()))
  if (known.has(word)) return known.get(word)!
  const found = rank(spell, word, lang)
  known.set(word, found)
  return found
}

// The best fix alone (tests, and anything that needs one word).
export const fixFor = (spell: Speller, word: string, lang: SpellLanguage = ENGLISH) => suggestionsFor(spell, word, lang)?.fixes[0] ?? null

// A rival: another fix nearly as close (one slip more at most) that is
// more common than the best — "abnd" could be "band" or "and", "frim"
// "firm" or "from". Then the best isn't sure, whatever the gap in score
// (round 8 run-in: these were the sure-but-wrong fixes). How common is
// known for English only.
const RIVAL_SLACK = 0.5
// The commonest English words, a band above SCOWL's most common level:
// what tells "teh" → "the" (sure; "ten" is far rarer) from "abd" → "bad"
// ("and" is far commoner) — SCOWL puts all four in its top level.
const COMMONEST = new Set(
  'the of and to in is you that it he was for on are as with his they at be this have from or one had by but not what all were we when your can said there use an each which she do how their if will up other about out many then them these so some her would make like him into time has look two more write go see number no way could people my than first water been call who its now find long down day did get come made may part over new sound take only little work know place year live me back give most very after thing our just name good sentence man think say great where help through much before line right too mean old any same tell boy follow came want show also around form three small set put end does another well large must big even such because turn here why ask went men read need land different home us move try kind hand picture again change off play spell air away animal house point page letter mother answer found study still learn should world high every near add food between own below country plant last school father keep tree never start city earth eye light thought head under story saw left few while along might close something seem next hard open example begin life always those both paper together got group often run important until children side feet car mile night walk white sea began grow took river four carry state once book hear stop without second later miss idea enough eat face watch far really almost let above girl sometimes mountain cut young talk soon list song being leave family it\'s'.split(' '),
)
function rivalled(word: string, best: string, scored: { s: string }[], lang: SpellLanguage): boolean {
  if (lang.code !== 'en') return false
  const cost = slipCost(word, best, lang)
  const level = (w: string) => (COMMONEST.has(w) ? 5 : (commonness(w) ?? 99))
  return scored.some((c) => c.s !== best && slipCost(word, c.s, lang) <= cost + RIVAL_SLACK && level(c.s) < level(best))
}

// A known word behind a common prefix — "debounce", "unminified",
// "prerender": most likely a coinage the dictionary hasn't caught up with,
// so its fix is never sure (round 8 run-in: "fix" turned "debounce" into
// "denounce"). It is still marked, for a click. Suffixes and two joined
// words are left out: "managable" and "allready" look just like
// "resumable" and "minimap", and the typos are far commoner; the
// dictionary's added words (scripts/en-extra.txt) cover the coinages.
const PREFIXES = ['un', 're', 'pre', 'de', 'non', 'mini', 'micro', 'multi', 'sub', 'super', 'over', 'under', 'auto', 'co', 'inter', 'anti', 'dis', 'post', 'meta', 'out']
// A stem the dictionary knows with two other of the endings verbs take, one
// of them -ed or -ing ("formatter" beside "formatted" and "formatting",
// "memoization" beside "memoized" and "memoizing"): a regular word the lists
// lack, not a slip (spelling hammer: "fix" turned "formatter" into
// "formatted"). A misspelled ending isn't regular this way: "stoped" has no
// "stoping", "occured" no "occuring"; nor is a soft c or g before -able
// ("noticable", "managable": the e stays).
const ENDINGS = [['ed'], ['ing', 'ings'], ['er', 'ers'], ['able'], ['ation', 'ations']]
const regular = (spell: Speller, word: string) =>
  ENDINGS.flat().some((e) => {
    if (!word.endsWith(e)) return false
    const stem = word.slice(0, -e.length)
    if (stem.length < 4 || (e[0] === 'a' && /[cg]$/.test(stem))) return false
    const others = ENDINGS.filter((f) => !f.includes(e) && f.some((o) => spell.correct(stem + o)))
    return others.length >= 2 && others.some((f) => f[0] === 'ed' || f[0] === 'ing')
  })
const coinage = (spell: Speller, word: string) => PREFIXES.some((p) => word.startsWith(p) && word.length - p.length >= 5 && spell.correct(word.slice(p.length))) || regular(spell, word)

// A word with an apostrophe, in English (spelling hammer: before, any such
// word went unchecked, so "does'nt", "would'nt", "freind's" were never
// marked). Checked with a straight apostrophe, fixed in the one typed. A
// possessive is its word's: "freind's" → "friend's", a name's ("nspell's")
// marked as the name would be. Anything else only for a small slip — the
// apostrophe in the wrong place ("does'nt" → "doesn't"), a letter — so
// "y'know" and "c'mon" are left alone, as is a known word's contraction
// the dictionary lacks ("where'd").
function apostrophe(spell: Speller, word: string, lang: SpellLanguage): Suggestion | null {
  const straight = word.replace(/’/g, "'")
  // A known word's contraction the dictionary lacks ("where'd") is fine.
  const contracted = /^([a-z]+)'(?:d|ll|re|ve|m)$/.exec(straight)
  if (spell.correct(straight) || (contracted && spell.correct(contracted[1]))) return null
  const typed = (f: string) => (word.includes('’') ? f.replace(/'/g, '’') : f)
  const own = /^([a-z]+)'s$/.exec(straight)
  if (own) {
    const found = suggestionsFor(spell, own[1], lang)
    if (!found) return null
    const fixes = found.fixes.filter((f) => !f.includes("'") && spell.correct(`${f}'s`))
    return fixes.length ? { fixes: fixes.map((f) => typed(`${f}'s`)), sure: found.sure && fixes.length === found.fixes.length } : null
  }
  const found = ranked(spell, straight, lang)
  if (!found || slipCost(straight, found.fixes[0], lang) >= 1) return null
  return { fixes: found.fixes.map(typed), sure: found.sure }
}

// Longer than any word: left alone (spelling hammer: a 200-letter run of
// letters took the worker 2–4 s; English's longest word has 45, German's
// compounds run longer).
const longest = (lang: SpellLanguage) => (lang.code === 'en' ? 45 : 64)

function rank(spell: Speller, word: string, lang: SpellLanguage): Suggestion | null {
  const shape = shapeOf(lang)
  if ([...word].length < 3 || [...word].length > longest(lang) || !shape.lower.test(word) || (lang.code === 'en' && NEVER.has(word)) || spell.correct(word)) return null
  if (lang.code === 'en' && /['’]/.test(word)) return apostrophe(spell, word, lang)
  return ranked(spell, word, lang)
}

function ranked(spell: Speller, word: string, lang: SpellLanguage): Suggestion | null {
  const shape = shapeOf(lang)
  // How common a word is counts for English only (the one frequency list).
  const rare = lang.code === 'en' ? rarity : () => 0
  // Outside English, a word typed in small letters isn't offered in capitals (Strasse → STRASSE).
  const candidates = [...new Set(spell.suggest(word))].filter((s) => s !== word && shape.fix.test(s) && (lang.code === 'en' || [...s].length < 2 || s !== s.toUpperCase() || s === s.toLowerCase()))
  const scored = candidates
    .map((s, i) => ({ s, edit: slipCost(word, s, lang), i }))
    .filter((c) => c.edit <= MAX_COST)
    .map((c) => ({ s: c.s, score: c.edit + rare(c.s) + c.i * 0.001 }))
    .sort((x, y) => x.score - y.score)
  if (!scored.length) return null
  // An acronym written in small letters ("html" for HTML) is left alone.
  if (scored.some((c) => c.s.toLowerCase() === word && c.s === c.s.toUpperCase())) return null
  const best = scored[0]
  // No vowel, and the fix only adds letters ("txt" → "text", "src"): an
  // abbreviation, not a slip — a missed vowel key ("wprk", "thw") still is.
  if (lang.code === 'en' && !/[aeiouy]/.test(word) && [...best.s].length > [...word].length) return null
  // A capital alone away from a name few would mean ("dir" → "Dir",
  // "lang" → "Lang") is never sure; "arabic" → "Arabic" can be.
  const caseOnly = best.s.toLowerCase() === word.toLowerCase()
  const unsure = lang.code === 'en' && ((caseOnly && levelOf(best.s) === undefined) || coinage(spell, word))
  // Never sure in Farsi (owner, 2026-11-21, open decision #32): the dictionary
  // is formal Persian, so spoken forms (میخوام) look like typos; a click can
  // still fix one, but "fix all" leaves them alone.
  const sure = lang.code !== 'fa' && !unsure && slipCost(word, best.s, lang) <= SURE_COST && (scored.length === 1 || scored[1].score - best.score >= SURE_GAP) && !rivalled(word, best.s, scored, lang)
  return { fixes: scored.slice(0, SHOWN).map((c) => c.s), sure }
}

// A capitalised word is checked only where a sentence starts (a line's
// start, after list, quote, task or heading markers, or after . ! ?, and
// after an opening quote, bracket or emphasis there — spelling hammer:
// "- [ ] Recieve", "> - Recieve", "**Recieve**", "“Recieve" went
// unchecked); anywhere else it's most likely a name. The fixes keep the
// capital.
const SENTENCE_START = /(^\s*(?:(?:#{1,6}|[-*+>]|[\d\u06F0-\u06F9\u0660-\u0669]+[.)]|\[[ xX]\])\s+)*|[.!?]["'”’)\]*_]*\s+)["'“‘(\[*_]*$/

export function suggestionFor(spell: Speller, word: string, before: string, lang: SpellLanguage = ENGLISH): Suggestion | null {
  const shape = shapeOf(lang)
  if (shape.lower.test(word)) return suggestionsFor(spell, word, lang)
  if (!shape.capital.test(word) || !SENTENCE_START.test(before) || spell.correct(word)) return null
  const found = suggestionsFor(spell, word.toLowerCase(), lang)
  if (!found) return null
  // "Tuesday" checked as "tuesday" comes back as itself: not a typo.
  const fixes = [...new Set(found.fixes.map((f) => f[0].toUpperCase() + f.slice(1)))].filter((f) => f !== word)
  return fixes.length ? { fixes, sure: found.sure && fixes.length === found.fixes.length } : null
}
