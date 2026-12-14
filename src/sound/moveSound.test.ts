import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { moveSound, plySound, stepSound } from './moveSound'

// ui-ux ticket 13 (ADR 0016): which sound a ply makes, and when a change of the moves is one ply.

/** The move `san` played from `fen`, as chess.js reports it. */
const played = (fen: string, san: string) => new Chess(fen).move(san)

const START = new Chess().fen()

describe('moveSound', () => {
  it('a quiet move knocks', () => {
    expect(moveSound(played(START, 'e4'))).toBe('move')
    expect(moveSound(played(START, 'Nf3'))).toBe('move')
  })

  it('a capture, en passant included, is a capture', () => {
    const scandinavian = new Chess()
    scandinavian.move('e4')
    scandinavian.move('d5')
    expect(moveSound(played(scandinavian.fen(), 'exd5'))).toBe('capture')
    // 1.e4 d5 2.e5 f5: exf6 en passant.
    expect(moveSound(played('rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3', 'exf6'))).toBe('capture')
  })

  it('both castlings are a castle', () => {
    const both = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1'
    expect(moveSound(played(both, 'O-O'))).toBe('castle')
    expect(moveSound(played(both, 'O-O-O'))).toBe('castle')
  })

  it('a check or a mate is a check, before the capture it may also be', () => {
    // Bxf7+ takes a pawn and checks: the check wins.
    expect(moveSound(played('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', 'Bxf7+'))).toBe('check')
    // Scholar's mate: 4.Qxf7#.
    expect(moveSound(played('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', 'Qxf7#'))).toBe('check')
  })

  it('a promotion is a promote, unless it gives check', () => {
    expect(moveSound(played('8/4P3/8/8/8/8/k7/4K3 w - - 0 1', 'e8=Q'))).toBe('promote')
    expect(moveSound(played('3r4/4P3/8/8/8/8/k7/4K3 w - - 0 1', 'exd8=Q'))).toBe('promote')
    expect(moveSound(played('8/4P3/8/8/k7/8/8/4K3 w - - 0 1', 'e8=Q+'))).toBe('check')
  })
})

describe('plySound', () => {
  it('a castle knocks twice, 90 ms apart', () => {
    const castle = played('r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', 'O-O')
    expect(plySound(castle)).toEqual([
      { name: 'move', atMs: 0 },
      { name: 'move', atMs: 90 },
    ])
  })

  it('a promotion has no sound of its own: it knocks as the capture or the move it is', () => {
    expect(plySound(played('8/4P3/8/8/8/8/k7/4K3 w - - 0 1', 'e8=Q'))).toEqual([{ name: 'move', atMs: 0 }])
    expect(plySound(played('3r4/4P3/8/8/8/8/k7/4K3 w - - 0 1', 'exd8=Q'))).toEqual([{ name: 'capture', atMs: 0 }])
  })

  it('a check, a capture and a move each knock once with their own sound', () => {
    expect(plySound(played(START, 'e4'))).toEqual([{ name: 'move', atMs: 0 }])
    expect(plySound(played('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', 'Bxf7+'))).toEqual([{ name: 'check', atMs: 0 }])
  })
})

describe('stepSound', () => {
  const line = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'f3g5', 'd7d5', 'e4d5']

  it('the one ply added sounds as itself', () => {
    expect(stepSound([], ['e2e4'])).toEqual([{ name: 'move', atMs: 0 }])
    expect(stepSound(line.slice(0, 4), line.slice(0, 5))).toEqual([{ name: 'move', atMs: 0 }])
    expect(stepSound(line.slice(0, 8), line)).toEqual([{ name: 'capture', atMs: 0 }])
  })

  it('nothing on mount (no change), on a back step, on a jump of two plies or more, or on another line', () => {
    expect(stepSound(line, line)).toBeNull()
    expect(stepSound(line, line.slice(0, 8))).toBeNull()
    expect(stepSound(line.slice(0, 3), line.slice(0, 5))).toBeNull()
    expect(stepSound([], line)).toBeNull()
    // Same length plus one, but not the same line: the Two Knights' 4.Ng5 against the Giuoco's 4.c3.
    expect(stepSound(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5'], ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'f3g5'])).toBeNull()
  })

  it('a ply that cannot be played makes no sound (and throws nothing)', () => {
    expect(stepSound(['e2e4'], ['e2e4', 'e2e4'])).toBeNull()
  })
})
