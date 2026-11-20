/**
 * The hint ladder (practice-fork spec §6): help with the move you are on, a rung at a time. With an idea cue
 * the rungs are idea, piece, move; without one, piece, move. Pure: the panel keeps only the press count.
 */
export type Rung = 'idea' | 'piece' | 'move'

/** The move you are on: whether it has an idea cue, and whether it was New before this review. */
export interface HintMove {
  cue: boolean
  isNew: boolean
}

export interface Ladder {
  /** The rungs showing, in order: the idea shown by itself on a New move, then one per press. */
  shown: Rung[]
  /** What the next press gives (the Hint button's label); null after the last rung. */
  next: Rung | null
}

/** The ladder after `presses` Hint presses on `move`. */
export function ladder(move: HintMove, presses: number): Ladder {
  const rungs: Rung[] = move.cue ? ['idea', 'piece', 'move'] : ['piece', 'move']
  const free = move.cue && move.isNew ? 1 : 0 // the cue shown by itself is not a press
  const count = Math.min(free + presses, rungs.length)
  return { shown: rungs.slice(0, count), next: rungs[count] ?? null }
}

/** The clean rule: no wrong attempt and no Hint press. The cue shown by itself costs nothing. */
export function cleanReview(wrongAttempt: boolean, presses: number): boolean {
  return !wrongAttempt && presses === 0
}
