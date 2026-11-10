import { Chess } from 'chess.js'
import type { Evaluation } from '../tree/types'

/**
 * A finished position's eval, by chess.js as `build-evals` scores it: a checkmate is the winner's result, a
 * stalemate or a dead position a draw (never `{ mate: 0 }`); null while there are moves to play.
 */
export function finishedEval(fen: string): Evaluation | null {
  const chess = new Chess(fen)
  if (!chess.isGameOver()) return null
  if (chess.isCheckmate()) return { result: chess.turn() === 'b' ? '1-0' : '0-1' }
  return { result: '1/2-1/2' }
}
