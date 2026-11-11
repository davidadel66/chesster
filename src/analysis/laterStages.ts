import { Chess } from 'chess.js'
import { moveLabel, playUci } from '../tree/format'
import { formatPawns, formatPercent, openingLabel } from './aggregate'
import type { AnalysedGame, StageRow } from './aggregate'
import { winChanceDrop } from './derive'
import { gameDate, moveNumberAt } from './oneGame'
import { STAGES, moverAt, stageOf } from './stages'
import type { StageName } from './stages'
import { winPercent } from './winning'

/**
 * The Middlegame and Endgame views (game-analysis spec "Biggest blunders", "Errors by move number"): the stage's
 * numbers, your worst blunders there, and your errors and blunders by move number. Pure.
 */

// ---- The stage's numbers ----

export interface StageNumbers {
  accuracy: string
  evalChange: string // pawns a game
  errors: string // errors + blunders per 100 of your moves
  games: string // games that reached it
}

/** The four numbers of a stage's view, "–" when too few games reached it. */
export function stageNumbers(r: StageRow): StageNumbers {
  return {
    accuracy: formatPercent(r.accuracy),
    evalChange: r.evalChange === null ? '–' : formatPawns(r.evalChange),
    errors: r.per100 === null ? '–' : (r.per100.errors + r.per100.blunders).toFixed(1),
    games: String(r.games),
  }
}

// ---- Biggest blunders ----

/** Blunder cards shown. */
export const BLUNDERS_SHOWN = 4

export interface BlunderCard {
  id: string
  game: AnalysedGame
  ply: number
  fenBefore: string
  uci: string
  san: string
  label: string // "26.Rxa4"
  bestUci: string | null // null when the engine's move can't be read there
  bestSan: string | null
  bestLabel: string | null
  before: number // your winning chances (0–100) before the move
  after: number // and after
}

/** Your blunders in the stage, the biggest drop in winning chances first (ties: the newer game), top four. */
export function blunders(list: AnalysedGame[], stage: StageName, limit = BLUNDERS_SHOWN): BlunderCard[] {
  const found: { g: AnalysedGame; ply: number; drop: number }[] = []
  for (const g of list) {
    const { row, game } = g
    row.grades.forEach((grade, ply) => {
      if (grade === 'blunder' && moverAt(ply) === game.side && stageOf(row.stages, ply) === stage) found.push({ g, ply, drop: winChanceDrop(row.evals, ply, game.side) })
    })
  }
  return found
    .sort((a, b) => b.drop - a.drop || b.g.game.playedAt - a.g.game.playedAt)
    .slice(0, limit)
    .map(({ g, ply }) => card(g, ply))
}

function card(g: AnalysedGame, ply: number): BlunderCard {
  const moves = g.game.moves ?? []
  const chess = new Chess()
  for (const uci of moves.slice(0, ply)) playUci(chess, uci)
  const fenBefore = chess.fen()
  const best = g.row.best[ply]
  let bestSan: string | null = null
  if (best) {
    try {
      bestSan = playUci(new Chess(fenBefore), best).san
    } catch {
      bestSan = null
    }
  }
  const san = playUci(chess, moves[ply]).san
  const side = g.game.side
  return {
    id: g.id,
    game: g,
    ply,
    fenBefore,
    uci: moves[ply],
    san,
    label: moveLabel(ply, san),
    bestUci: bestSan === null ? null : best,
    bestSan,
    bestLabel: bestSan === null ? null : moveLabel(ply, bestSan),
    before: winPercent(g.row.evals[ply], side),
    after: winPercent(g.row.evals[ply + 1], side),
  }
}

/** "8 Nov · Italian Game as White · winning chances −44%". */
export function blunderMeta(c: BlunderCard, now: number): string {
  return `${gameDate(c.game.game.playedAt, now)} · ${openingLabel(c.game.game.openingId)} · winning chances −${Math.round(c.before - c.after)}%`
}

// ---- Errors by move ----

/** Moves per bin; the last bin, from move 56, takes every move after it. */
export const BIN_MOVES = 5
export const BIN_COUNT = 12
/** A bin with fewer of your moves gets no rate. */
export const MIN_BIN_MOVES = 10

export interface MoveBin {
  from: number // move number
  to: number | null // inclusive; null for the last ("56+")
  moves: number // yours
  errors: number
  blunders: number
  per100: { errors: number; blunders: number } | null // per 100 of your moves in the bin; null under MIN_BIN_MOVES
  mix: Record<StageName, number> // your moves in the bin by stage
}

/** Your errors and blunders by move number, in bins of five moves (1–5, …, 56+), each with its stage mix. */
export function errorsByMove(list: AnalysedGame[]): MoveBin[] {
  const bins: MoveBin[] = Array.from({ length: BIN_COUNT }, (_, i) => ({
    from: i * BIN_MOVES + 1,
    to: i === BIN_COUNT - 1 ? null : (i + 1) * BIN_MOVES,
    moves: 0,
    errors: 0,
    blunders: 0,
    per100: null,
    mix: Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<StageName, number>,
  }))
  for (const { game, row } of list) {
    row.grades.forEach((grade, ply) => {
      if (moverAt(ply) !== game.side) return
      const bin = bins[Math.min(BIN_COUNT - 1, Math.floor((moveNumberAt(ply) - 1) / BIN_MOVES))]
      bin.moves++
      bin.mix[stageOf(row.stages, ply)]++
      if (grade === 'error') bin.errors++
      if (grade === 'blunder') bin.blunders++
    })
  }
  for (const b of bins) if (b.moves >= MIN_BIN_MOVES) b.per100 = { errors: (b.errors / b.moves) * 100, blunders: (b.blunders / b.moves) * 100 }
  return bins
}

// ---- Eval by stage ----

/** The eval-by-stage chart's half width in pawns: the largest change either way, up to the half pawn (≥ 0.5). */
export function evalScale(rows: Pick<StageRow, 'evalChange'>[]): number {
  const max = Math.max(0, ...rows.map((r) => Math.abs(r.evalChange ?? 0)))
  return Math.max(0.5, Math.ceil(max * 2 - 1e-9) / 2)
}
