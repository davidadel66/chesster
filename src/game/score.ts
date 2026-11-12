import { Chess } from 'chess.js'
import { BANDS } from '../openings'
import type { BandId, Side } from '../openings'
import type { GameOutcome } from '../progress/progress'
import { povScore } from '../tree/annotations'
import { playUci } from '../tree/format'
import type { Evaluation } from '../tree/types'

/**
 * Scoring a bot game's out-of-book play (gamification spec "Bot games"): your first OOB_MOVES moves past the
 * book, each scored by the eval before and after it at SCORE_DEPTH; a move's loss is how much your side's
 * score fell (never below 0, capped at a mate's worth). Pure.
 */
export const OOB_MOVES = 8
export const BLUNDER_CP = 200
export const SCORE_DEPTH = 12
const MAX_LOSS = 1000

export interface MoveScore {
  ply: number // the ply before the move (0 = the initial position)
  uci: string
  san: string
  fenBefore: string
  before: Evaluation
  after: Evaluation
  best: string | null // the engine's move at fenBefore (null: none, or not asked)
  loss: number // centipawns, in your view
}

export function lossOf(before: Evaluation, after: Evaluation, side: Side): number {
  const drop = povScore(before, side) - povScore(after, side)
  return Math.max(0, Math.min(MAX_LOSS, drop))
}

/** The plies (0-based, before the move) of your first OOB_MOVES moves from `startPly` on, within `totalPlies`. */
export function yourOobPlies(startPly: number, side: Side, totalPlies: number): number[] {
  const out: number[] = []
  for (let ply = startPly; ply < totalPlies && out.length < OOB_MOVES; ply++) {
    const mover: Side = ply % 2 === 0 ? 'white' : 'black'
    if (mover === side) out.push(ply)
  }
  return out
}

export interface GameScore {
  avgLoss: number // over the scored moves; 0 with none
  blunders: number // moves losing BLUNDER_CP or more
  worst: MoveScore | null
  scored: number
}

export function summarise(scores: MoveScore[]): GameScore {
  if (scores.length === 0) return { avgLoss: 0, blunders: 0, worst: null, scored: 0 }
  const total = scores.reduce((sum, s) => sum + s.loss, 0)
  const worst = scores.reduce((a, b) => (b.loss > a.loss ? b : a))
  return {
    avgLoss: Math.round(total / scores.length),
    blunders: scores.filter((s) => s.loss >= BLUNDER_CP).length,
    worst: worst.loss > 0 ? worst : null,
    scored: scores.length,
  }
}

/** The result of a finished game from your side; `resigned` when you gave up. */
export function outcomeOf(fen: string, side: Side, resigned: boolean): GameOutcome | null {
  if (resigned) return 'loss'
  const chess = new Chess(fen)
  if (!chess.isGameOver()) return null
  if (!chess.isCheckmate()) return 'draw'
  const loserToMove: Side = chess.turn() === 'w' ? 'white' : 'black'
  return loserToMove === side ? 'loss' : 'win'
}

/** The FEN after `moves` from the initial position, and each move's SAN. */
export function replay(moves: string[]): { fen: string; sans: string[]; fens: string[] } {
  const chess = new Chess()
  const sans: string[] = []
  const fens = [chess.fen()]
  for (const uci of moves) {
    sans.push(playUci(chess, uci).san)
    fens.push(chess.fen())
  }
  return { fen: chess.fen(), sans, fens }
}

/** Lichess's "play against the computer" deep link for a position, as your side (spaces in the FEN become `_`). */
export function lichessUrl(fen: string, side: Side): string {
  return `https://lichess.org/?fen=${fen.replaceAll(' ', '_')}&color=${side}#ai`
}

/** A representative rating for a level, so a bot game's summary lands on that level (the matcher maps ratings to levels). */
export function ratingFor(bandId: BandId): number {
  return BANDS.find((b) => b.id === bandId)!.botRating
}
