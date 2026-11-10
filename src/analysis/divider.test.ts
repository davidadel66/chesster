import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { LICHESS_GAMES } from './__fixtures__/lichessGames'
import { divide } from './divider'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const fen = (placement: string) => `${placement} w - - 0 1`

/** The FENs after 0, 1, …, n plies of a SAN move list. */
function fensOf(san: string): string[] {
  const chess = new Chess()
  const fens = [chess.fen()]
  for (const move of san.split(' ')) {
    chess.move(move)
    fens.push(chess.fen())
  }
  return fens
}

describe('the Divider', () => {
  it('finds no middlegame while every trigger stays off', () => {
    expect(divide([START, START])).toEqual({ middle: null, end: null })
  })

  it('starts the middlegame at 10 pieces other than kings and pawns, not 11', () => {
    const eleven = fen('rnbqkbn1/pppppppp/8/8/8/8/PPPPPPPP/RNBQKB2')
    const ten = fen('rnbqkb2/pppppppp/8/8/8/8/PPPPPPPP/RNBQKB2')
    expect(divide([START, eleven, START])).toEqual({ middle: null, end: null })
    expect(divide([START, eleven, ten])).toEqual({ middle: 2, end: null })
  })

  it('starts the middlegame when either back rank has fewer than 4 pieces', () => {
    const whiteFour = fen('rnbqkbnr/pppppppp/8/8/2BN1N2/8/PPPPPPPP/R2QK2R')
    const whiteThree = fen('rnbqkbnr/pppppppp/8/8/2BN1N2/3Q4/PPPPPPPP/R3K2R')
    const blackThree = fen('r3k2r/pppppppp/2bn1n2/3q4/8/8/PPPPPPPP/RNBQKBNR')
    expect(divide([START, whiteFour])).toEqual({ middle: null, end: null })
    expect(divide([START, whiteFour, whiteThree])).toEqual({ middle: 2, end: null })
    expect(divide([START, blackThree])).toEqual({ middle: 1, end: null })
  })

  it('starts the middlegame when the armies are mixed (mixedness over 150)', () => {
    const mixed133 = fen('rnbqkbnr/8/8/pPpPpPpP/PpPpPpPp/8/8/RNBQKBNR')
    const mixed182 = fen('rnbqkbnr/8/PpPpPpPp/8/8/pPpPpPpP/8/RNBQKBNR')
    expect(divide([START, mixed133])).toEqual({ middle: null, end: null })
    expect(divide([START, mixed133, mixed182])).toEqual({ middle: 2, end: null })
  })

  it('starts the endgame at 6 pieces other than kings and pawns, once a middlegame was found', () => {
    const middle = fen('rnbqkb2/pppppppp/8/8/8/8/PPPPPPPP/RNBQKB2') // 10
    const seven = fen('rnbqk3/pppppppp/8/8/8/8/PPPPPPPP/RNB1K3') // 7
    const six = fen('rnb1k3/pppppppp/8/8/8/8/PPPPPPPP/RNB1K3') // 6
    expect(divide([START, middle, seven])).toEqual({ middle: 1, end: null })
    expect(divide([START, middle, seven, six])).toEqual({ middle: 1, end: 3 })
  })

  it('drops a middlegame that does not start before the endgame', () => {
    const six = fen('rnb1k3/pppppppp/8/8/8/8/PPPPPPPP/RNB1K3')
    expect(divide([START, six])).toEqual({ middle: null, end: 1 })
  })

  it('divides real games as Lichess did', () => {
    // https://lichess.org/HqjDTU4A: middlegame 24, endgame 74; https://lichess.org/kAdOQKeh: 14, 35
    for (const game of LICHESS_GAMES) {
      expect(divide(fensOf(game.san)), game.id).toEqual(game.division)
    }
  })
})
