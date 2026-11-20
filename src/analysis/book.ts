import { Chess } from 'chess.js'
import { OPENINGS, openingById } from '../openings'
import type { Side } from '../openings'
import { moveKey } from '../tree/annotations'
import { playUci } from '../tree/format'
import { formatPawns, headline } from './aggregate'
import type { AnalysedGame } from './aggregate'
import { moveCost } from './derive'
import { sanOrNull } from './oneGame'
import { moverAt } from './stages'
import { evalPawns, moveAccuracy, winPercent } from './winning'

/**
 * The Book & after book body's numbers (game-analysis spec "Aggregations"): your openings, your hotspots, who
 * leaves the book, your first moves on your own and the eval from the book's end to the middlegame. Pure.
 */

/** An opening's name, without its side ("Queen's Gambit"). */
export const openingName = (id: string): string => openingById(id)?.name ?? id

/** An opening with fewer games than this is listed but has no curve point or dumbbell row. */
export const MIN_OPENING_GAMES = 3
/** The after-book curve: your 1st to 8th move after the book. */
export const CURVE_MOVES = 8
/** Who leaves the book: moves 1 to 12, the last bin holding 12 and later. */
export const EXIT_MOVES = 12

// ---- Your openings ----

export interface OpeningRow {
  openingId: string
  side: Side
  games: number
  score: number // 0–100: wins plus half the draws
  bookMoves: number // the book's mean length, in moves
  youLeft: number // 0–100: the share of games where you left the book first
  exitEval: number // pawns, yours: the mean eval just after the book
  middlegameEval: number // and at the middlegame's start
  accuracyAfterBook: number | null // weighed by your moves after the book
}

/** Per opening (an opening is played from one side), most games first, then in the menu's order. */
export function openingRows(list: AnalysedGame[]): OpeningRow[] {
  return OPENINGS.flatMap((o) => {
    const games = list.filter((g) => g.game.openingId === o.id)
    if (games.length === 0) return []
    const h = headline(games)
    return [
      {
        openingId: o.id,
        side: o.learner,
        games: games.length,
        score: h.score!,
        bookMoves: mean(games.map((g) => g.row.stages.book / 2)),
        youLeft: (games.filter((g) => g.game.leftFirst === 'you').length / games.length) * 100,
        exitEval: mean(games.map(exitEval)),
        middlegameEval: mean(games.map(middlegameEval)),
        accuracyAfterBook: h.accuracyAfterBook,
      },
    ]
  }).sort((a, b) => b.games - a.games) // stable: ties keep the menu's order
}

/**
 * The position just after the book: after the move that left it, or the book's last position when nobody left it
 * (the line ended, or the game did).
 */
function exitPosition({ game, row }: AnalysedGame): number {
  const { book, plies } = row.stages
  return game.leftFirst === 'line-ended' || book >= plies ? book : book + 1
}

/** Your eval just after the book. */
function exitEval(g: AnalysedGame): number {
  return evalPawns(g.row.evals[exitPosition(g)], g.game.side)
}

/**
 * Your eval where the middlegame starts (the endgame's start when the game skipped it, else the last position),
 * never before the position just after the book (a middlegame that starts as the book ends).
 */
function middlegameEval(g: AnalysedGame): number {
  return evalPawns(g.row.evals[Math.max(g.row.stages.middlegame, exitPosition(g))], g.game.side)
}

// ---- Hotspots ----

/** Your After-book moves graded inaccuracy or worse, by position + move played. */
export interface Hotspot {
  key: string // the move key: position + the move played
  openingId: string
  count: number // games
  cost: number // the mean eval it cost you, in pawns (positive: lost)
  games: string[] // newest first
  game: string // the newest
  ply: number // the move's ply in the newest game
  moveNumber: number
  san: string
  bestSan: string | null // the engine's best move there (the newest game's)
  exit: { node: string } | null // where the book ended, in the newest game that has the node: Practise's target
}

const BAD = new Set(['inaccuracy', 'error', 'blunder'])

/** One of your After-book moves graded inaccuracy or worse, replayed from its game. */
export interface BadMove {
  ply: number
  key: string // the move key: position + the move played
  cost: number // the eval it cost you, in pawns
  san: string
  bestSan: string | null // the engine's best move there (null when it can't be read)
}

/** A game's replay, kept by its analysis row for as long as the row lives (and read afresh for another game). */
const replays = new WeakMap<AnalysedGame['row'], { game: AnalysedGame['game']; moves: readonly BadMove[] }>()

/**
 * Your After-book moves graded inaccuracy or worse in one game, in order; a position + move counts once. The
 * replay (chess.js, the costly part of the hotspots) is done once per game and row, however often it is asked.
 */
export function badMoves({ game, row }: AnalysedGame): readonly BadMove[] {
  const kept = replays.get(row)
  if (kept && kept.game === game) return kept.moves
  const moves = game.moves ?? []
  const plies = row.grades.flatMap((grade, ply) =>
    ply >= row.stages.book && ply < row.stages.middlegame && moverAt(ply) === game.side && BAD.has(grade) ? [ply] : [],
  )
  const out: BadMove[] = []
  if (plies.length > 0) {
    const marked = new Set(plies)
    const seen = new Set<string>()
    const chess = new Chess()
    for (let ply = 0; ply <= plies.at(-1)!; ply++) {
      const fen = marked.has(ply) ? chess.fen() : null
      const { san } = playUci(chess, moves[ply])
      if (fen === null) continue
      const key = moveKey(fen, moves[ply])
      if (seen.has(key)) continue
      seen.add(key)
      out.push({ ply, key, cost: moveCost(row.evals, ply, game.side), san, bestSan: sanOrNull(fen, row.best[ply]) })
    }
  }
  replays.set(row, { game, moves: out })
  return out
}

/** Ranked by count × mean cost, most first. */
export function hotspots(list: AnalysedGame[]): Hotspot[] {
  const groups = new Map<string, { games: AnalysedGame[]; moves: BadMove[] }>()
  const newestFirst = [...list].sort((a, b) => b.game.playedAt - a.game.playedAt)
  for (const g of newestFirst) {
    for (const move of badMoves(g)) {
      const group = groups.get(move.key) ?? { games: [], moves: [] } // a game counts once in a group
      group.games.push(g)
      group.moves.push(move)
      groups.set(move.key, group)
    }
  }
  const spots = [...groups.entries()].map(([key, { games, moves }]): Hotspot => {
    const [newest] = games
    const { ply, san, bestSan } = moves[0]
    const withNode = games.find((g) => g.game.nodeId !== null)
    return {
      key,
      openingId: newest.game.openingId,
      count: games.length,
      cost: mean(moves.map((m) => m.cost)),
      games: games.map((g) => g.id),
      game: newest.id,
      ply,
      moveNumber: Math.floor(ply / 2) + 1,
      san,
      bestSan,
      exit: withNode ? { node: withNode.game.nodeId! } : null,
    }
  })
  return spots.sort((a, b) => b.count * b.cost - a.count * a.cost)
}

/**
 * The big card's hotspot and the next three: the costliest habit (the top hotspot seen in 2 games or more), else
 * the costliest slip (the top hotspot); none without a hotspot.
 */
export function habitAndMore(ranked: Hotspot[]): { habit: Hotspot | null; more: Hotspot[] } {
  const habit = ranked.find((h) => h.count >= 2) ?? ranked[0] ?? null
  return { habit, more: ranked.filter((h) => h !== habit).slice(0, 3) }
}

/** The big card's heading: a habit is seen in 2 games or more, a slip in one. */
export function habitHeading(h: Hotspot): string {
  return h.count >= 2 ? 'Your costliest habit' : 'Your costliest slip'
}

/** "Move 7: you play Nxe4 instead of Be7" (no "instead" when the engine's move was the one played). */
export function hotspotTitle(h: Hotspot): string {
  const instead = h.bestSan !== null && h.bestSan !== h.san ? ` instead of ${h.bestSan}` : ''
  return `Move ${h.moveNumber}: you play ${h.san}${instead}`
}

/** "3 of 12 games · −0.7 on average", "1 of 12 games · −0.7" (out of the opening's `games`). */
export function hotspotMeta(h: Hotspot, games: number): string {
  return `${h.count} of ${games} game${games === 1 ? '' : 's'} · ${formatPawns(-h.cost)}${h.count > 1 ? ' on average' : ''}`
}

// ---- Who leaves the book ----

export interface BookExitBin {
  move: number // the move the book ended at; the last bin is that move and later
  you: number
  opponent: number
  lineEnded: number
}

export function bookExits(list: AnalysedGame[]): BookExitBin[] {
  const bins = Array.from({ length: EXIT_MOVES }, (_, i): BookExitBin => ({ move: i + 1, you: 0, opponent: 0, lineEnded: 0 }))
  for (const { game, row } of list) {
    const bin = bins[Math.min(EXIT_MOVES, Math.floor(row.stages.book / 2) + 1) - 1]
    if (game.leftFirst === 'you') bin.you++
    else if (game.leftFirst === 'opponent') bin.opponent++
    else bin.lineEnded++
  }
  return bins
}

// ---- Your first moves on your own ----

export interface CurveSeries {
  openingId: string
  points: (number | null)[] // k = 1..8: the mean accuracy of your k-th move after the book; null under 3 games
}

/** Per opening with at least one point, in the menu's order. */
export function afterBookCurve(list: AnalysedGame[]): CurveSeries[] {
  return OPENINGS.flatMap((o) => {
    const games = list.filter((g) => g.game.openingId === o.id)
    const points = Array.from({ length: CURVE_MOVES }, (_, k) => {
      const accuracies = games.flatMap(({ game, row }) => {
        const ply = yourKthMoveAfterBook(row.stages.book, game.side, k)
        if (ply >= row.stages.plies) return []
        return [moveAccuracy(winPercent(row.evals[ply], game.side), winPercent(row.evals[ply + 1], game.side))]
      })
      return accuracies.length >= MIN_OPENING_GAMES ? mean(accuracies) : null
    })
    return points.some((p) => p !== null) ? [{ openingId: o.id, points }] : []
  })
}

/** The ply of your (k+1)-th move from ply `book` on. */
function yourKthMoveAfterBook(book: number, side: Side, k: number): number {
  const first = moverAt(book) === side ? book : book + 1
  return first + 2 * k
}

// ---- After the book → middlegame ----

export interface DumbbellRow extends OpeningRow {
  worse: boolean // the middlegame's eval below the book's end at one decimal (red); else blue, equal included
}

/** Per opening with at least 3 games, from `openingRows` (in its order). */
export function dumbbell(rows: OpeningRow[]): DumbbellRow[] {
  return rows
    .filter((r) => r.games >= MIN_OPENING_GAMES)
    .map((r) => ({ ...r, worse: Math.round(r.middlegameEval * 10) < Math.round(r.exitEval * 10) }))
}

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length
}
