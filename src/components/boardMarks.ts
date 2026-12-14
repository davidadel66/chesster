import { Chess } from 'chess.js'
import type { Square } from 'chess.js'
import type { CSSProperties } from 'react'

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
export const CHECK: CSSProperties = { backgroundImage: 'radial-gradient(circle, var(--check) 0 22%, transparent 72%)' }

/** A square the picked piece can move to; a capture (en passant too) is drawn as a ring, any other move as a dot. */
export interface Destination {
  square: Square
  capture: boolean
}

/**
 * Where the piece on `from` can move: one entry per square (a promotion's four pieces are one square). None for an
 * empty square or a piece whose side isn't to move.
 */
export function destinations(fen: string, from: string): Destination[] {
  const out = new Map<Square, Destination>()
  for (const m of new Chess(fen).moves({ square: from as Square, verbose: true })) {
    out.set(m.to, { square: m.to, capture: m.isCapture() || m.isEnPassant() })
  }
  return [...out.values()]
}

/** The square of the king in check (the side to move's), or null when no king is. */
export function checkedKing(fen: string): Square | null {
  const chess = new Chess(fen)
  if (!chess.inCheck()) return null
  return chess.findPiece({ type: 'k', color: chess.turn() })[0] ?? null
}

/** One layer on one square. */
export type SquareLayer = readonly [square: string, style: CSSProperties]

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
