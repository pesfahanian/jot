import { describe, expect, it } from 'vitest'
import { imageIdsIn, IMAGE_SCHEME } from './imageUrls'
import { altFor, webImage } from '@/editor/images'

describe('stored image references', () => {
  it('finds each id once, any case', () => {
    expect(imageIdsIn('a ![x](img:ab12) b ![y]( img:AB12 ) ![z](img:cd34) [link](img:ef56)')).toEqual(['ab12', 'cd34', 'ef56'])
    expect(imageIdsIn('![x](https://e.com/a.png) img:ab12')).toEqual([])
  })
  it('knows the scheme', () => {
    expect(IMAGE_SCHEME.exec('img:ab12')?.[1]).toBe('ab12')
    expect(IMAGE_SCHEME.test('img:ab12/x')).toBe(false)
  })
})

describe('pasting an image', () => {
  it('keeps the address of one web image', () => {
    expect(webImage('<meta charset="utf-8"><img src="https://e.com/a.png?x=1&amp;y=2" alt="a cat">')).toEqual({ src: 'https://e.com/a.png?x=1&y=2', alt: 'a cat' })
    expect(webImage("<img alt='' src='https://e.com/b.jpg'>")).toEqual({ src: 'https://e.com/b.jpg', alt: '' })
  })
  it('stores anything else', () => {
    expect(webImage('')).toBeNull()
    expect(webImage('<img src="http://e.com/a.png">')).toBeNull()
    expect(webImage('<img src="data:image/png;base64,AAA">')).toBeNull()
    expect(webImage('<img src="https://e.com/a.png"><img src="https://e.com/b.png">')).toBeNull()
  })
  it('takes alt text from a file name', () => {
    expect(altFor('image.png')).toBe('image')
    expect(altFor('Screenshot 2026-12-20 at 10.15.03.png')).toBe('Screenshot 2026-12-20 at 10.15.03')
    expect(altFor('a [b].jpg')).toBe('a  b')
    expect(altFor('.png')).toBe('image')
  })
})
