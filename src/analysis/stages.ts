import type { Side } from '../openings'
import type { Division } from './divider'

/** The four consecutive parts of a game (CONTEXT.md "Stage"). */
export type StageName = 'book' | 'afterBook' | 'middlegame' | 'endgame'
export const STAGES: readonly StageName[] = ['book', 'afterBook', 'middlegame', 'endgame']

/**
 * Where each stage starts, in plies (stored as the analysis row's `stages`): Book is `[0, book)`, After book
 * `[book, middlegame)`, Middlegame `[middlegame, endgame)`, Endgame `[endgame, plies)`.
 */
export interface StageBounds {
  book: number
  middlegame: number
  endgame: number
  plies: number
}

/**
 * The stage split (game-analysis spec): `M = max(b, divider middlegame)`, `E = max(b, divider endgame)`;
 * with no middlegame `M = E`, with no endgame `E = n`. The book plies never run past the game.
 */
export function stageBounds(plies: number, bookPlies: number, division: Division): StageBounds {
  const book = Math.min(bookPlies, plies)
  const endgame = division.end === null ? plies : Math.min(plies, Math.max(book, division.end))
  const middlegame = division.middle === null ? endgame : Math.min(endgame, Math.max(book, division.middle))
  return { book, middlegame, endgame, plies }
}

/** The stage's half-open ply range `[start, end)`; its first and last positions are `start` and `end`. */
export function stageRange(bounds: StageBounds, stage: StageName): [number, number] {
  switch (stage) {
    case 'book':
      return [0, bounds.book]
    case 'afterBook':
      return [bounds.book, bounds.middlegame]
    case 'middlegame':
      return [bounds.middlegame, bounds.endgame]
    case 'endgame':
      return [bounds.endgame, bounds.plies]
  }
}

/** The stage of the move played at `ply`. */
export function stageOf(bounds: StageBounds, ply: number): StageName {
  if (ply < bounds.book) return 'book'
  if (ply < bounds.middlegame) return 'afterBook'
  if (ply < bounds.endgame) return 'middlegame'
  return 'endgame'
}

/** Book and After book always exist; the Middlegame and Endgame only when the game has a move in them. */
export function reached(bounds: StageBounds, stage: StageName): boolean {
  if (stage === 'book' || stage === 'afterBook') return true
  const [start, end] = stageRange(bounds, stage)
  return end > start
}

/** The side that plays the move at `ply` (games from the initial position). */
export function moverAt(ply: number): Side {
  return ply % 2 === 0 ? 'white' : 'black'
}
