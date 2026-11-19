import type { GameSummary } from '../progress/progress'
import type { Evaluation } from '../tree/types'
import { ANALYSIS_VERSION, deriveAnalysis } from './derive'
import type { DerivedAnalysis } from './derive'

/**
 * The analysis queue's pure half (game-analysis spec "The engine and the queue"): what the engine analyses and
 * in which order, and the `game_analysis` row each game gets. The node limit was settled by ticket 03's
 * benchmark (decisions.md); changing it is a new engine id, which re-analyses every game.
 */
export const ANALYSIS_NODES = 100_000
export const ANALYSIS_ENGINE = `sf19-lite/n${ANALYSIS_NODES}`

/** A `game_analysis` row (supabase/migrations/0004_game_analysis.sql) without its `user_id`. */
export interface AnalysisRow extends DerivedAnalysis {
  id: string // the game's id
  engine: string
  version: number
  analysed_at: string // ISO; sent with every write (an upsert over a row keeps the old one otherwise)
  evals: Evaluation[] // n + 1, White's view
  best: (string | null)[] // n + 1
}

/**
 * What the queue has to do: the games to analyse (no row first, newest first; then the rows by another
 * engine, or whose evals don't fit the moves, newest first) and the rows to recompute without the engine (an
 * older derivation version, or other book plies than the game has today). `total` counts the games that can be
 * analysed (moves, not a bot game); `done` those with a current row.
 */
export interface WorkList {
  analyse: string[]
  recompute: string[]
  done: number
  total: number
}

export function workList(games: Record<string, GameSummary>, rows: Record<string, AnalysisRow>): WorkList {
  const unanalysed: string[] = []
  const stale: string[] = []
  const recompute: string[] = []
  const ids = Object.keys(games)
    .filter((id) => analysable(games[id]))
    .sort((a, b) => games[b].playedAt - games[a].playedAt)
  for (const id of ids) {
    const game = games[id]
    const row = rows[id]
    const plies = game.moves!.length
    if (!row) unanalysed.push(id)
    else if (row.engine !== ANALYSIS_ENGINE || row.evals.length !== plies + 1 || row.best.length !== plies + 1) stale.push(id)
    else if (row.version > ANALYSIS_VERSION) continue // a newer app's: current here, and never written back older
    else if (row.version < ANALYSIS_VERSION || row.stages.book !== Math.min(game.inBookPlies, plies)) recompute.push(id)
  }
  const analyse = [...unanalysed, ...stale]
  return { analyse, recompute, done: ids.length - analyse.length - recompute.length, total: ids.length }
}

/** Bot games are never analysed; games imported before their moves were kept can't be. */
const analysable = (game: GameSummary): boolean => game.source !== 'bot' && (game.moves?.length ?? 0) > 0

/** Whether two games' moves are the same moves (a game read again is a new object). */
export function sameMoves(a: readonly string[] | undefined, b: readonly string[] | undefined): boolean {
  if (a === b) return true
  const x = a ?? []
  const y = b ?? []
  return x.length === y.length && x.every((move, i) => move === y[i])
}

/**
 * What a change of the account's games means for a queue at work (fast-sync spec "The analysis queue keeps
 * going"): the games to add (new, or their moves changed; only ones that can be analysed), newest first, and the
 * ones to drop (gone, or their moves gone). A changed book depth is neither: the recompute pass takes it.
 */
export interface GamesDelta {
  add: string[]
  drop: string[]
}

export function gamesDelta(before: Record<string, GameSummary>, now: Record<string, GameSummary>): GamesDelta {
  const known = (id: string): boolean => before[id] !== undefined && analysable(before[id])
  const add = Object.keys(now)
    .filter((id) => analysable(now[id]) && !(known(id) && sameMoves(before[id].moves, now[id].moves)))
    .sort((a, b) => now[b].playedAt - now[a].playedAt)
  const drop = Object.keys(before).filter((id) => known(id) && !(now[id] !== undefined && analysable(now[id])))
  return { add, drop }
}

/**
 * The rows that still stand after the games changed from `before` to `now`: not those of games that are gone (the
 * database's cascade removes them), nor of games whose moves changed (the evals were another game's, and with as
 * many moves `workList` couldn't tell). The same object when every row stands.
 */
export function currentRows(rows: Record<string, AnalysisRow>, before: Record<string, GameSummary>, now: Record<string, GameSummary>): Record<string, AnalysisRow> {
  const stands = (id: string): boolean => now[id] !== undefined && (before[id] === undefined || sameMoves(before[id].moves, now[id].moves))
  return Object.keys(rows).every(stands) ? rows : Object.fromEntries(Object.entries(rows).filter(([id]) => stands(id)))
}

/** The row for a game the engine has just analysed: its evals and best moves, derived, stamped with `now`. */
export function analysisRow(id: string, game: GameSummary, evals: Evaluation[], best: (string | null)[], now: number): AnalysisRow {
  const derived = deriveAnalysis({ moves: game.moves ?? [], evals, best, bookPlies: game.inBookPlies, side: game.side, result: game.result })
  return { id, engine: ANALYSIS_ENGINE, version: ANALYSIS_VERSION, analysed_at: new Date(now).toISOString(), evals, best, ...derived }
}

/** A stored row derived again from its own evals and best moves, with the game as it is today. */
export function recomputeRow(row: AnalysisRow, game: GameSummary, now: number): AnalysisRow {
  return { ...analysisRow(row.id, game, row.evals, row.best, now), engine: row.engine }
}
