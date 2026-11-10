import type { Side } from '../openings'
import type { Evaluation } from '../tree/types'
import { scoreFor, cpWinningChances } from './winning'
import type { PovScore } from './winning'

/** The verdict on one move (CONTEXT.md "Grade"); Lichess's "Mistake" is our error. */
export type Grade = 'best' | 'good' | 'inaccuracy' | 'error' | 'blunder'

/**
 * The grade of a move, a port of lila's `Advice` (https://github.com/lichess-org/lila/blob/master/modules/tree/src/main/Advice.scala).
 * Evals are White's view, before and after the move; `mover` played `played` (UCI) where the engine's best
 * was `best`.
 * - The engine's best move gets no advice (Lichess advises only where its analysis has a better line).
 * - `CpAdvice`, when both evals are centipawns: the drop in the mover's winning chances, on raw (unclamped)
 *   cp as lila does, ≥ 0.3 blunder, ≥ 0.2 error, ≥ 0.1 inaccuracy.
 * - Otherwise `MateAdvice`: a move that lets the opponent force mate is a blunder, an error if the mover was
 *   below −700 cp, an inaccuracy below −999; one that loses the mover's own forced mate is a blunder, an
 *   error if the eval after stays above +700, an inaccuracy above +999. A slower mate is no grade.
 * - With no advice: best when `played` is `best`, else good.
 */
export function gradeMove(before: Evaluation, after: Evaluation, mover: Side, played: string, best: string | null): Grade {
  if (played === best) return 'best'
  const prev = scoreFor(before, mover)
  const next = scoreFor(after, mover)
  return cpAdvice(prev, next) ?? mateAdvice(prev, next) ?? 'good'
}

function cpAdvice(prev: PovScore, next: PovScore): Grade | null {
  if (!('cp' in prev) || !('cp' in next)) return null
  const delta = cpWinningChances(prev.cp) - cpWinningChances(next.cp)
  if (delta >= 0.3) return 'blunder'
  if (delta >= 0.2) return 'error'
  if (delta >= 0.1) return 'inaccuracy'
  return null
}

function mateAdvice(prev: PovScore, next: PovScore): Grade | null {
  const prevCp = 'cp' in prev ? prev.cp : 0 // lila's `prevPovCpOrZero`
  const nextCp = 'cp' in next ? next.cp : 0
  // MateCreated: from a cp score into the opponent's forced mate
  if ('cp' in prev && 'mate' in next && next.mate < 0) {
    if (prevCp < -999) return 'inaccuracy'
    if (prevCp < -700) return 'error'
    return 'blunder'
  }
  // MateLost: from the mover's own forced mate to a cp score or the opponent's mate
  if ('mate' in prev && prev.mate > 0 && ('cp' in next || next.mate < 0)) {
    if (nextCp > 999) return 'inaccuracy'
    if (nextCp > 700) return 'error'
    return 'blunder'
  }
  return null
}
