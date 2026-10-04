/**
 * Every colour the 3D stage draws (design-v2 §4.1: the one documented exception to "no colour literals
 * outside App.css :root"). WebGL materials and canvas textures can't read CSS variables, so the values
 * mirror the App.css tokens named beside them (inventory §1.1, §4.2–§4.6).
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
