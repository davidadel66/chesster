import { cssToken, parseColour } from '../../cssToken'

/**
 * Every colour the 3D stage draws. One of the few places with colour literals outside App.css's tokens (CLAUDE.md
 * names the others: the arrows' light fallbacks), because WebGL materials and canvas textures can't read CSS
 * variables, so the values mirror the App.css tokens named beside them (inventory §1.1, §4.2–§4.6). The board's own
 * colours (its squares and the last move's tint) are read from the tokens when a stage starts (`readBoardColours`),
 * so a board preset (<html data-board>, ui-ux 12) and the dark theme colour the stage too; the constants are their
 * fallbacks. The rest comes in two palettes, light and dark (ui-ux 22, ADR 0018), picked by the system's setting
 * when a stage starts (`stagePalette`): each card mirrors its theme's tokens (colors.test.ts reads App.css to check).
 */

// The board tokens' fallbacks, for a page whose tokens can't be read (light, wood).
export const SQUARE_LIGHT = '#f0d9b5' // --square-light
export const SQUARE_DARK = '#b58863' // --square-dark
export const CARD_LAST_MOVE = 'rgba(155,199,0,.42)' // --last-move, as the cards draw it
export const LAST_MOVE = 0x9bc700 // --last-move on the 3D board: its colour…
export const LAST_MOVE_OPACITY = 0.42 // …and its alpha as the material's opacity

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

/** A '#rrggbb' colour as three.js takes it. */
const hex = (css: string) => parseInt(css.slice(1), 16)

const PIECE_WHITE = 0xf3e8d2
const PIECE_BLACK = 0x2a2420
const SUN = 0xfff6e8
const EDGE = '#8a8174' // --edge (the same in both themes)
const LIGHT_ACCENT = '#1d4ed8' // --accent
const DARK_ACCENT = '#7aa2ff' // --accent (dark)

export const LIGHT_STAGE: StagePalette = {
  frame: 0x9a6c45, // the board frame (wood)
  pieceWhite: PIECE_WHITE,
  pieceBlack: PIECE_BLACK,
  hemiSky: 0xfffaf0,
  hemiGround: 0xcfc4b2,
  sun: SUN,
  shadowOpacity: 0.13,
  curve: hex(EDGE),
  curveHot: hex(LIGHT_ACCENT),
  card: {
    bg: '#ffffff', // --surface
    border: '#e5dfd5', // --border
    borderHot: LIGHT_ACCENT,
    text: '#1c1917', // --text
    muted: '#6b645b', // --muted
    track: '#f4f1ec', // --surface-2
    bar: EDGE,
    barHot: LIGHT_ACCENT,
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
  curve: hex(EDGE),
  curveHot: hex(DARK_ACCENT),
  card: {
    bg: '#1e1b18', // --surface
    border: '#36312b', // --border
    borderHot: DARK_ACCENT,
    text: '#ece7df', // --text
    muted: '#a39b8f', // --muted
    track: '#26221e', // --surface-2
    bar: EDGE,
    barHot: DARK_ACCENT,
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

/** A hex or rgb()/rgba() colour split into an opaque colour (a hex as it is) and its alpha; null for any other form. */
function splitAlpha(css: string): { color: string; opacity: number } | null {
  const c = parseColour(css)
  if (c === null) return null
  return { color: css.startsWith('#') ? css : `rgb(${c.r}, ${c.g}, ${c.b})`, opacity: c.alpha }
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
