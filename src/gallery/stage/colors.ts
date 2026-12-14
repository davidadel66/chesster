/**
 * Every colour the 3D stage draws (design-v2 §4.1: the one documented exception to "no colour literals
 * outside App.css :root"). WebGL materials and canvas textures can't read CSS variables, so the values
 * mirror the App.css tokens named beside them (inventory §1.1, §4.2–§4.6). The board's own colours (its squares
 * and the last move's tint) are read from the tokens when a stage starts (`readBoardColours`), so a board preset
 * (<html data-board>, ui-ux 12) colours the stage too; the constants are their fallbacks.
 */

// three.js materials and lights
export const FRAME = 0x9a6c45 // board frame (wood)
export const PIECE_WHITE = 0xf3e8d2
export const PIECE_BLACK = 0x2a2420
export const HEMI_SKY = 0xfffaf0
export const HEMI_GROUND = 0xcfc4b2
export const SUN = 0xfff6e8
export const LAST_MOVE = 0x9bc700 // --last-move, drawn at LAST_MOVE_OPACITY
export const LAST_MOVE_OPACITY = 0.42
export const CURVE_HOT = 0x1d4ed8 // --accent
export const CURVE = 0x8a8174 // --edge

// canvas textures (board top, reply cards)
export const SQUARE_LIGHT = '#f0d9b5' // --square-light
export const SQUARE_DARK = '#b58863' // --square-dark
export const CARD_BG = '#ffffff' // --surface
export const CARD_BORDER = '#e5dfd5' // --border
export const CARD_BORDER_HOT = '#1d4ed8' // --accent
export const CARD_TEXT = '#1c1917' // --text
export const CARD_MUTED = '#6b645b' // --muted
export const CARD_TRACK = '#f4f1ec' // --surface-2
export const CARD_BAR = '#8a8174' // --edge
export const CARD_BAR_HOT = '#1d4ed8' // --accent
export const CARD_LAST_MOVE = 'rgba(155,199,0,.42)' // --last-move

/** The board's colours as the stage draws them: the squares and the last move's tint (cards: as CSS; 3D: split). */
export interface BoardColours {
  light: string
  dark: string
  lastMove: string
  /** The 3D board's last-move tint: the colour without its alpha, and the alpha as the material's opacity. */
  lastMove3d: { color: number | string; opacity: number }
}

/** A token's value as the page computes it ('' with no document or no such token). */
function cssToken(token: string): string {
  return typeof document === 'undefined' ? '' : getComputedStyle(document.documentElement).getPropertyValue(token)
}

/** A hex or rgb()/rgba() colour split into an opaque colour and its alpha; null for any other form. */
function splitAlpha(css: string): { color: string; opacity: number } | null {
  if (/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(css)) return { color: css, opacity: 1 }
  const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(css)
  return m ? { color: `rgb(${m[1]}, ${m[2]}, ${m[3]})`, opacity: m[4] === undefined ? 1 : Number(m[4]) } : null
}

/** The board's colours from the page's tokens (`read`: getComputedStyle on <html>), each falling back to its constant. */
export function readBoardColours(read: (token: string) => string = cssToken): BoardColours {
  const token = (name: string, fallback: string) => read(name).trim() || fallback
  const lastMove = token('--last-move', CARD_LAST_MOVE)
  return {
    light: token('--square-light', SQUARE_LIGHT),
    dark: token('--square-dark', SQUARE_DARK),
    lastMove,
    lastMove3d: (lastMove === CARD_LAST_MOVE ? null : splitAlpha(lastMove)) ?? { color: LAST_MOVE, opacity: LAST_MOVE_OPACITY },
  }
}
