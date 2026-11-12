import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { sanToUci } from '../games/lichess'
import type { GameSummary } from '../progress/progress'
import { LICHESS_GAMES } from './__fixtures__/lichessGames'
import { openingLabel, stageRows } from './aggregate'
import { gameDate } from './oneGame'
import type { AnalysedGame, StageRow } from './aggregate'
import type { Grade } from './grades'
import type { AnalysisRow } from './queue'
import { analysisRow } from './queue'
import { blunderMeta, blunders, errorsByMove, evalScale, stageNumbers } from './laterStages'
import { winPercent } from './winning'
import { winChanceDrop } from './derive'

const NOW = Date.UTC(2026, 10, 10)
const DAY = 86_400_000
const MOVES = sanToUci(LICHESS_GAMES[0].san.split(' ')) // 91 plies: book 8, middlegame from 24, endgame from 74

interface Spec {
  id: string
  side?: GameSummary['side']
  daysAgo?: number
  plies?: number
  /** Your graded mistakes: ply → [grade, your eval after it in pawns]. Every other position is level. */
  marks?: Record<number, [Grade, number]>
}

/**
 * A game of the fixture's real moves (so SANs and positions are real), its stages by the real derivation, with the
 * grades and evals scripted outright: the eval is level until a marked move, then sits at its value.
 */
function game({ id, side = 'white', daysAgo = 1, plies = MOVES.length, marks = {} }: Spec): AnalysedGame {
  const moves = MOVES.slice(0, plies)
  const summary = {
    source: 'lichess',
    playedAt: NOW - daysAgo * DAY,
    openingId: 'queens-gambit',
    side,
    bandId: '1400-1600',
    result: 'loss',
    inBookPlies: 8,
    leftFirst: 'you',
    atKey: null,
    atPly: null,
    playedSan: null,
    taughtSan: null,
    nodeId: null,
    needed: [],
    moves,
    speed: 'blitz',
  } as GameSummary
  const base = analysisRow(id, summary, [...moves.map(() => ({ cp: 0 })), { cp: 0 }], [...moves, null], NOW)
  const sign = side === 'white' ? 1 : -1
  const evals: AnalysisRow['evals'] = []
  let pawns = 0
  for (let pos = 0; pos <= plies; pos++) {
    if (marks[pos - 1]) pawns = marks[pos - 1][1]
    evals.push({ cp: Math.round(sign * pawns * 100) })
  }
  const grades: Grade[] = moves.map((_, ply) => marks[ply]?.[0] ?? 'best')
  const best = [...moves.map((uci, ply) => (marks[ply] ? otherMove(moves, ply) : uci)), null]
  return { id, game: summary, row: { ...base, evals, best, grades } }
}

/** A legal move at `ply` other than the one played. */
function otherMove(moves: string[], ply: number): string {
  const chess = new Chess()
  for (const uci of moves.slice(0, ply)) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  return chess
    .moves({ verbose: true })
    .map((m) => m.from + m.to + (m.promotion ?? ''))
    .find((uci) => uci !== moves[ply])!
}

describe('blunders', () => {
  // White moves on even plies: 30, 40 and 50 are White's middlegame moves, 80 an endgame one.
  const a = game({ id: 'a', daysAgo: 1, marks: { 30: ['blunder', -2], 50: ['blunder', -6] } })
  const b = game({ id: 'b', daysAgo: 2, marks: { 40: ['blunder', -4], 80: ['blunder', -8] } })
  const c = game({ id: 'c', daysAgo: 3, marks: { 30: ['error', -9] } }) // an error, however costly, isn't a blunder

  it('lists your blunders of the stage, the biggest drop in winning chances first', () => {
    const list = blunders([a, b, c], 'middlegame')
    expect(list.map((x) => [x.id, x.move.ply])).toEqual([
      ['b', 40], // 0 → −4
      ['a', 50], // −2 → −6
      ['a', 30], // 0 → −2
    ])
    expect(blunders([a, b, c], 'endgame').map((x) => [x.id, x.move.ply])).toEqual([['b', 80]])
  })

  it('ranks by the drop each card shows, the winning chances as the dialog has them', () => {
    // +20 → +6 pawns gives away more raw winning chances than 0 → −0.9, but above the shown chances' ±10-pawn
    // ceiling it reads smaller (about 7% against 8%).
    const won = game({ id: 'w', marks: { 28: ['best', 20], 30: ['blunder', 6] } })
    const level = game({ id: 'l', daysAgo: 5, marks: { 30: ['blunder', -0.9] } })
    const [first, second] = blunders([won, level], 'middlegame')
    expect([first.id, second.id]).toEqual(['l', 'w'])
    expect(first.move.before - first.move.after).toBeGreaterThan(second.move.before - second.move.after)
    expect(winChanceDrop(won.row.evals, 30, 'white'), 'the raw drop says the other').toBeGreaterThan(winChanceDrop(level.row.evals, 30, 'white'))
  })

  it('keeps the top four', () => {
    const many = ['p', 'q', 'r', 's', 't'].map((id, i) => game({ id, marks: { 30: ['blunder', -1 - i] } }))
    expect(blunders(many, 'middlegame').map((x) => x.id)).toEqual(['t', 's', 'r', 'q'])
  })

  it('ignores the opponent’s blunders', () => {
    const theirs = game({ id: 'd', marks: { 31: ['blunder', 5] } }) // ply 31 is Black's; you are White
    expect(blunders([theirs], 'middlegame')).toEqual([])
  })

  it('gives each its position, the move played and the best one, and your winning chances before and after', () => {
    const [top] = blunders([a], 'middlegame')
    const chess = new Chess()
    for (const uci of MOVES.slice(0, 50)) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    const fen = chess.fen()
    const best = otherMove(MOVES, 50)
    const bestBoard = new Chess(fen)
    const bestSan = bestBoard.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] }).san
    const san = chess.move({ from: MOVES[50].slice(0, 2), to: MOVES[50].slice(2, 4), promotion: MOVES[50][4] }).san
    expect(top.move).toMatchObject({ ply: 50, fenBefore: fen, uci: MOVES[50], san, label: `26.${san}`, bestUci: best, bestSan })
    expect(top).toMatchObject({ id: 'a', bestLabel: `26.${bestSan}`, fenPlayed: chess.fen(), fenBest: bestBoard.fen() })
    expect(top.move.before).toBeCloseTo(winPercent({ cp: -200 }, 'white'))
    expect(top.move.after).toBeCloseTo(winPercent({ cp: -600 }, 'white'))
    expect(top.game).toBe(a)
  })

  it('reads from Black’s side for a game as Black', () => {
    const black = game({ id: 'e', side: 'black', marks: { 31: ['blunder', -3] } })
    const [top] = blunders([black], 'middlegame')
    expect(top.move).toMatchObject({ ply: 31, label: expect.stringMatching(/^16…/) })
    expect(top.move.before).toBeCloseTo(50)
    expect(top.move.after).toBeCloseTo(winPercent({ cp: 300 }, 'black'))
  })

  it('names it: date, opening as side, the drop', () => {
    const [top] = blunders([a], 'middlegame')
    expect(blunderMeta(top, NOW)).toBe(`${gameDate(a.game.playedAt, NOW)} · ${openingLabel('queens-gambit')} · winning chances −${Math.round(top.move.before - top.move.after)}%`)
  })
})

describe('errorsByMove', () => {
  it('bins your moves by move number, 1–5 to 56+, with your errors and blunders and each bin’s stage mix', () => {
    const g = game({ id: 'a', marks: { 2: ['error', -1], 30: ['blunder', -4], 31: ['blunder', 0], 80: ['error', -5], 82: ['inaccuracy', -5.5] } })
    const bins = errorsByMove([g])
    expect(bins.map((b) => b.from)).toEqual([1, 6, 11, 16, 21, 26, 31, 36, 41, 46, 51, 56])
    expect(bins.map((b) => b.to)).toEqual([5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, null])
    // White's moves: plies 0, 2, … 90 → moves 1–46. Moves 1–5: plies 0–8, five of them; ply 2 an error.
    expect(bins[0]).toMatchObject({ moves: 5, errors: 1, blunders: 0, mix: { book: 4, afterBook: 1, middlegame: 0, endgame: 0 } })
    // Move 16 is ply 30, the blunder (Black's ply 31 isn't yours).
    expect(bins[3]).toMatchObject({ moves: 5, errors: 0, blunders: 1, mix: { book: 0, afterBook: 0, middlegame: 5, endgame: 0 } })
    // Moves 41–45: plies 80–88, an error and an inaccuracy (not counted).
    expect(bins[8]).toMatchObject({ moves: 5, errors: 1, blunders: 0 })
    expect(bins[9]).toMatchObject({ moves: 1, mix: { book: 0, afterBook: 0, middlegame: 0, endgame: 1 } })
    expect(bins[11].moves).toBe(0)
  })

  it('rates a bin per 100 of your moves from 10 moves; under that, no rate', () => {
    const two = [game({ id: 'a', marks: { 30: ['blunder', -4] } }), game({ id: 'b', marks: { 32: ['error', -2] } })]
    const bins = errorsByMove(two)
    expect(bins[3]).toMatchObject({ moves: 10, per100: { errors: 10, blunders: 10 } })
    expect(errorsByMove([two[0]])[3].per100).toBeNull()
    expect(bins[11].per100).toBeNull()
  })

  it('puts move 56 onwards in the last bin', () => {
    const long = game({ id: 'a', plies: 91 })
    const moves = [...MOVES, ...MOVES].slice(0, 140) // not legal, but only the ply count and grades matter here
    const g: AnalysedGame = { ...long, game: { ...long.game, moves }, row: { ...long.row, grades: moves.map(() => 'good'), stages: { book: 8, middlegame: 24, endgame: 74, plies: 140 } } }
    const bins = errorsByMove([g])
    expect(bins[11].moves).toBe(70 - 55) // White's moves 56–70
    expect(bins.reduce((s, b) => s + b.moves, 0)).toBe(70)
  })
})

describe('stageNumbers', () => {
  const row = (over: Partial<StageRow>): StageRow => ({
    stage: 'middlegame',
    games: 7,
    enough: true,
    avgPlies: 40,
    accuracy: 84.4,
    evalChange: -0.31,
    per100: { inaccuracies: 5, errors: 2.5, blunders: 1.25 },
    ...over,
  })

  it('accuracy, eval change a game, errors + blunders per 100 moves, games reached', () => {
    expect(stageNumbers(row({}))).toEqual({ accuracy: '84%', evalChange: '−0.3', errors: '3.8', games: '7' })
  })

  it('dashes without enough games', () => {
    expect(stageNumbers(row({ enough: false, games: 3, accuracy: null, evalChange: null, per100: null }))).toEqual({ accuracy: '–', evalChange: '–', errors: '–', games: '3' })
  })

  it('reads off the aggregation’s rows', () => {
    const games = ['a', 'b', 'c', 'd', 'e'].map((id) => game({ id, marks: { 30: ['blunder', -4] } }))
    const mid = stageRows(games)[2]
    expect(stageNumbers(mid).games).toBe('5')
    expect(stageNumbers(mid).errors).toBe(((mid.per100!.errors + mid.per100!.blunders) as number).toFixed(1))
  })
})

describe('evalScale', () => {
  const rows = (values: (number | null)[]) => values.map((evalChange, i) => ({ stage: (['book', 'afterBook', 'middlegame', 'endgame'] as const)[i], evalChange }))
  it('the largest change either way, rounded up to the half pawn, at least half a pawn', () => {
    expect(evalScale(rows([0, -0.4, 0.3, 0.1]))).toBe(0.5)
    expect(evalScale(rows([0, -1.2, null, 0.6]))).toBe(1.5)
    expect(evalScale(rows([null, null, null, null]))).toBe(0.5)
  })
})
