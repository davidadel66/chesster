/**
 * The 3D stage's schedule (design-v2 §4.4, inventory §4.7; quickened by ui-ux 07: about 250ms a ply, the cards
 * in within about 1s of the last ply), in ms from the start of `play`. Pure: the WebGL tweens and the wrapper's
 * `data-phase` timers are both derived from it.
 */
export interface StageTimeline {
  dropEnd: number // the last of the 32 pieces has dropped in
  moveStarts: number[] // one per band-line ply (the trunk, plus your first move as Black)
  branchesAt: number // the first ring pops
  branchStarts: number[] // one per branch
  doneAt: number // the last card has landed
}

export type StagePhase = 'drop' | 'trunk' | 'branches' | 'done'

export const PIECE_COUNT = 32
export const DROP_STAGGER_MS = 8
export const DROP_MS = 320
export const FIRST_MOVE_MS = 500 // the second rank has landed (h2, the 24th piece, by 504)
export const MOVE_MS = 200
export const MOVE_GAP_MS = 50
export const BRANCH_GAP_MS = 80
export const BRANCH_STAGGER_MS = 70
export const RING_MS = 200
export const TUBE_DELAY_MS = 60
export const TUBE_MS = 320
export const CARD_DELAY_MS = 280
export const CARD_MS = 300

export function stageTimeline(trunkLength: number, nBranches: number): StageTimeline {
  const ply = MOVE_MS + MOVE_GAP_MS
  const moveStarts = Array.from({ length: trunkLength }, (_, i) => FIRST_MOVE_MS + i * ply)
  const branchesAt = FIRST_MOVE_MS + trunkLength * ply + BRANCH_GAP_MS
  const branchStarts = Array.from({ length: nBranches }, (_, i) => branchesAt + i * BRANCH_STAGGER_MS)
  const doneAt = nBranches === 0 ? branchesAt : branchStarts[nBranches - 1] + CARD_DELAY_MS + CARD_MS
  return { dropEnd: (PIECE_COUNT - 1) * DROP_STAGGER_MS + DROP_MS, moveStarts, branchesAt, branchStarts, doneAt }
}

/** The phase at `t` ms; a boundary belongs to the later phase. 'drop' lasts until the first move (or the branches). */
export function phaseAt(t: number, tl: StageTimeline): StagePhase {
  if (t >= tl.doneAt) return 'done'
  if (t >= tl.branchesAt) return 'branches'
  if (tl.moveStarts.length > 0 && t >= tl.moveStarts[0]) return 'trunk'
  return 'drop'
}
