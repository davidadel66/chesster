import { createContext, useContext } from 'react'
import { defaultPieces } from 'react-chessboard'
import type { PieceRenderObject } from 'react-chessboard'

/**
 * The piece sets (ui-ux 26): react-chessboard's cburnett, the default, and two permissively licensed sets from
 * lila (lichess-org/lila, `public/piece/<set>`), chosen in the settings gear and kept in `chess-tree:prefs`.
 */

/** The sets, in the order the settings show them; cburnett is the default. */
export const PIECE_SETS = ['cburnett', 'chessnut', 'celtic'] as const
export type PieceSetName = (typeof PIECE_SETS)[number]

/** The downloaded sets' own chunks: a set's files are fetched only when it is chosen. */
const IMPORTS: Record<Exclude<PieceSetName, 'cburnett'>, () => Promise<{ default: PieceRenderObject }>> = {
  chessnut: () => import('./sets/chessnut'),
  celtic: () => import('./sets/celtic'),
}

const loaded = new Map<PieceSetName, Promise<PieceRenderObject>>()

/**
 * A set's pieces in react-chessboard's shape (`pieces`: a render per piece code). cburnett is `defaultPieces` at
 * once, with no download; another set is fetched once and shared, and a fetch that failed is forgotten, so the
 * next call tries again.
 */
export function loadPieceSet(name: PieceSetName): Promise<PieceRenderObject> {
  if (name === 'cburnett') return Promise.resolve(defaultPieces)
  let pieces = loaded.get(name)
  if (pieces === undefined) {
    pieces = IMPORTS[name]().then((m) => m.default)
    pieces.catch(() => loaded.delete(name))
    loaded.set(name, pieces)
  }
  return pieces
}

/** The pieces every board draws (Root provides the chosen set's once it is in); cburnett outside a provider. */
export const PieceSetContext = createContext<PieceRenderObject>(defaultPieces)

/** The pieces to draw: every board, mini board, material row and the gallery's cards read them here. */
export const usePieces = (): PieceRenderObject => useContext(PieceSetContext)
