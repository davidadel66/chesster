import { expectedMove, playOpponentMove, submitMove } from '../drill'
import type { DrillState, Rng } from '../drill'
import { moveKey } from '../tree/annotations'

/**
 * Who plays a ply (practice-fork spec "2. Settled moves and who plays a ply"; ADR 0011). `settled` is the
 * session's: the keys of your moves whose latest review this session was clean. Every function is pure.
 */
export type Player = 'self' | 'you'

/**
 * The ply about to be played: the opponent's plays itself; yours plays itself when its key is settled, else it
 * waits for you. Null once the line is complete.
 */
export function whoPlays(drill: DrillState, settled: string[]): Player | null {
  if (drill.status === 'complete') return null
  if (drill.status === 'opponent-to-move') return 'self'
  const expected = expectedMove(drill)
  return expected !== null && settled.includes(moveKey(drill.fen, expected)) ? 'self' : 'you'
}

/** The drill after a ply that plays itself: the opponent's reply, or your settled move. It is no review. */
export function playItself(drill: DrillState, rng: Rng): DrillState {
  if (drill.status === 'opponent-to-move') return playOpponentMove(drill, rng)
  const expected = expectedMove(drill)
  return expected === null ? drill : submitMove(drill, expected)
}

/** The drill at the first ply that waits for you, or at the end of the line: every ply before it plays itself. */
export function takeOver(drill: DrillState, settled: string[], rng: Rng): DrillState {
  let d = drill
  while (whoPlays(d, settled) === 'self') d = playItself(d, rng)
  return d
}

/**
 * Where the replay (CONTEXT.md) ends: the ply count after the last of your settled moves among the plies that
 * play themselves from `drill` on. The drill's own ply count when none does: nothing is replayed.
 */
export function replayEnd(drill: DrillState, settled: string[]): number {
  let end = drill.moves.length
  for (let d = drill; whoPlays(d, settled) === 'self'; ) {
    const yours = d.status === 'your-move'
    d = playItself(d, () => 0)
    if (yours) end = d.moves.length
  }
  return end
}
