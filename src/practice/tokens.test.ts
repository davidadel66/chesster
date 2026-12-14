import { describe, expect, it } from 'vitest'
import { splitMoves } from './tokens'

describe('splitMoves: the tokens a name or cue never breaks inside', () => {
  it('a name with one move: the move is its own token', () => {
    expect(splitMoves('Fried Liver Attack · 7…Ke6')).toEqual([
      { text: 'Fried Liver Attack · ', token: null },
      { text: '7…Ke6', token: 'move' },
    ])
  })

  it('a name with two moves, and a punish’s mistake with its "?"', () => {
    expect(splitMoves('Two Knights Defense · 5…Nxd5 · 7…Ke6')).toEqual([
      { text: 'Two Knights Defense · ', token: null },
      { text: '5…Nxd5', token: 'move' },
      { text: ' · ', token: null },
      { text: '7…Ke6', token: 'move' },
    ])
    expect(splitMoves('Two Knights Defense · 4…Bc5?').at(-1)).toEqual({ text: '4…Bc5?', token: 'move' })
  })

  it('a name with no move is one part; an empty text none', () => {
    expect(splitMoves('Two Knights Defense')).toEqual([{ text: 'Two Knights Defense', token: null }])
    expect(splitMoves('')).toEqual([])
  })

  it('a move alone: "1.e4", "3.Bc4", "7…Ke6", castling', () => {
    expect(splitMoves('1.e4')).toEqual([{ text: '1.e4', token: 'move' }])
    expect(splitMoves('3.Bc4')).toEqual([{ text: '3.Bc4', token: 'move' }])
    expect(splitMoves('7…Ke6')).toEqual([{ text: '7…Ke6', token: 'move' }])
    expect(splitMoves('Line · 8.O-O-O')).toEqual([
      { text: 'Line · ', token: null },
      { text: '8.O-O-O', token: 'move' },
    ])
  })
  it('a hyphenated word is a token too ("c-file", "d-pawn", "Caro-Kann"), the text around it unchanged', () => {
    expect(splitMoves('open the c-file')).toEqual([
      { text: 'open the ', token: null },
      { text: 'c-file', token: 'word' },
    ])
    expect(splitMoves('hit the e-pawn’s base, hard-to-guard')).toEqual([
      { text: 'hit the ', token: null },
      { text: 'e-pawn', token: 'word' },
      { text: '’s base, ', token: null },
      { text: 'hard-to-guard', token: 'word' },
    ])
    expect(splitMoves('Caro-Kann Defense · 3…Bf5')).toEqual([
      { text: 'Caro-Kann', token: 'word' },
      { text: ' Defense · ', token: null },
      { text: '3…Bf5', token: 'move' },
    ])
  })
})
