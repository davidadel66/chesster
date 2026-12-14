import { Chess } from 'chess.js'
import { TREE_PARAMS } from '../openings'
import type { Side } from '../openings'
import { positionKey, povScore } from '../tree/annotations'
import { fenAfter, playUci } from '../tree/format'
import type { CostTable, EvalTable, Evaluation, MoveCost } from '../tree/types'

/**
 * What a wrong attempt in Practice costs (gamification spec "Slips teach", as amended by practice-fork and
 * easier-learning 05): one line in your view, comparing the position after the taught move with the position after
 * the move you tried. Read from the evals when both positions have one, else from the opening's cost table, which
 * has every move tried where Practice asks for yours; null when neither has it. A move within 20 cp is also good.
 */
export type ConsequenceKind = 'equal' | 'pawns' | 'edge' | 'playable' | 'allows-mate' | 'misses-mate'
export interface Consequence {
  kind: ConsequenceKind
  text: string
}

/** Pawn thresholds in centipawns: at least a pawn worse; some of your edge; otherwise a little worse (still a slip, ADR 0014). */
const PAWN_CP = 100
const EDGE_CP = 30
/** Within this of the taught move (inclusive) a move is as good: the margin `build-tree` picks your move by (ADR 0009). */
const EQUAL_CP = TREE_PARAMS.pickMargin
/** A cost's loss is capped here: "about 9 pawns" is the most a wrong attempt says. */
const MAX_LOSS_CP = 1000

/** A mate (or a decided game) for `side` in `ev`, judged on the sign of its sortable score. */
const matesFor = (ev: Evaluation, side: Side): boolean => !('cp' in ev) && povScore(ev, side) > 0
const matedFor = (ev: Evaluation, side: Side): boolean => !('cp' in ev) && povScore(ev, side) < 0
/** `evalScore`'s score of a mate in 0: a mate in n scores this less n. */
const MATE_SCORE = 100000
/** `povScore`, with a checkmate on the board scored as a mate in 0, so a mate now and a mate later compare by speed. */
function lossScore(ev: Evaluation, side: Side): number {
  if (!('result' in ev) || ev.result === '1/2-1/2') return povScore(ev, side)
  return matesFor(ev, side) ? MATE_SCORE : -MATE_SCORE
}

/**
 * What trying `triedUci` instead of the taught move at `fenBefore` costs, from `table`: its evals when both positions
 * after have one, else its cost table; null when neither has it. Both moves must be legal (chess.js throws).
 */
export function judgeTry(table: EvalTable, fenBefore: string, taughtUci: string, triedUci: string, side: Side): Consequence | null {
  const chess = new Chess(fenBefore)
  const { san } = playUci(chess, triedUci)
  const evalAt = (fen: string): Evaluation | undefined => {
    const key = positionKey(fen)
    return Object.hasOwn(table.evals, key) ? table.evals[key] : undefined
  }
  const fromEvals = consequence(evalAt(fenAfter(fenBefore, taughtUci)), evalAt(chess.fen()), side, san)
  if (fromEvals !== null) return fromEvals
  const fromTable = readCost(table.costs, fenBefore, triedUci)
  return fromTable === null ? null : said(fromTable, san)
}

/** The evals path alone: what the tried move costs given the evals after the taught move and after it; null when either is missing. */
export function consequence(taught: Evaluation | undefined, tried: Evaluation | undefined, side: Side, triedSan: string): Consequence | null {
  if (taught === undefined || tried === undefined) return null
  return said(costVerdict(costOf(taught, tried, side)), triedSan)
}

/** A verdict as the line a wrong attempt shows. Never names the taught move (practice-fork). */
function said({ kind, loss }: CostVerdict, triedSan: string): Consequence {
  if (kind === 'equal') return { kind, text: `${triedSan} is also good · this line plays another` }
  if (kind === 'allows-mate') return { kind, text: `${triedSan} allows a forced mate.` }
  if (kind === 'misses-mate') return { kind, text: `${triedSan} misses a forced mate.` }
  if (kind === 'pawns') {
    const pawns = Math.floor((loss ?? PAWN_CP) / PAWN_CP)
    const text = pawns <= 1 ? `${triedSan} costs about a pawn.` : `${triedSan} costs about ${Math.min(pawns, 9)} pawns.`
    return { kind, text }
  }
  if (kind === 'edge') return { kind, text: `${triedSan} gives up some of your edge.` }
  return { kind, text: `${triedSan} is a little worse.` }
}

/**
 * What the tried move loses against the taught move, from `side`'s view, given the evals after each (White's view):
 * a forced mate the tried move allows (and the taught one doesn't), a forced mate the taught move has and the
 * tried one misses, else the centipawns lost, capped at ±1000 (a decided game scores like a mate, a checkmate as
 * a mate in 0; two mates on the same side compare by speed). The value of the cost table (`build-costs`), and of
 * `consequence`.
 */
export function costOf(taught: Evaluation, tried: Evaluation, side: Side): MoveCost {
  if (matedFor(tried, side) && !matedFor(taught, side)) return 'allows-mate'
  if (matesFor(taught, side) && !matesFor(tried, side)) return 'misses-mate'
  const loss = lossScore(taught, side) - lossScore(tried, side)
  return Math.max(-MAX_LOSS_CP, Math.min(MAX_LOSS_CP, loss))
}

/** How a tried move reads: as good as the taught move (`equal`), or what it gives up. */
export interface CostVerdict {
  kind: ConsequenceKind
  loss: number | null // centipawns from your side; null for a mate
}

/** A cost as its verdict: equal up to 20 cp, playable under 30, some of your edge under 100, then pawns; or a mate. */
export function costVerdict(cost: MoveCost): CostVerdict {
  if (typeof cost !== 'number') return { kind: cost, loss: null }
  const kind = cost <= EQUAL_CP ? 'equal' : cost < EDGE_CP ? 'playable' : cost < PAWN_CP ? 'edge' : 'pawns'
  return { kind, loss: cost }
}

/** The verdict of trying `uci` at `fenBefore`, from an opening's cost table; null when the table has no entry (the taught move has none). */
export function readCost(costs: CostTable | undefined, fenBefore: string, uci: string): CostVerdict | null {
  const moves = costs?.positions[positionKey(fenBefore)]
  if (moves === undefined || !Object.hasOwn(moves, uci)) return null
  return costVerdict(moves[uci])
}
