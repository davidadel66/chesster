import type { Side } from '../openings'
import { povScore } from '../tree/annotations'
import type { Evaluation } from '../tree/types'

/**
 * What a wrong attempt in Practice costs, from the evals (gamification spec "Slips teach"): one line in
 * your view, comparing the position after the taught move with the position after the move you tried.
 * Null when either eval is missing (evals cover tree positions only, so most wrong moves have none).
 */
export type ConsequenceKind = 'pawns' | 'edge' | 'playable' | 'allows-mate' | 'misses-mate'
export interface Consequence {
  kind: ConsequenceKind
  text: string
}

/** Pawn thresholds in centipawns: at least a pawn worse; some of your edge; otherwise also playable. */
const PAWN_CP = 100
const EDGE_CP = 30

/** A mate (or a decided game) for `side` in `ev`, judged on the sign of its sortable score. */
const matesFor = (ev: Evaluation, side: Side): boolean => !('cp' in ev) && povScore(ev, side) > 0
const matedFor = (ev: Evaluation, side: Side): boolean => !('cp' in ev) && povScore(ev, side) < 0

export function consequence(
  taught: Evaluation | undefined,
  tried: Evaluation | undefined,
  side: Side,
  taughtSan: string,
  triedSan: string,
): Consequence | null {
  if (taught === undefined || tried === undefined) return null
  if (matedFor(tried, side) && !matedFor(taught, side)) {
    return { kind: 'allows-mate', text: `${triedSan} allows a forced mate.` }
  }
  if (matesFor(taught, side) && !matesFor(tried, side)) {
    return { kind: 'misses-mate', text: `${triedSan} misses a forced mate.` }
  }
  // Both are plain evals from here (a mate on both sides of the comparison compares like a huge cp).
  const loss = povScore(taught, side) - povScore(tried, side)
  if (loss >= PAWN_CP) {
    const pawns = Math.floor(loss / PAWN_CP)
    const text = pawns <= 1 ? `${triedSan} costs about a pawn.` : `${triedSan} costs about ${Math.min(pawns, 9)} pawns.`
    return { kind: 'pawns', text }
  }
  if (loss >= EDGE_CP) return { kind: 'edge', text: `${triedSan} gives up some of your edge.` }
  return {
    kind: 'playable',
    text: `${triedSan} is also playable, but the tree teaches ${taughtSan} because it’s what works at your level.`,
  }
}
