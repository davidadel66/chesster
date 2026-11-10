import { Chess } from 'chess.js'
import type { Evaluation } from '../tree/types'

/**
 * A finished position's eval, by chess.js (the engine answers `bestmove (none)` there): a checkmate is the
 * winner's result, a stalemate or a dead position (insufficient material) a draw, never `{ mate: 0 }`; null while
 * there are moves to play. The fifty-move clock and repetitions are claims, not the end, so the engine scores them.
 */
export function finishedEval(fen: string): Evaluation | null {
  const chess = new Chess(fen)
  if (chess.isCheckmate()) return { result: chess.turn() === 'b' ? '1-0' : '0-1' }
  if (chess.isStalemate() || chess.isInsufficientMaterial()) return { result: '1/2-1/2' }
  return null
}
