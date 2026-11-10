import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import type { Evaluation } from '../tree/types'
import { LICHESS_GAMES } from './__fixtures__/lichessGames'
import { deriveAnalysis, moveCost, winChanceDrop } from './derive'
import type { AnalysisInput } from './derive'

/** https://lichess.org/HqjDTU4A as an analysis input: its moves, Lichess's evals, its better moves. */
function lichessInput(over: Partial<AnalysisInput>): AnalysisInput {
  const game = LICHESS_GAMES[0]
  const chess = new Chess()
  const moves = game.san.split(' ').map((san) => {
    const m = chess.move(san)
    return m.from + m.to + (m.promotion ?? '')
  })
  const best = [...moves.map((uci, i) => game.advice[i + 1]?.best ?? uci), null]
  return { moves, evals: [{ cp: 15 }, ...game.evals], best, bookPlies: 8, side: 'white', result: 'win', ...over }
}

const ITALIAN = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6']
const short = (evals: number[], over: Partial<AnalysisInput> = {}): AnalysisInput => ({
  moves: ITALIAN,
  evals: evals.map((cp): Evaluation => ({ cp })),
  best: [...ITALIAN.map(() => 'a2a3'), null], // never the move played: no move is best
  bookPlies: 2,
  side: 'white',
  result: 'loss',
  ...over,
})

describe('deriveAnalysis of a real game', () => {
  const white = deriveAnalysis(lichessInput({}))

  it('grades every move and splits the game where Lichess does, after the book', () => {
    expect(white.grades).toHaveLength(91)
    expect(white.grades[54]).toBe('blunder') // 28.Nd2
    expect(white.stages).toEqual({ book: 8, middlegame: 24, endgame: 74, plies: 91 })
  })

  it('has both sides’ game accuracy as Lichess has it (84 and 79)', () => {
    expect(Math.round(white.summary.accuracy.white!)).toBe(84)
    expect(Math.round(white.summary.accuracy.black!)).toBe(79)
  })

  it('totals your moves per stage: count, grades, eval change from your side', () => {
    const { book, afterBook, middlegame, endgame } = white.summary.stages
    expect([book.moves, afterBook.moves, middlegame.moves, endgame.moves]).toEqual([4, 8, 25, 9])
    expect(middlegame).toMatchObject({ inaccuracies: 2, errors: 1, blunders: 3 }) // Lichess: 2, 1, 3, all there
    expect(afterBook).toMatchObject({ inaccuracies: 0, errors: 0, blunders: 0 })
    expect(book.evalChange).toBeCloseTo(0.57, 6) // +0.15 → +0.72
    expect(afterBook.evalChange).toBeCloseTo(0.91, 6) // → +1.63
    expect(middlegame.evalChange).toBeCloseTo(4.1, 6) // → +5.73
    expect(endgame.evalChange).toBeCloseTo(0.27, 6) // → +11.23, clamped to +6
    for (const s of [book, afterBook, middlegame, endgame]) expect(s.accuracy).toBeGreaterThan(0)
  })

  it('reads the same game from Black’s side, with its turning point', () => {
    const black = deriveAnalysis(lichessInput({ side: 'black', result: 'loss' }))
    expect(black.summary.stages.middlegame).toMatchObject({ moves: 25, inaccuracies: 6, errors: 0, blunders: 3 })
    expect(black.summary.stages.middlegame.evalChange).toBeCloseTo(-4.1, 6)
    // 35…Qxf2 (ply 70, 0-based 69) gave away the most: +0.10 → +5.51
    expect(black.summary.turningPoint).toEqual({ ply: 69, stage: 'middlegame' })
    expect(white.summary.turningPoint).toBeNull() // White won
  })

  it('has your accuracy after the book, over After book, Middlegame and Endgame together', () => {
    const { accuracyAfterBook, stages } = white.summary
    const parts = [stages.afterBook.accuracy!, stages.middlegame.accuracy!, stages.endgame.accuracy!]
    expect(accuracyAfterBook).toBeGreaterThan(Math.min(...parts))
    expect(accuracyAfterBook).toBeLessThan(Math.max(...parts))
    expect(deriveAnalysis(lichessInput({ bookPlies: 0 })).summary.accuracyAfterBook).toBeCloseTo(white.summary.accuracy.white!, 9)
  })
})

describe('deriveAnalysis', () => {
  it('gives no accuracy to a stage without your moves, and every stage its totals', () => {
    const { summary, stages } = deriveAnalysis(short([20, 20, 20, 20, 20, 20, 20]))
    expect(stages).toEqual({ book: 2, middlegame: 6, endgame: 6, plies: 6 })
    expect(summary.stages.middlegame).toEqual({ moves: 0, accuracy: null, evalChange: 0, inaccuracies: 0, errors: 0, blunders: 0 })
    expect(summary.stages.afterBook).toMatchObject({ moves: 2, accuracy: 100, evalChange: 0 })
  })

  it('takes the turning point from your errors and blunders only, in games you didn’t win', () => {
    // 2.Nf3 (ply 2) costs 0.2 winning chances (error); 3.Bc4 (ply 4) only an inaccuracy
    const evals = [0, 0, 0, -111, -111, -170, -170]
    expect(deriveAnalysis(short(evals)).grades).toEqual(['good', 'good', 'error', 'good', 'inaccuracy', 'good'])
    expect(deriveAnalysis(short(evals)).summary.turningPoint).toEqual({ ply: 2, stage: 'afterBook' })
    expect(deriveAnalysis(short(evals, { result: 'draw' })).summary.turningPoint).toEqual({ ply: 2, stage: 'afterBook' })
    expect(deriveAnalysis(short(evals, { result: 'win' })).summary.turningPoint).toBeNull()
    expect(deriveAnalysis(short([0, 0, 0, -60, -60, -60, -60])).summary.turningPoint).toBeNull() // an inaccuracy
    // the opponent's blunder is not yours
    expect(deriveAnalysis(short([0, 0, 0, 0, 300, 300, 300])).summary.turningPoint).toBeNull()
  })

  it('clamps eval change at ±6 pawns, from your side', () => {
    const evals = [0, 0, 0, 0, 0, 0, -900]
    expect(deriveAnalysis(short(evals)).summary.stages.afterBook.evalChange).toBe(-6)
    expect(deriveAnalysis(short(evals, { side: 'black' })).summary.stages.afterBook.evalChange).toBe(6)
  })

  it('refuses evals or best moves that are not one per position', () => {
    expect(() => deriveAnalysis(short([0, 0, 0]))).toThrow()
    expect(() => deriveAnalysis({ ...short([0, 0, 0, 0, 0, 0, 0]), best: [null] })).toThrow()
  })
})

describe('move cost', () => {
  it('is your eval before minus after the move, in pawns clamped at ±6', () => {
    const evals: Evaluation[] = [{ cp: 50 }, { cp: -100 }, { cp: -800 }, { mate: 3 }]
    expect(moveCost(evals, 0, 'white')).toBeCloseTo(1.5, 6)
    expect(moveCost(evals, 1, 'black')).toBeCloseTo(-5, 6) // Black gained: −1 → +6 (clamped)
    expect(moveCost(evals, 2, 'white')).toBe(-12) // −6 → +6
  })
})

describe('the winning-chance drop the turning point ranks by', () => {
  it('is on the raw cp, as the grades measure it, with a forced mate as ±1', () => {
    expect(winChanceDrop([{ cp: 0 }, { cp: -111 }], 0, 'white')).toBeCloseTo(0.20156, 4)
    expect(winChanceDrop([{ cp: 1500 }, { cp: 1100 }], 0, 'white')).toBeCloseTo(0.0263, 3) // not 0, as both clamp to +1000
    expect(winChanceDrop([{ mate: 2 }, { cp: 800 }], 0, 'white')).toBeCloseTo(0.1001, 3)
    expect(winChanceDrop([{ cp: 0 }, { mate: 3 }], 0, 'black')).toBe(1)
  })
})
