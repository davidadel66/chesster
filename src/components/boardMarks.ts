import { Chess } from 'chess.js'
import type { Color, PieceSymbol, Square } from 'chess.js'
import type { CSSProperties } from 'react'
import { cssToken } from '../cssToken'

// What a board draws on its squares (tokens in App.css). The tints are colours: a later one covers an earlier one
// (the last move < the picked piece < a wrong try's flash). The marks are images over the colour: a dot where the
// picked piece can go, a ring where it can take, a glow under a king in check. A hint's ring is a shadow.
// `paintSquares` merges them, so no layer wipes another on one square.

/** The last move's two squares. */
export const LAST_MOVE: CSSProperties = { backgroundColor: 'var(--last-move)' }
/** The piece you picked. */
export const SELECTED: CSSProperties = { backgroundColor: 'var(--select)' }
/** A wrong try's target, for a moment. */
export const WRONG: CSSProperties = { backgroundColor: 'var(--wrong)' }
/** An empty square the picked piece can move to. */
export const DEST_DOT: CSSProperties = { backgroundImage: 'radial-gradient(circle closest-side, var(--dest-dot) 0 30%, transparent 33%)' }
/** A square where the picked piece can take (en passant too): a ring round the piece taken. */
export const DEST_CAPTURE: CSSProperties = {
  backgroundImage: 'radial-gradient(circle closest-side, transparent 0 77%, var(--dest-capture) 80% 95%, transparent 98%)',
}
/** The king in check. */
export const CHECK: CSSProperties = { backgroundImage: 'radial-gradient(circle, var(--check) 0 30%, transparent 80%)' }

/** A piece read straight from a FEN's placement field. */
export interface SquarePiece {
  color: Color
  type: PieceSymbol
}

const PIECE_TYPES = new Set<string>(['p', 'n', 'b', 'r', 'q', 'k'])

/**
 * The piece on `square` (e.g. `'e4'`) from `fen`'s board placement alone (no `new Chess(fen)`), or undefined when
 * the square is empty or invalid.
 */
export function pieceAt(fen: string, square: string): SquarePiece | undefined {
  if (square.length !== 2) return undefined
  const file = square.charCodeAt(0) - 97
  const rank = square.charCodeAt(1) - 48
  if (file < 0 || file > 7 || rank < 1 || rank > 8) return undefined
  const space = fen.indexOf(' ')
  const placement = space === -1 ? fen : fen.slice(0, space)
  const targetRow = 8 - rank
  let row = 0
  let col = 0
  for (let i = 0; i < placement.length; i++) {
    const ch = placement[i]
    if (ch === '/') {
      if (row === targetRow) return undefined
      row++
      col = 0
      continue
    }
    if (row !== targetRow) continue
    if (ch >= '1' && ch <= '8') {
      col += ch.charCodeAt(0) - 48
      if (col > file) return undefined
    } else {
      if (col === file) {
        const lower = ch.toLowerCase()
        return PIECE_TYPES.has(lower) ? { color: ch === lower ? 'b' : 'w', type: lower as PieceSymbol } : undefined
      }
      col++
    }
  }
  return undefined
}

/** A square the picked piece can move to; a capture (en passant too) is drawn as a ring, any other move as a dot. */
export interface Destination {
  square: Square
  capture: boolean
}

const DEST_CACHE_MAX = 128
const CHECK_CACHE_MAX = 64
const destCache = new Map<string, readonly Destination[]>()
const checkCache = new Map<string, Square | null>()

function remember<K, V>(cache: Map<K, V>, max: number, key: K, value: V): V {
  if (cache.size >= max) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) cache.delete(oldest)
  }
  cache.set(key, value)
  return value
}

/**
 * Where the piece on `from` can move: one entry per square (a promotion's four pieces are one square). None for an
 * empty square or a piece whose side isn't to move. Memoised per `(fen, from)` in a small bounded cache.
 */
export function destinations(fen: string, from: string): readonly Destination[] {
  const key = `${fen}|${from}`
  const hit = destCache.get(key)
  if (hit !== undefined) return hit
  const out = new Map<Square, Destination>()
  for (const m of new Chess(fen).moves({ square: from as Square, verbose: true })) {
    out.set(m.to, { square: m.to, capture: m.isCapture() || m.isEnPassant() })
  }
  return remember(destCache, DEST_CACHE_MAX, key, [...out.values()])
}

/** The square of the king in check (the side to move's), or null when no king is. Memoised per `fen`. */
export function checkedKing(fen: string): Square | null {
  if (checkCache.has(fen)) return checkCache.get(fen) ?? null
  const chess = new Chess(fen)
  const king = chess.inCheck() ? (chess.findPiece({ type: 'k', color: chess.turn() })[0] ?? null) : null
  return remember(checkCache, CHECK_CACHE_MAX, fen, king)
}

/** One layer on one square. */
export type SquareLayer = readonly [square: string, style: CSSProperties]

/** The last move's two squares (standard UCI); none with no move. */
export function lastMoveLayers(uci: string | null | undefined): SquareLayer[] {
  return uci ? [[uci.slice(0, 2), LAST_MOVE], [uci.slice(2, 4), LAST_MOVE]] : []
}

/**
 * The squares' styles from their layers, in order: a later layer's colour or shadow replaces an earlier one's, its
 * image goes over the earlier ones (CSS lists the top image first). Longhands only, so React never mixes them.
 */
export function paintSquares(layers: readonly SquareLayer[]): Record<string, CSSProperties> {
  const out: Record<string, CSSProperties> = {}
  for (const [square, style] of layers) {
    const under = out[square] ?? {}
    const images = [style.backgroundImage, under.backgroundImage].filter((i) => i !== undefined).join(', ')
    out[square] = { ...under, ...style, ...(images === '' ? {} : { backgroundImage: images }) }
  }
  return out
}

/** A dot on each square the piece on `from` can move to, a ring on each it can take; none with nothing picked. */
export function destinationLayers(fen: string, from: string | null): SquareLayer[] {
  return from === null ? [] : destinations(fen, from).map((d) => [d.square, d.capture ? DEST_CAPTURE : DEST_DOT])
}

/** The glow under the king in check, if one is. */
export function checkLayers(fen: string): SquareLayer[] {
  const king = checkedKing(fen)
  return king === null ? [] : [[king, CHECK]]
}

// Your own marks (ui-ux 8.7): a right-click rings a square, a right-drag draws an arrow (react-chessboard's own), in
// Lichess's colours by the key held. Both go with the position: a move clears them, and so does a left click.

/** A mark's colour. */
export type MarkColour = 'green' | 'red' | 'blue'

/** The keys held as a mark is made (a mouse event has them). */
export interface MarkKeys {
  shiftKey: boolean
  ctrlKey: boolean
  altKey: boolean
  metaKey: boolean
}

/**
 * The colour the keys held give: none green, Shift or Ctrl red, Alt or Meta blue. Alt wins over Shift and Shift
 * over Meta, the order react-chessboard reads them in for an arrow, so a ring and an arrow drawn alike match.
 */
export function markColour(keys: MarkKeys): MarkColour {
  if (keys.altKey) return 'blue'
  if (keys.shiftKey || keys.ctrlKey) return 'red'
  return keys.metaKey ? 'blue' : 'green'
}

/** The squares you have ringed, each with its colour. */
export type Rings = Readonly<Record<string, MarkColour>>

/** A right-click on `square`: rings it, takes its ring off when it has one of this colour, else recolours it. */
export function toggleRing(rings: Rings, square: string, colour: MarkColour): Rings {
  if (rings[square] !== colour) return { ...rings, [square]: colour }
  const { [square]: _off, ...rest } = rings
  return rest
}

/**
 * A ring near the square's edge, as an image: it sits over the tints and the dots, and beside a hint's ring (a
 * shadow), which it never wipes. Wider out than a capture's ring, so both show on one square.
 */
const ring = (colour: MarkColour): CSSProperties => ({
  backgroundImage: `radial-gradient(circle closest-side, transparent 0 84%, var(--mark-${colour}) 86% 97%, transparent 99%)`,
})

/** Your rings as layers (paintSquares), each over whatever the board already draws on its square. */
export function ringLayers(rings: Rings): SquareLayer[] {
  return Object.entries(rings).map(([square, colour]) => [square, ring(colour)])
}

/** The marks' colours as the light theme sets them (App.css), for a page that has none. */
const MARK_FALLBACK: Record<MarkColour, string> = {
  green: 'rgba(21, 120, 27, 0.75)',
  red: 'rgba(136, 32, 32, 0.75)',
  blue: 'rgba(0, 48, 136, 0.75)',
}

/**
 * The arrows' colours by the key held, for react-chessboard's `arrowOptions.colors` (it reads Alt, then Shift, Ctrl,
 * Meta): the `--mark-*` tokens' values, read from the page when the board's options are built, since an arrow is
 * drawn with SVG attributes, which can't read a token. `read`: getComputedStyle on <html>.
 */
export function markArrowColours(read: (token: string) => string = cssToken) {
  const colour = (c: MarkColour) => read(`--mark-${c}`).trim() || MARK_FALLBACK[c]
  const [green, red, blue] = [colour('green'), colour('red'), colour('blue')]
  return { default: green, shift: red, ctrl: red, alt: blue, meta: blue }
}
