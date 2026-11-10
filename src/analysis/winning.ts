import type { Side } from '../openings'
import type { Evaluation } from '../tree/types'

/**
 * Winning chances, Win% and move accuracy, ported from Lichess (game-analysis spec, "Analysis core"):
 * - scalachess `core/src/main/scala/eval.scala` (`WinPercent`, `Eval.Cp.CEILING`)
 *   https://github.com/lichess-org/scalachess/blob/master/core/src/main/scala/eval.scala
 * - lila `modules/analyse/src/main/AccuracyPercent.scala` (`fromWinPercents`)
 *   https://github.com/lichess-org/lila/blob/master/modules/analyse/src/main/AccuracyPercent.scala
 * Evals come in White's view (the app's `Evaluation`); every function here takes the side to look from.
 */

/** `Eval.Cp.CEILING`: Win% clamps centipawns here, and a mate counts as this many. */
export const CP_CEILING = 1000
/** `WinPercent.winningChances`'s multiplier (lila PR 11148). */
const MULTIPLIER = -0.00368208

/** A position's score from one side: centipawns, or a forced mate (`mate` > 0: that side mates; < 0: it is mated). */
export type PovScore = { cp: number } | { mate: number }

/**
 * The score from `side`'s view. A finished game counts as a mate for the winner (Lichess's `MateGiven` /
 * `Score.mated`, which its Win% and mate rules treat as a positive / negative mate) and a draw as 0 cp.
 */
export function povScore(ev: Evaluation, side: Side): PovScore {
  const sign = side === 'white' ? 1 : -1
  if ('cp' in ev) return { cp: sign * ev.cp }
  if ('mate' in ev) return { mate: sign * ev.mate }
  if (ev.result === '1/2-1/2') return { cp: 0 }
  return { mate: sign * (ev.result === '1-0' ? 1 : -1) }
}

/** `WinPercent.winningChances`: −1..1 from centipawns, not clamped (Lichess's grades use it on the raw cp). */
export function winningChances(cp: number): number {
  return Math.min(1, Math.max(-1, 2 / (1 + Math.exp(MULTIPLIER * cp)) - 1))
}

/** The score as centipawns clamped to ±1000, a mate as ±1000 (`WinPercent.fromScore`'s input). */
function ceiledCp(score: PovScore): number {
  if ('mate' in score) return score.mate > 0 ? CP_CEILING : -CP_CEILING
  return Math.min(CP_CEILING, Math.max(-CP_CEILING, score.cp))
}

/** Win% (0–100) of `side`: `WinPercent.fromScore`, `50 + 50 · winningChances(ceiled cp)`. */
export function winPercent(ev: Evaluation, side: Side): number {
  return 50 + 50 * winningChances(ceiledCp(povScore(ev, side)))
}

/**
 * `AccuracyPercent.fromWinPercents`: the mover's Win% before and after the move → 0–100. A move that doesn't
 * lower Win% is 100; otherwise the fitted curve, +1 (the uncertainty bonus), clamped.
 */
export function moveAccuracy(before: number, after: number): number {
  if (after >= before) return 100
  const raw = 103.1668100711649 * Math.exp(-0.04354415386753951 * (before - after)) + -3.166924740191411
  return Math.min(100, Math.max(0, raw + 1))
}

/** Eval changes and move costs are clamped here, in pawns (spec "Eval change"). */
export const PAWN_CLAMP = 6

/** `side`'s eval in pawns, clamped to ±6, a mate (or a finished game won or lost) as ±6. */
export function evalPawns(ev: Evaluation, side: Side): number {
  const score = povScore(ev, side)
  if ('mate' in score) return score.mate > 0 ? PAWN_CLAMP : -PAWN_CLAMP
  return Math.min(PAWN_CLAMP, Math.max(-PAWN_CLAMP, score.cp / 100)) + 0 // + 0: never −0
}
