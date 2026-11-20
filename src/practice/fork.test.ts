import { describe, expect, it } from 'vitest'
import { cellOf, forkOf, earlierLabelSquare } from './fork'

// The Italian's trunk and three of its lines, as standard UCI from the start position.
const TRUNK = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4']
const GIUOCO = [...TRUNK, 'f8c5', 'c2c3', 'g8f6', 'd2d4']
const HUNGARIAN = [...TRUNK, 'f8e7', 'd2d4']
const FRIED = [...TRUNK, 'g8f6', 'f3g5', 'd7d5', 'e4d5', 'c6d5', 'g5f7']
const TRAXLER = [...TRUNK, 'g8f6', 'f3g5', 'f8c5', 'c4f7']

describe('forkOf', () => {
  it('is null for the first line of a session', () => {
    expect(forkOf([], GIUOCO)).toBeNull()
  })

  it('forks where the next line leaves the one completed', () => {
    expect(forkOf([GIUOCO], FRIED)).toEqual({ of: 0, ply: 5, reply: 'g8f6', earlier: 'f8c5' })
  })

  it('on equal prefixes compares with the later line', () => {
    expect(forkOf([GIUOCO, HUNGARIAN], FRIED)).toEqual({ of: 1, ply: 5, reply: 'g8f6', earlier: 'f8e7' })
  })

  it('prefers a longer prefix earlier in the session to the previous line', () => {
    expect(forkOf([FRIED, GIUOCO], TRAXLER)).toEqual({ of: 0, ply: 7, reply: 'f8c5', earlier: 'd7d5' })
  })

  it('is null when the most similar line is the same line (a line back after a slip)', () => {
    expect(forkOf([TRAXLER, GIUOCO, FRIED], TRAXLER)).toBeNull()
  })

  it('compares only with the lines it is given: a skipped line is left out by the caller', () => {
    // FRIED was skipped, so it is not among the completed lines: the Traxler forks from the Giuoco at ply 5.
    expect(forkOf([GIUOCO], TRAXLER)).toEqual({ of: 0, ply: 5, reply: 'g8f6', earlier: 'f8c5' })
  })

  it('goes by moves, not positions: a transposition forks where the moves first differ', () => {
    // 1.d4 d5 2.c4 e6 3.Nc3 Nf6 and 1.d4 d5 2.c4 Nf6 3.Nc3 e6 reach one position; the moves differ at ply 3.
    const a = ['d2d4', 'd7d5', 'c2c4', 'e7e6', 'b1c3', 'g8f6', 'c1g5']
    const b = ['d2d4', 'd7d5', 'c2c4', 'g8f6', 'b1c3', 'e7e6', 'c1g5', 'f8e7']
    expect(forkOf([a], b)).toEqual({ of: 0, ply: 3, reply: 'g8f6', earlier: 'e7e6' })
  })

  it('is null when one line only continues the other', () => {
    expect(forkOf([TRUNK], GIUOCO)).toBeNull()
  })
})

describe('where the fork is drawn', () => {
  it('places a square by the board’s orientation', () => {
    expect(cellOf('a8', 'white')).toEqual({ col: 0, row: 0 })
    expect(cellOf('d5', 'white')).toEqual({ col: 3, row: 3 })
    expect(cellOf('a8', 'black')).toEqual({ col: 7, row: 7 })
    expect(cellOf('d4', 'black')).toEqual({ col: 4, row: 3 })
  })

  it('labels each reply on its destination square', () => {
    expect(earlierLabelSquare('f8c5', 'd7d5')).toBe('c5')
  })

  it('moves the earlier label to its origin square when both replies end on one square', () => {
    expect(earlierLabelSquare('c6d4', 'f6d4')).toBe('c6')
  })
})
