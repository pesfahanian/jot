import { describe, expect, it } from 'vitest'
import { customSetsPage, marginMm, PDF_DEFAULTS, pdfCss } from './pdfOptions'

describe('pdf options → print CSS', () => {
  it('sets the page, margins and body from the choices', () => {
    const css = pdfCss({ ...PDF_DEFAULTS, page: 'Letter', orientation: 'landscape', margins: 'wide', font: 'serif', size: 12 })
    expect(css).toContain('size: letter landscape;')
    expect(css).toContain('margin: 30mm;')
    expect(css).toContain('font-size: 12pt; line-height: 1.5;')
    expect(css).toContain('"Source Serif 4", "Vazirmatn"')
  })
  it('scales margins on A5', () => {
    expect(marginMm('wide', 'A5')).toBe(21)
    expect(marginMm('normal', 'A4')).toBe(20)
    expect(marginMm('narrow', 'A5')).toBe(8.89)
  })
  it('numbers pages — in Persian digits for a right-to-left document — or not at all', () => {
    expect(pdfCss(PDF_DEFAULTS)).toContain('content: counter(page);')
    expect(pdfCss(PDF_DEFAULTS, true)).toContain('content: counter(page, persian);')
    expect(pdfCss({ ...PDF_DEFAULTS, pageNumbers: false })).not.toContain('@bottom-center')
  })
  it('puts custom CSS last, after the preset', () => {
    const css = pdfCss({ ...PDF_DEFAULTS, preset: 'classic', customCss: 'h1 { color: red; }' })
    expect(css.lastIndexOf('h1 { color: red; }')).toBeGreaterThan(css.indexOf('text-align: justify'))
  })
  it('never justifies or italicises Farsi in the classic preset', () => {
    const css = pdfCss({ ...PDF_DEFAULTS, preset: 'classic' })
    expect(css).toContain('[dir="rtl"], [dir="rtl"] p { text-align: start; hyphens: manual; }')
    expect(css).toContain('h2[dir="rtl"], blockquote[dir="rtl"], [dir="rtl"] th { font-style: normal; }')
  })
  it('notices custom CSS that sets the page itself, ignoring comments', () => {
    expect(customSetsPage('@page { size: A3 }')).toBe(true)
    expect(customSetsPage('/* no @page here */ h1 { color: red }')).toBe(false)
  })
  it('justifies paragraphs and list items only when asked, after every look', () => {
    expect(pdfCss(PDF_DEFAULTS)).not.toContain(':root :is(p, li) { text-align: justify; }')
    for (const preset of ['jot', 'monochrome', 'classic'] as const) {
      const css = pdfCss({ ...PDF_DEFAULTS, preset, justify: true })
      expect(css).toContain(':root :is(p, li) { text-align: justify; }')
    }
    // After the look's own rules, so classic's Farsi reset doesn't win.
    const classic = pdfCss({ ...PDF_DEFAULTS, preset: 'classic', justify: true })
    expect(classic.indexOf(':root :is(p, li)')).toBeGreaterThan(classic.indexOf('A Farsi item'))
  })
  it('sizes table columns by whole words; only links and code break anywhere', () => {
    const css = pdfCss(PDF_DEFAULTS)
    expect(css).toContain('th, td { padding: 3px 6px; text-align: start; overflow-wrap: break-word; }')
    expect(css).toContain(':is(th, td) :is(a, code) { overflow-wrap: anywhere; }')
  })
  it('gives Farsi word gaps Vazirmatn\'s space, whatever the font', () => {
    for (const font of ['sans', 'serif', 'mono'] as const) expect(pdfCss({ ...PDF_DEFAULTS, font })).toMatch(/\[dir="rtl"\] \{ line-height: 1\.8; font-family: "Vazirmatn Spaces", /)
  })
  it('puts the page number where asked, bottom centre by default', () => {
    expect(pdfCss(PDF_DEFAULTS)).toContain('@bottom-center { content: counter(page)')
    expect(pdfCss({ ...PDF_DEFAULTS, pageNumberAt: 'top-right' })).toContain('@top-right { content: counter(page)')
    expect(pdfCss({ ...PDF_DEFAULTS, pageNumberAt: 'top-left' }, true)).toContain('@top-left { content: counter(page, persian)')
    expect(pdfCss({ ...PDF_DEFAULTS, pageNumbers: false, pageNumberAt: 'top-left' })).not.toContain('counter(page')
  })
  it('scales line height and block gaps with line spacing', () => {
    expect(pdfCss(PDF_DEFAULTS)).toContain('line-height: 1.55; margin: 0; }')
    const compact = pdfCss({ ...PDF_DEFAULTS, spacing: 'compact' })
    expect(compact).toContain('line-height: 1.395; margin: 0; }')
    expect(compact).toContain('[dir="rtl"] { line-height: 1.62;')
    const relaxed = pdfCss({ ...PDF_DEFAULTS, spacing: 'relaxed' })
    expect(relaxed).toContain('line-height: 1.782; margin: 0; }')
    expect(relaxed).toContain('p, ul, ol, blockquote, pre, table { margin: 0 0 1.035em; }')
  })
})

