import { describe, expect, it } from 'vitest'
import { cssToken, parseColour } from './cssToken'

// The one reader of App.css's tokens for what can't read a CSS variable (SVG attributes, WebGL, canvas), and the one
// parser of the colours it reads.

describe('parseColour', () => {
  it('reads #rgb and #rrggbb as channels, opaque', () => {
    expect(parseColour('#1d4ed8')).toEqual({ r: 29, g: 78, b: 216, alpha: 1 })
    expect(parseColour('#FfF')).toEqual({ r: 255, g: 255, b: 255, alpha: 1 })
  })

  it('reads rgb() and rgba() as getComputedStyle writes them, with the alpha', () => {
    expect(parseColour('rgb(28, 25, 23)')).toEqual({ r: 28, g: 25, b: 23, alpha: 1 })
    expect(parseColour('rgba(155, 199, 0, 0.42)')).toEqual({ r: 155, g: 199, b: 0, alpha: 0.42 })
    expect(parseColour('rgba(246,226,76,.55)')).toEqual({ r: 246, g: 226, b: 76, alpha: 0.55 })
  })

  it('trims the token’s surrounding space (a custom property keeps it)', () => {
    expect(parseColour('  #7aa2ff ')).toEqual({ r: 122, g: 162, b: 255, alpha: 1 })
  })

  it('is null for any other form', () => {
    for (const css of ['', 'red', '#12', '#12345', 'hsl(0, 0%, 0%)', 'color-mix(in srgb, red, blue)', 'rgb(1, 2)']) expect(parseColour(css), css).toBeNull()
  })
})

describe('cssToken', () => {
  it('is empty with no document (Vitest’s node)', () => {
    expect(cssToken('--accent')).toBe('')
  })
})
