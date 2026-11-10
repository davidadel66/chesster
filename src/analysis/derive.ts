import { Chess } from 'chess.js'
import type { Side } from '../openings'
import type { GameOutcome } from '../progress/progress'
import { playUci } from '../tree/format'
import type { Evaluation } from '../tree/types'
import { gameAccuracy } from './accuracy'
import type { SideAccuracy } from './accuracy'
import { divide } from './divider'
import { gradeMove } from './grades'
import type { Grade } from './grades'
import { STAGES, stageBounds, stageOf, stageRange } from './stages'
import type { StageBounds, StageName } from './stages'
import { evalPawns, winPercent } from './winning'

/** The derivation's version, stored with each analysis row: a change here recomputes rows from their evals. */
export const ANALYSIS_VERSION = 1

export interface AnalysisInput {
  moves: string[] // the game's n moves, standard UCI from the initial position
  evals: Evaluation[] // the n + 1 positions' evals, White's view
  best: (string | null)[] // the engine's best move at each of the n + 1 positions (null when the game is over)
  bookPlies: number // the matcher's `inBookPlies`
  side: Side // the side you played
  result: GameOutcome // yours
}

/** Your moves in one stage of one game. */
export interface StageTotals {
  moves: number
  accuracy: number | null // null without a move of yours
  evalChange: number // pawns, your side, last position minus first, each clamped ±6
  inaccuracies: number
  errors: number
  blunders: number
}

/** In a game you didn't win, your error or blunder that gave away the most winning chances. */
export interface TurningPoint {
  ply: number
  stage: StageName
}

export interface AnalysisSummary {
  stages: Record<StageName, StageTotals>
  accuracy: SideAccuracy // both sides', the whole game
  turningPoint: TurningPoint | null
}

export interface DerivedAnalysis {
  grades: Grade[] // per ply, both sides' moves
  stages: StageBounds
  summary: AnalysisSummary
}

/**
 * Everything the analysis of one game says, from its moves and the engine's evals and best moves
 * (game-analysis spec "The derivation"): the grades, the stage split, your per-stage totals, both sides'
 * accuracy and the turning point. Pure: what the browser stores, and what a new `ANALYSIS_VERSION` re-runs.
 */
export function deriveAnalysis(input: AnalysisInput): DerivedAnalysis {
  const { moves, evals, best, bookPlies, side, result } = input
  const n = moves.length
  if (evals.length !== n + 1 || best.length !== n + 1) {
    throw new Error(`deriveAnalysis: ${n} moves need ${n + 1} evals and best moves (${evals.length}, ${best.length})`)
  }
  const grades = moves.map((uci, ply) => gradeMove(evals[ply], evals[ply + 1], moverAt(ply), uci, best[ply]))
  const stages = stageBounds(n, bookPlies, divide(fensAlong(moves)))

  const totals = {} as Record<StageName, StageTotals>
  for (const stage of STAGES) {
    const [start, end] = stageRange(stages, stage)
    const yours = (ply: number) => ply >= start && ply < end && moverAt(ply) === side
    const graded = grades.filter((_, ply) => yours(ply))
    totals[stage] = {
      moves: graded.length,
      accuracy: gameAccuracy(evals, yours)[side],
      evalChange: evalPawns(evals[end], side) - evalPawns(evals[start], side),
      inaccuracies: graded.filter((g) => g === 'inaccuracy').length,
      errors: graded.filter((g) => g === 'error').length,
      blunders: graded.filter((g) => g === 'blunder').length,
    }
  }

  let turningPoint: TurningPoint | null = null
  if (result !== 'win') {
    let worst = 0
    grades.forEach((grade, ply) => {
      if (moverAt(ply) !== side || (grade !== 'error' && grade !== 'blunder')) return
      const drop = winChanceDrop(evals, ply, side)
      if (turningPoint === null || drop > worst) {
        worst = drop
        turningPoint = { ply, stage: stageOf(stages, ply) }
      }
    })
  }

  return { grades, stages, summary: { stages: totals, accuracy: gameAccuracy(evals), turningPoint } }
}

/** The side that plays the move at `ply` (games from the initial position). */
export function moverAt(ply: number): Side {
  return ply % 2 === 0 ? 'white' : 'black'
}

/** What the move at `ply` cost `side`: its eval before minus after, in pawns, each clamped ±6. */
export function moveCost(evals: Evaluation[], ply: number, side: Side): number {
  return evalPawns(evals[ply], side) - evalPawns(evals[ply + 1], side)
}

/** The winning chances (−1..1, cp clamped ±1000) the move at `ply` gave away, from `side`. */
export function winChanceDrop(evals: Evaluation[], ply: number, side: Side): number {
  return (winPercent(evals[ply], side) - winPercent(evals[ply + 1], side)) / 50
}

/** The FENs after 0, 1, …, n plies (the Divider's positions). */
function fensAlong(moves: string[]): string[] {
  const chess = new Chess()
  const fens = [chess.fen()]
  for (const uci of moves) {
    playUci(chess, uci) // throws on an illegal move: the game's moves are its own
    fens.push(chess.fen())
  }
  return fens
}
