import { describe, expect, it } from 'vitest'
import { CARD_LAST_MOVE, LAST_MOVE, LAST_MOVE_OPACITY, SQUARE_DARK, SQUARE_LIGHT, readBoardColours } from './colors'

/** A token reader over a fixed table, as getComputedStyle answers: the declared text, '' when unset. */
const tokens = (table: Record<string, string>) => (token: string) => table[token] ?? ''

describe('readBoardColours', () => {
  it('takes the board tokens as the page has them (a preset’s)', () => {
    const c = readBoardColours(tokens({ '--square-light': ' #ebecd0', '--square-dark': '#779556 ', '--last-move': ' rgba(246, 226, 76, 0.55)' }))
    expect(c.light).toBe('#ebecd0')
    expect(c.dark).toBe('#779556')
    expect(c.lastMove).toBe('rgba(246, 226, 76, 0.55)')
    // The 3D board's last-move tint: the colour without its alpha, and the alpha as the material's opacity.
    expect(c.lastMove3d).toEqual({ color: 'rgb(246, 226, 76)', opacity: 0.55 })
  })

  it('falls back to the wood constants when a token can’t be read (no stylesheet, no document)', () => {
    const c = readBoardColours(tokens({}))
    expect(c).toEqual({ light: SQUARE_LIGHT, dark: SQUARE_DARK, lastMove: CARD_LAST_MOVE, lastMove3d: { color: LAST_MOVE, opacity: LAST_MOVE_OPACITY } })
  })

  it('reads an opaque last-move colour as opacity 1, and an unreadable one as the default tint', () => {
    expect(readBoardColours(tokens({ '--last-move': '#f6e24c' })).lastMove3d).toEqual({ color: '#f6e24c', opacity: 1 })
    expect(readBoardColours(tokens({ '--last-move': 'color-mix(in srgb, red, blue)' })).lastMove3d).toEqual({ color: LAST_MOVE, opacity: LAST_MOVE_OPACITY })
  })
})
