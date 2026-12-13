/**
 * The hint ladder (practice-fork spec §6, amended by easier-learning 02 and ADR 0013): help with the move you are
 * on, a rung at a time. A New move's rungs are the idea (when it has a cue) and the move: the first wrong attempt
 * or the first press shows the move. A Learning or Known move's are idea, piece, move (piece, move without a cue),
 * and each wrong attempt at it climbs one more by itself. Pure: the panel keeps only how many rungs were asked for.
 */
export type Rung = 'idea' | 'piece' | 'move'

/** The move you are on: whether it has an idea cue, whether it was New before this review, and how many wrong attempts at it so far (also-good ones too). */
export interface HintMove {
  cue: boolean
  isNew: boolean
  wrongAttempts?: number
}

export interface Ladder {
  /** The rungs showing, in order: those shown by themselves (the idea on a New move, those wrong attempts reached), then the ones asked for. */
  shown: Rung[]
  /** What the next press gives (the Hint button's label); null after the last rung. */
  next: Rung | null
}

/**
 * The ladder on `move` when Hint presses have asked for its first `asked` rungs (0: no press yet). What shows by
 * itself is not asked for: the cue costs nothing on a New move, and the rungs a wrong attempt reaches nothing more.
 * On a Learning or Known move the k-th wrong attempt reaches the k-th of idea, piece, move (the whole ladder of a
 * move with a cue), so without a cue the first shows nothing new; presses and wrong attempts combine by the max.
 */
export function ladder(move: HintMove, asked: number): Ladder {
  const steps: Rung[] = move.isNew ? ['move'] : ['piece', 'move']
  const rungs: Rung[] = move.cue ? ['idea', ...steps] : steps
  const wrongAttempts = move.wrongAttempts ?? 0
  const free = move.cue && move.isNew ? 1 : 0
  const reached = wrongAttempts === 0 ? 0 : move.isNew ? rungs.length : wrongAttempts - (3 - rungs.length)
  const count = Math.min(Math.max(free, asked, reached), rungs.length)
  return { shown: rungs.slice(0, count), next: rungs[count] ?? null }
}

/** One Hint press on a ladder: how many rungs are asked for after it (the next one, if there is one). */
export function press(at: Ladder): number {
  return at.shown.length + (at.next === null ? 0 : 1)
}

/**
 * The wrong attempts at the move so far, by kind: one not also good (an illegal move, or a legal one more than
 * 20 cp worse than the taught move), and one also good (within 20 cp, `consequence`'s `equal`).
 */
export interface WrongAttempts {
  notAlsoGood: boolean
  alsoGood: boolean
}

/**
 * The clean rule: no wrong attempt that wasn't also good, and no Hint press (`asked` 0). The cue shown by itself
 * costs nothing. An also-good attempt (easier-learning 05, ADR 0014) is no slip on a New move, a guess from the
 * cue, and a slip on a Learning or Known move, whose repertoire move wasn't recalled.
 */
export function cleanReview(move: Pick<HintMove, 'isNew'>, attempts: WrongAttempts, asked: number): boolean {
  return !attempts.notAlsoGood && asked === 0 && (move.isNew || !attempts.alsoGood)
}
