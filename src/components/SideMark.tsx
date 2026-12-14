import { defaultPieces } from 'react-chessboard'
import { SIDE_LABEL } from '../openings'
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

/** "as White" / "as Black" with your side's king: the study header's chip (and its loading shell's). */
export function SideChip({ side, testId }: { side: Side; testId?: string }) {
  return (
    <span className="side-chip" data-testid={testId}>
      <SideMark side={side} />
      as {SIDE_LABEL[side]}
    </span>
  )
}
