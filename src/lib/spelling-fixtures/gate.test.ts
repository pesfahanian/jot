import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Speller } from '@/lib/spelling'
import { englishSpeller, fixture, measure, proseAlarms, slips } from './eval'

// The English spelling gate (round 8 run-in; before it, the gate held
// English to nspell's exact answers, mistakes and all). Every change to
// the checker, its ranking or its dictionary must keep these — the numbers
// are just under what the run-in and the spelling hammer reached
// (eval-report.md has the full run).
// What must never happen: "fix" changing a word to the wrong one, a word
// that must be left alone being marked, "fix" changing a correct word in
// the docs' prose.

let spell: Speller & { dispose(): void }
beforeAll(async () => {
  spell = await englishSpeller()
}, 60_000)
afterAll(() => spell?.dispose())

describe('English spelling gate', () => {
  it('real misspellings (en-typos.tsv): right, never wrongly sure, never marks what must be left alone', () => {
    const { all, wrong } = measure(spell, fixture())
    expect(wrong).toEqual([])
    expect(all.alone).toBe(134)
    expect(all.marked / all.typos).toBeGreaterThanOrEqual(0.98)
    expect(all.top1 / all.typos).toBeGreaterThanOrEqual(0.945)
    expect(all.top4 / all.typos).toBeGreaterThanOrEqual(0.98)
    expect(all.sure / all.typos).toBeGreaterThanOrEqual(0.64)
  }, 60_000)

  it('one keyboard slip in a common word: found, and "fix" almost never guesses wrong', () => {
    const { all } = measure(spell, slips(spell, 500, false, 7))
    expect(all.marked / all.typos).toBeGreaterThanOrEqual(0.99)
    expect(all.top1 / all.typos).toBeGreaterThanOrEqual(0.93)
    expect(all.sureWrong).toBeLessThanOrEqual(1)
  }, 60_000)

  it('two slips: mostly found, rarely wrongly sure', () => {
    const { all } = measure(spell, slips(spell, 250, true, 11))
    expect(all.marked / all.typos).toBeGreaterThanOrEqual(0.78)
    expect(all.top1 / all.typos).toBeGreaterThanOrEqual(0.48)
    expect(all.sureWrong).toBeLessThanOrEqual(1)
  }, 60_000)

  it('the docs\' prose: "fix" changes no correct word, and few are marked', () => {
    const { words, alarms } = proseAlarms(spell)
    expect(words).toBeGreaterThan(15_000)
    expect(alarms.filter(([, m]) => m.sure).map(([w, m]) => `${w} → ${m.fixes[0]}`)).toEqual([])
    expect(alarms.length).toBeLessThanOrEqual(25)
  }, 60_000)
})
