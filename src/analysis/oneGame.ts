import { Chess } from 'chess.js'
import type { Side } from '../openings'
import type { GameOutcome, GameSource, GameSpeed, GameSummary } from '../progress/progress'
import { moveLabel, playUci } from '../tree/format'
import { STAGE_LABEL, focusOf } from './aggregate'
import type { AnalysedGame, ListedGame, StageFocus } from './aggregate'
import type { Grade } from './grades'
import { STAGES, moverAt, stageOf, stageRange } from './stages'
import type { StageName } from './stages'
import { winPercent } from './winning'

/**
 * The games list and one game (game-analysis spec "Games and one game"): a row per game with its stage bar and
 * turning point, and one game's drill: your winning chances through it, its stage bands, the book exit and your
 * graded moves. Pure.
 */

// ---- The games list ----

export interface GameRow {
  id: string
  playedAt: number
  site: GameSource
  speed: GameSpeed | null
  openingId: string
  side: Side
  result: GameOutcome
  accuracy: number | null // yours, the whole game
  stages: { stage: StageName; share: number }[] // the stage bar: the non-empty stages, by their share of the plies
  turningPoint: string | null // "17…Rc6 · Middlegame"; none in a game you won or without an error
}

export function gameRow({ id, game, row }: AnalysedGame): GameRow {
  const tp = row.summary.turningPoint
  let turningPoint: string | null = null
  if (tp !== null && game.moves) {
    const chess = new Chess()
    for (const uci of game.moves.slice(0, tp.ply)) playUci(chess, uci)
    turningPoint = `${moveLabel(tp.ply, playUci(chess, game.moves[tp.ply]).san)} · ${STAGE_LABEL[tp.stage]}`
  }
  return {
    id,
    playedAt: game.playedAt,
    site: game.source,
    speed: game.speed ?? null,
    openingId: game.openingId,
    side: game.side,
    result: game.result,
    accuracy: row.summary.accuracy[game.side],
    stages: bands(row.stages).map((b) => ({ stage: b.stage, share: (b.end - b.start) / row.stages.plies })),
    turningPoint,
  }
}

/** A game's row before its analysis is known (the rows are still being read): its own facts, the rest blank. */
export function waitingRow({ id, game }: ListedGame): GameRow {
  return { id, playedAt: game.playedAt, site: game.source, speed: game.speed ?? null, openingId: game.openingId, side: game.side, result: game.result, accuracy: null, stages: [], turningPoint: null }
}

// ---- One game ----

/** One move of the game, as the drill shows it. */
export interface DrillMove {
  ply: number
  moveNumber: number
  yours: boolean // your move, or the opponent's
  label: string // "28.Nd2", "17…Rc6"
  stage: StageName
  grade: Grade
  uci: string
  san: string
  bestUci: string | null
  bestSan: string | null // the engine's best move there (null at a finished position or when it is unreadable)
  fenBefore: string
  before: number // your winning chances (0–100) before the move
  after: number // and after it
}

export interface GameDrill {
  points: number[] // your winning chances (0–100) at each of the n + 1 positions
  bands: { stage: StageName; start: number; end: number }[] // the non-empty stages, in plies
  bookExit: number | null // the position where the book ended; null when the game never left it
  moves: DrillMove[] // every move, both sides'
  dots: DrillMove[] // your inaccuracies, errors and blunders, in order
  stageAccuracy: Record<StageName, number | null> // yours; null without a move of yours there
}

/** A move's SAN from the position before it; null without a move or when it can't be played there. */
export function sanOrNull(fenBefore: string, uci: string | null): string | null {
  if (!uci) return null
  try {
    return playUci(new Chess(fenBefore), uci).san
  } catch {
    return null
  }
}

/** The grades the chart marks with a dot, in order of weight. */
export type MarkedGrade = 'inaccuracy' | 'error' | 'blunder'
export const MARKED: readonly MarkedGrade[] = ['inaccuracy', 'error', 'blunder']
const isMarked = (g: Grade): g is MarkedGrade => (MARKED as readonly Grade[]).includes(g)
export const GRADE_LABEL: Record<Grade, string> = { best: 'Best', good: 'Good', inaccuracy: 'Inaccuracy', error: 'Error', blunder: 'Blunder' }

/** The move number of the move played at `ply` (or of the position before it). */
export const moveNumberAt = (ply: number): number => Math.floor(ply / 2) + 1

export function gameDrill(g: AnalysedGame): GameDrill {
  const { game, row } = g
  const points = row.evals.map((ev) => winPercent(ev, game.side))
  const chess = new Chess()
  const moves: DrillMove[] = (game.moves ?? []).map((_, ply) => playDrillMove(chess, g, ply, points[ply], points[ply + 1]))
  const stageAccuracy = {} as Record<StageName, number | null>
  for (const s of STAGES) stageAccuracy[s] = row.summary.stages[s].moves > 0 ? row.summary.stages[s].accuracy : null
  return {
    points,
    bands: bands(row.stages),
    bookExit: row.stages.book < row.stages.plies ? row.stages.book : null,
    moves,
    dots: moves.filter((m) => m.yours && isMarked(m.grade)),
    stageAccuracy,
  }
}

/** The move at `ply` as the drill has it, played on `chess` (the position before it). */
function playDrillMove(chess: Chess, { game, row }: AnalysedGame, ply: number, before: number, after: number): DrillMove {
  const uci = game.moves![ply]
  const fenBefore = chess.fen()
  const best = row.best[ply]
  const bestSan = sanOrNull(fenBefore, best)
  const san = playUci(chess, uci).san
  return {
    ply,
    moveNumber: moveNumberAt(ply),
    yours: moverAt(ply) === game.side,
    label: moveLabel(ply, san),
    stage: stageOf(row.stages, ply),
    grade: row.grades[ply],
    uci,
    san,
    bestUci: bestSan === null ? null : best,
    bestSan,
    fenBefore,
    before,
    after,
  }
}

/** One move of the drill (`gameDrill(g).moves[ply]`), replaying the game only as far as it. */
export function drillMove(g: AnalysedGame, ply: number): DrillMove {
  const { game, row } = g
  const chess = new Chess()
  for (const uci of game.moves!.slice(0, ply)) playUci(chess, uci)
  return playDrillMove(chess, g, ply, winPercent(row.evals[ply], game.side), winPercent(row.evals[ply + 1], game.side))
}

/**
 * "{Stage}, move {n}. You played {SAN} · best was {SAN} · winning chances {a}% → {b}%" (no best when it was the
 * move played; "They played" for the opponent's move; the winning chances are always yours).
 */
export function moveSentence(m: DrillMove): string {
  const best = m.bestSan !== null && m.bestSan !== m.san ? ` · best was ${m.bestSan}` : ''
  return `${STAGE_LABEL[m.stage]}, move ${m.moveNumber}. ${m.yours ? 'You' : 'They'} played ${m.san}${best} · winning chances ${Math.round(m.before)}% → ${Math.round(m.after)}%`
}

/**
 * Where a game opens from the list: your first inaccuracy, error or blunder in the focused stage, else your first
 * at all (null without one). From the row alone, without replaying the game.
 */
export function openPly({ game, row }: AnalysedGame, focus: StageFocus): number | null {
  const marked = row.grades.flatMap((g, ply) => (moverAt(ply) === game.side && isMarked(g) ? [ply] : []))
  return marked.find((ply) => focusOf(stageOf(row.stages, ply)) === focus) ?? marked[0] ?? null
}

/** The next (1) or previous (−1) graded move from `ply` (from nothing: the first); null past the ends. */
export function stepDot(dots: DrillMove[], ply: number | null, dir: 1 | -1): number | null {
  if (ply === null) return dots[0]?.ply ?? null
  const next = dir === 1 ? dots.find((m) => m.ply > ply) : dots.findLast((m) => m.ply < ply)
  return next?.ply ?? null
}

export const SITE_LABEL: Record<GameSource, string> = { lichess: 'Lichess', chesscom: 'Chess.com', bot: 'Bot' }

/** "8 Nov" (local), with the year when it isn't `now`'s. */
export function gameDate(ms: number, now: number): string {
  const d = new Date(ms)
  const year = d.getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric'
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year })
}

/** The game on its site: Lichess by its id, Chess.com by the number in ours; bot games have no page. */
export function gameUrl(id: string, game: Pick<GameSummary, 'source'>): string | null {
  if (game.source === 'lichess') return `https://lichess.org/${id}`
  if (game.source === 'chesscom') return `https://www.chess.com/game/live/${id.replace(/^chesscom-/, '')}`
  return null
}

function bands(bounds: AnalysedGame['row']['stages']): { stage: StageName; start: number; end: number }[] {
  return STAGES.map((stage) => {
    const [start, end] = stageRange(bounds, stage)
    return { stage, start, end }
  }).filter((b) => b.end > b.start)
}
