import { describe, expect, it } from 'vitest'
import { cssToken, parseColour } from './cssTokens'

describe('parseColour', () => {
  it('reads hex, short hex, rgb() and rgba(), spaces or none', () => {
    expect(parseColour('#1d4ed8')).toEqual({ r: 29, g: 78, b: 216, a: 1 })
    expect(parseColour(' #fA0 ')).toEqual({ r: 255, g: 170, b: 0, a: 1 })
    expect(parseColour('rgb(1, 2, 3)')).toEqual({ r: 1, g: 2, b: 3, a: 1 })
    expect(parseColour('rgba(155,199,0,.42)')).toEqual({ r: 155, g: 199, b: 0, a: 0.42 })
  })

  it('is null for any other form', () => {
    for (const css of ['', 'red', '#12345', 'color-mix(in srgb, red, blue)', 'hsl(0 0% 0%)']) expect(parseColour(css), css).toBeNull()
  })
})

describe('cssToken', () => {
  it('is empty with no document (node)', () => {
    expect(cssToken('--accent')).toBe('')
  })
})
