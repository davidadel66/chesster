/**
 * Every colour the 3D stage draws (design-v2 §4.1: the one documented exception to "no colour literals
 * outside App.css :root"). WebGL materials and canvas textures can't read CSS variables, so the values
 * mirror the App.css tokens named beside them (inventory §1.1, §4.2–§4.6). The board's own colours (its squares
 * and the last move's tint) are read from the tokens when a stage starts (`readBoardColours`), so a board preset
 * (<html data-board>, ui-ux 12) and the dark theme colour the stage too; the constants are their fallbacks. The
 * rest comes in two palettes, light and dark (ui-ux 22, ADR 0018), picked by the system's setting when a stage
 * starts (`stagePalette`): each card mirrors its theme's tokens (colors.test.ts reads App.css to check).
 */

// three.js materials and lights (light)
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

// canvas textures (board top, reply cards) (light)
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

/** What the stage draws apart from the board's squares and tint: the 3D materials and lights, and the cards. */
export interface StagePalette {
  frame: number
  pieceWhite: number
  pieceBlack: number
  hemiSky: number
  hemiGround: number
  sun: number
  /** The ground's shadow under the board (a ShadowMaterial's opacity). */
  shadowOpacity: number
  curve: number
  curveHot: number
  card: { bg: string; border: string; borderHot: string; text: string; muted: string; track: string; bar: string; barHot: string }
}

export const LIGHT_STAGE: StagePalette = {
  frame: FRAME,
  pieceWhite: PIECE_WHITE,
  pieceBlack: PIECE_BLACK,
  hemiSky: HEMI_SKY,
  hemiGround: HEMI_GROUND,
  sun: SUN,
  shadowOpacity: 0.13,
  curve: CURVE,
  curveHot: CURVE_HOT,
  card: {
    bg: CARD_BG,
    border: CARD_BORDER,
    borderHot: CARD_BORDER_HOT,
    text: CARD_TEXT,
    muted: CARD_MUTED,
    track: CARD_TRACK,
    bar: CARD_BAR,
    barHot: CARD_BAR_HOT,
  },
}

/** The dark theme's stage: the dark tokens on the cards, a darker frame (--frame-wood), a dimmer sky, a deeper shadow. */
export const DARK_STAGE: StagePalette = {
  frame: 0x7d5b3d, // --frame-wood (dark)
  pieceWhite: PIECE_WHITE,
  pieceBlack: PIECE_BLACK,
  hemiSky: 0xf2e8d8,
  hemiGround: 0x5a5046,
  sun: SUN,
  shadowOpacity: 0.4,
  curve: CURVE, // --edge (the same in dark)
  curveHot: 0x7aa2ff, // --accent (dark)
  card: {
    bg: '#1e1b18', // --surface
    border: '#36312b', // --border
    borderHot: '#7aa2ff', // --accent
    text: '#ece7df', // --text
    muted: '#a39b8f', // --muted
    track: '#26221e', // --surface-2
    bar: CARD_BAR, // --edge
    barHot: '#7aa2ff', // --accent
  },
}

/** Whether the system asks for dark (`match`: matchMedia's answer; none, as in Vitest's node, is light). */
export function prefersDark(match?: (query: string) => boolean): boolean {
  const ask = match ?? (typeof matchMedia === 'undefined' ? () => false : (q: string) => matchMedia(q).matches)
  return ask('(prefers-color-scheme: dark)')
}

/** The stage's palette for the system's setting (or for `dark` when given), read once when a stage starts. */
export function stagePalette(dark: boolean = prefersDark()): StagePalette {
  return dark ? DARK_STAGE : LIGHT_STAGE
}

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
