import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CARD_LAST_MOVE, LAST_MOVE, LAST_MOVE_OPACITY, SQUARE_DARK, SQUARE_LIGHT, prefersDark, readBoardColours, stagePalette } from './colors'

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

// ui-ux 22: the stage's own colours come in two palettes, light and dark, picked when a stage starts from the
// system's setting. Each palette's card mirrors its theme's tokens in App.css (read as text, as styles.test.ts
// does), so the cards sit on the page like the rest of it.

const css = readFileSync(new URL('../../App.css', import.meta.url), 'utf8')

/** A token's value in the light :root (the first block), or in the dark override's :root when it sets it (else light's, as the cascade has it). */
function token(name: string, theme: 'light' | 'dark'): string {
  const value = (start: number) => {
    const block = css.slice(start, css.indexOf('}', start))
    return new RegExp(`\\s${name}:\\s*([^;]+);`).exec(block)?.[1].trim().toLowerCase()
  }
  const dark = theme === 'dark' ? value(css.indexOf(':root {', css.indexOf('@media (prefers-color-scheme: dark)'))) : undefined
  const found = dark ?? value(css.indexOf(':root {'))
  if (!found) throw new Error(`${name} not set in the light :root`)
  return found
}

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`
const full = (h: string) => (h.length === 4 ? `#${[...h.slice(1)].map((c) => c + c).join('')}` : h)

describe('stagePalette', () => {
  for (const theme of ['light', 'dark'] as const) {
    it(`${theme}: the cards and the hot curve wear the ${theme} tokens (surface, border, text, muted, track, bar, accent)`, () => {
      const p = stagePalette(theme === 'dark')
      expect(p.card).toEqual({
        bg: full(token('--surface', theme)),
        border: token('--border', theme),
        borderHot: token('--accent', theme),
        text: token('--text', theme),
        muted: token('--muted', theme),
        track: token('--surface-2', theme),
        bar: token('--edge', theme),
        barHot: token('--accent', theme),
      })
      expect(hex(p.curveHot)).toBe(token('--accent', theme))
    })
  }

  it('light is the stage as it was: the wood frame, the pieces, the lights, the soft shadow', () => {
    const p = stagePalette(false)
    expect({ frame: hex(p.frame), white: hex(p.pieceWhite), black: hex(p.pieceBlack), shadow: p.shadowOpacity }).toEqual({
      frame: '#9a6c45',
      white: '#f3e8d2',
      black: '#2a2420',
      shadow: 0.13,
    })
  })

  it('dark: a darker frame (the dark wood) and a deeper shadow, so the board sits on the dark page', () => {
    const [light, dark] = [stagePalette(false), stagePalette(true)]
    expect(dark.frame).not.toBe(light.frame)
    expect(dark.shadowOpacity).toBeGreaterThan(light.shadowOpacity)
  })

  it("prefersDark asks the system's colour scheme; no matchMedia (Vitest's node) is light", () => {
    const asked: string[] = []
    const match = (dark: boolean) => (q: string) => (asked.push(q), dark)
    expect(prefersDark(match(true))).toBe(true)
    expect(prefersDark(match(false))).toBe(false)
    expect(asked).toEqual(['(prefers-color-scheme: dark)', '(prefers-color-scheme: dark)'])
    expect(prefersDark()).toBe(false)
    expect(stagePalette()).toEqual(stagePalette(false))
  })
})
