import { defaultPieces } from 'react-chessboard'
import type { Side } from '../openings'

/**
 * Your side at a glance: a small king of your colour (ui-ux 01, chrome-walk R3), in place of a bordered square
 * that read as an unchecked checkbox. Decorative: the text beside it names the side.
 */
export function SideMark({ side }: { side: Side }) {
  return (
    <span className="side-mark" data-side={side} aria-hidden="true">
      {side === 'white' ? defaultPieces.wK() : defaultPieces.bK()}
    </span>
  )
}
