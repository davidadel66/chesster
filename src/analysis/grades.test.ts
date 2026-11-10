import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import type { Evaluation } from '../tree/types'
import { LICHESS_GAMES } from './__fixtures__/lichessGames'
import { gradeMove } from './grades'

const PLAYED = 'g1f3'
const BEST = 'd2d4'
const white = (before: Evaluation, after: Evaluation) => gradeMove(before, after, 'white', PLAYED, BEST)
const black = (before: Evaluation, after: Evaluation) => gradeMove(before, after, 'black', PLAYED, BEST)

describe('grades by the drop in winning chances (−1..1)', () => {
  it('0.1 is an inaccuracy, 0.2 an error, 0.3 a blunder', () => {
    expect(white({ cp: 0 }, { cp: -54 })).toBe('good') // 0.0991
    expect(white({ cp: 0 }, { cp: -55 })).toBe('inaccuracy') // 0.1009
    expect(white({ cp: 0 }, { cp: -110 })).toBe('inaccuracy') // 0.1998
    expect(white({ cp: 0 }, { cp: -111 })).toBe('error') // 0.2016
    expect(white({ cp: 0 }, { cp: -168 })).toBe('error') // 0.2998
    expect(white({ cp: 0 }, { cp: -169 })).toBe('blunder') // 0.3015
  })

  it('are from the mover’s side', () => {
    expect(black({ cp: 0 }, { cp: 169 })).toBe('blunder')
    expect(black({ cp: 0 }, { cp: -169 })).toBe('good')
    expect(white({ cp: -300 }, { cp: 300 })).toBe('good')
  })

  it('are best when the move played is the engine’s best, else good', () => {
    expect(gradeMove({ cp: 20 }, { cp: 15 }, 'white', BEST, BEST)).toBe('best')
    expect(gradeMove({ cp: 20 }, { cp: 15 }, 'white', PLAYED, BEST)).toBe('good')
  })

  it('never grade the engine’s best move down, as Lichess gives no advice without a better line', () => {
    expect(gradeMove({ cp: 0 }, { cp: -300 }, 'white', BEST, BEST)).toBe('best')
    // https://lichess.org/HqjDTU4A, 28…e4: −1.11 → −0.24 is a 0.157 drop for Black, unjudged by Lichess
    expect(gradeMove({ cp: -111 }, { cp: -24 }, 'black', PLAYED, BEST)).toBe('inaccuracy')
    expect(gradeMove({ cp: -111 }, { cp: -24 }, 'black', BEST, BEST)).toBe('best')
  })
})

describe('grades by the mate rules', () => {
  it('letting the opponent force mate is a blunder, an error below −700, an inaccuracy below −999', () => {
    expect(white({ cp: 0 }, { mate: -3 })).toBe('blunder')
    expect(white({ cp: -700 }, { mate: -3 })).toBe('blunder')
    expect(white({ cp: -701 }, { mate: -3 })).toBe('error')
    expect(white({ cp: -999 }, { mate: -3 })).toBe('error')
    expect(white({ cp: -1000 }, { mate: -3 })).toBe('inaccuracy')
    expect(black({ cp: 0 }, { mate: 3 })).toBe('blunder') // White's mate, Black's loss
  })

  it('losing your own forced mate is a blunder, an error still above +700, an inaccuracy above +999', () => {
    expect(white({ mate: 2 }, { cp: 500 })).toBe('blunder')
    expect(white({ mate: 2 }, { cp: 700 })).toBe('blunder')
    expect(white({ mate: 2 }, { cp: 701 })).toBe('error')
    expect(white({ mate: 2 }, { cp: 999 })).toBe('error')
    expect(white({ mate: 2 }, { cp: 1000 })).toBe('inaccuracy')
    expect(white({ mate: 2 }, { mate: -4 })).toBe('blunder') // and walking into the opponent's
    expect(black({ mate: -2 }, { cp: -500 })).toBe('blunder')
  })

  it('a slower mate, a mate found, or the mate delivered is no grade', () => {
    expect(white({ mate: 2 }, { mate: 5 })).toBe('good')
    expect(white({ cp: 300 }, { mate: 4 })).toBe('good')
    expect(white({ mate: 1 }, { result: '1-0' })).toBe('good')
    expect(white({ mate: -2 }, { mate: -1 })).toBe('good')
  })
})

describe('grades of a real game', () => {
  it('match Lichess’s judgments at every ply (its Mistake is our error)', () => {
    const word = { Inaccuracy: 'inaccuracy', Mistake: 'error', Blunder: 'blunder' } as const
    for (const game of LICHESS_GAMES) {
      const chess = new Chess()
      const evals: Evaluation[] = [{ cp: 15 }, ...game.evals]
      game.san.split(' ').forEach((san, i) => {
        const move = chess.move(san)
        const played = move.from + move.to + (move.promotion ?? '')
        const advice = game.advice[i + 1]
        const side = i % 2 === 0 ? 'white' : 'black'
        // where Lichess gave no better move, the move played was its engine's choice
        const grade = gradeMove(evals[i], evals[i + 1], side, played, advice?.best ?? played)
        expect(grade, `${game.id} ply ${i + 1}`).toBe(advice ? word[advice.judgment] : 'best')
      })
    }
  })
})
