import { DEFAULT_POSITION } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { parseTypedMove } from './typedMove'

describe('parseTypedMove', () => {
  it('reads a pawn move in SAN', () => {
    expect(parseTypedMove(DEFAULT_POSITION, 'e4')).toEqual({ uci: 'e2e4' })
  })

  it('reads a piece move, its letter in either case', () => {
    expect(parseTypedMove(DEFAULT_POSITION, 'Nf3')).toEqual({ uci: 'g1f3' })
    expect(parseTypedMove(DEFAULT_POSITION, 'nf3')).toEqual({ uci: 'g1f3' })
  })

  it('reads a pawn’s capture', () => {
    // 1.e4 d5: exd5.
    expect(parseTypedMove('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2', 'exd5')).toEqual({ uci: 'e4d5' })
  })

  it('reads "bxc3" as the b-pawn’s capture and "Bxc3" as the bishop’s when both can take', () => {
    const both = '6k1/8/8/8/8/2n5/1P1B4/6K1 w - - 0 1' // a pawn on b2 and a bishop on d2, a knight on c3
    expect(parseTypedMove(both, 'bxc3')).toEqual({ uci: 'b2c3' })
    expect(parseTypedMove(both, 'Bxc3')).toEqual({ uci: 'd2c3' })
  })

  it('reads "bxc3" as the bishop’s capture when no pawn can make it, but never "Bxc3" as a pawn’s', () => {
    expect(parseTypedMove('6k1/8/8/8/8/2n5/3B4/6K1 w - - 0 1', 'bxc3')).toEqual({ uci: 'd2c3' })
    expect(parseTypedMove('6k1/8/8/8/8/2n5/1P6/6K1 w - - 0 1', 'Bxc3')).toEqual({ error: 'illegal' })
  })

  it('reads castling with letters O or zeros', () => {
    // The Italian after 4…Nf6: White may castle short.
    const italian = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4'
    expect(parseTypedMove(italian, 'O-O')).toEqual({ uci: 'e1g1' })
    expect(parseTypedMove(italian, '0-0')).toEqual({ uci: 'e1g1' })
    expect(parseTypedMove(italian, 'O-O-O')).toEqual({ error: 'illegal' })
    const both = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'
    expect(parseTypedMove(both, 'O-O-O')).toEqual({ uci: 'e1c1' })
    expect(parseTypedMove(both, '0-0-0')).toEqual({ uci: 'e1c1' })
  })

  it('reads a promotion by "=Q" or a trailing letter; with no piece named it is ambiguous', () => {
    const promote = '8/4P3/8/8/8/8/k7/4K3 w - - 0 1'
    expect(parseTypedMove(promote, 'e8=Q')).toEqual({ uci: 'e7e8q' })
    expect(parseTypedMove(promote, 'e8N')).toEqual({ uci: 'e7e8n' })
    expect(parseTypedMove(promote, 'e8=r')).toEqual({ uci: 'e7e8r' })
    expect(parseTypedMove(promote, 'e8')).toEqual({ error: 'ambiguous' })
  })

  it('reads UCI, a promotion with its letter', () => {
    expect(parseTypedMove(DEFAULT_POSITION, 'e2e4')).toEqual({ uci: 'e2e4' })
    expect(parseTypedMove(DEFAULT_POSITION, 'g1f3')).toEqual({ uci: 'g1f3' })
    expect(parseTypedMove('8/4P3/8/8/8/8/k7/4K3 w - - 0 1', 'e7e8q')).toEqual({ uci: 'e7e8q' })
    expect(parseTypedMove(DEFAULT_POSITION, 'e2e5')).toEqual({ error: 'illegal' })
  })

  it('reads a check or a comment mark at the end as nothing', () => {
    // 1.e4 f6: Qh5+.
    const fen = 'rnbqkbnr/ppppp1pp/5p2/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
    expect(parseTypedMove(fen, 'Qh5+')).toEqual({ uci: 'd1h5' })
    expect(parseTypedMove(fen, 'qh5+!?')).toEqual({ uci: 'd1h5' })
    expect(parseTypedMove(fen, 'Qh5#')).toEqual({ uci: 'd1h5' })
  })

  it('says an illegal move is illegal', () => {
    expect(parseTypedMove(DEFAULT_POSITION, 'e5')).toEqual({ error: 'illegal' })
    expect(parseTypedMove(DEFAULT_POSITION, 'Nf6')).toEqual({ error: 'illegal' })
    expect(parseTypedMove(DEFAULT_POSITION, 'hello')).toEqual({ error: 'illegal' })
  })

  it('says "Nd2" is ambiguous when both knights can go there, and reads "Nbd2" and "Nfd2"', () => {
    // 1.d4 d5 2.Nf3 Nf6: the knights on b1 and f3 can both go to d2.
    const fen = 'rnbqkb1r/ppp1pppp/5n2/3p4/3P4/5N2/PPP1PPPP/RNBQKB1R w KQkq - 2 3'
    expect(parseTypedMove(fen, 'Nd2')).toEqual({ error: 'ambiguous' })
    expect(parseTypedMove(fen, 'Nbd2')).toEqual({ uci: 'b1d2' })
    expect(parseTypedMove(fen, 'nfd2')).toEqual({ uci: 'f3d2' })
  })

  it('says nothing typed is empty', () => {
    expect(parseTypedMove(DEFAULT_POSITION, '')).toEqual({ error: 'empty' })
    expect(parseTypedMove(DEFAULT_POSITION, '   ')).toEqual({ error: 'empty' })
  })
})
