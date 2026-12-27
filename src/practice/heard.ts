import { moverAt } from '../analysis/stages'
import { SIDE_LABEL } from '../openings'
import type { Side } from '../openings'
import { moveLabel } from '../tree/format'

/**
 * What a screen reader hears of the opponent's last move once it is your move (ui-ux 3.6): "Black played 2…Nc6.".
 * Empty before any move and when the last move was yours. `sans` are the moves from the initial position.
 */
export function heardMove(sans: string[], you: Side): string {
  const ply = sans.length - 1
  if (ply < 0) return ''
  const mover = moverAt(ply)
  if (mover === you) return ''
  return `${SIDE_LABEL[mover]} played ${moveLabel(ply, sans[ply])}.`
}
