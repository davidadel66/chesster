/**
 * The hint ladder (practice-fork spec §6): help with the move you are on, a rung at a time. With an idea cue
 * the rungs are idea, piece, move; without one, piece, move. Pure: the panel keeps only how many rungs were asked for.
 */
export type Rung = 'idea' | 'piece' | 'move'

/** The move you are on: whether it has an idea cue, whether it was New before this review, and whether a wrong attempt was made at it. */
export interface HintMove {
  cue: boolean
  isNew: boolean
  wrong?: boolean
}

export interface Ladder {
  /** The rungs showing, in order: the idea shown by itself (a New move, or after a wrong attempt), then the ones asked for. */
  shown: Rung[]
  /** What the next press gives (the Hint button's label); null after the last rung. */
  next: Rung | null
}

/**
 * The ladder on `move` when Hint presses have asked for its first `asked` rungs (0: no press yet). A cue that
 * shows by itself is not asked for: it costs nothing on a New move, and nothing more after a wrong attempt.
 */
export function ladder(move: HintMove, asked: number): Ladder {
  const rungs: Rung[] = move.cue ? ['idea', 'piece', 'move'] : ['piece', 'move']
  const free = move.cue && (move.isNew || move.wrong === true) ? 1 : 0
  const count = Math.min(Math.max(free, asked), rungs.length)
  return { shown: rungs.slice(0, count), next: rungs[count] ?? null }
}

/** One Hint press on a ladder: how many rungs are asked for after it (the next one, if there is one). */
export function press(at: Ladder): number {
  return at.shown.length + (at.next === null ? 0 : 1)
}

/** The clean rule: no wrong attempt and no Hint press (`asked` 0). The cue shown by itself costs nothing. */
export function cleanReview(wrongAttempt: boolean, asked: number): boolean {
  return !wrongAttempt && asked === 0
}
