import type { Side } from '../openings'
import type { Evaluation } from '../tree/types'
import { moverAt } from './stages'
import { moveAccuracy, winPercent } from './winning'

/** Each side's accuracy (0–100); null for a side with no move counted. */
export interface SideAccuracy {
  white: number | null
  black: number | null
}

/** One move's accuracy and its weight (its window's volatility). */
interface WeightedMove {
  accuracy: number
  weight: number
}

/**
 * Game accuracy, a port of lila's `AccuracyPercent.gameAccuracy`
 * (https://github.com/lichess-org/lila/blob/master/modules/analyse/src/main/AccuracyPercent.scala), for a
 * game from the initial position (White moves at even plies). From the Win% series of the `n + 1` positions
 * (White's view): windows of `n / 10` positions, clamped to 2–8, the first `size − 2` moves padded with the
 * first window; each move weighs its window's standard deviation (population, scalalib `Maths`), clamped
 * 0.5–12; a side's accuracy is the mean of its moves' weighted mean and their harmonic mean (each accuracy
 * at least 1 there, as `Maths.harmonicMean` does).
 *
 * `counts` restricts which moves (by ply) count, keeping the whole game's windows: a stage's accuracy
 * (game-analysis spec "Stage accuracy"), not lila's `phaseAccuracies`, which recomputes windows per phase.
 */
export function gameAccuracy(evals: Evaluation[], counts: (ply: number) => boolean = () => true): SideAccuracy {
  const wins = evals.map((ev) => winPercent(ev, 'white'))
  const size = Math.min(8, Math.max(2, Math.floor((evals.length - 1) / 10)))
  const window = Math.min(size, wins.length)
  const moves: Record<Side, WeightedMove[]> = { white: [], black: [] }
  for (let ply = 0; ply + 1 < wins.length; ply++) {
    if (!counts(ply)) continue
    const start = Math.max(0, ply - (window - 2))
    const weight = Math.min(12, Math.max(0.5, standardDeviation(wins.slice(start, start + window))))
    const side = moverAt(ply)
    // lila's `color.fold(p, n), color.fold(n, p)`: Black's drop is White's rise
    const [prev, next] = [wins[ply], wins[ply + 1]]
    const accuracy = side === 'white' ? moveAccuracy(prev, next) : moveAccuracy(next, prev)
    moves[side].push({ accuracy, weight })
  }
  return { white: sideAccuracy(moves.white), black: sideAccuracy(moves.black) }
}

function sideAccuracy(moves: WeightedMove[]): number | null {
  if (moves.length === 0) return null
  const totalWeight = moves.reduce((sum, m) => sum + m.weight, 0)
  const weighted = moves.reduce((sum, m) => sum + m.accuracy * m.weight, 0) / totalWeight
  const harmonic = moves.length / moves.reduce((sum, m) => sum + 1 / Math.max(1, m.accuracy), 0)
  return (weighted + harmonic) / 2
}

function standardDeviation(values: number[]): number {
  const mean = values.reduce((a, b) => a + b, 0) / values.length
  return Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length)
}
