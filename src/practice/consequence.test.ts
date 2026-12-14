import { describe, expect, it } from 'vitest'
import { consequence, costOf, costVerdict, judgeTry, readCost } from './consequence'
import type { CostTable, EvalTable, Evaluation, MoveCost } from '../tree/types'

describe('consequence: the evals path', () => {
  it('is null when either eval is missing', () => {
    expect(consequence(undefined, { cp: 0 }, 'white', 'Ng5')).toBeNull()
    expect(consequence({ cp: 0 }, undefined, 'white', 'Ng5')).toBeNull()
    expect(consequence(undefined, undefined, 'white', 'Ng5')).toBeNull()
  })

  it('is also good within 20 cp of the taught move (ADR 0009\'s margin), never naming the taught move', () => {
    expect(consequence({ cp: 40 }, { cp: 20 }, 'white', 'd4')).toEqual({ kind: 'equal', text: 'd4 is also good · this line plays another' })
    expect(consequence({ cp: 40 }, { cp: 40 }, 'white', 'd4')?.kind).toBe('equal')
    expect(consequence({ cp: 40 }, { cp: 19 }, 'white', 'd4')?.kind).toBe('playable')
    // Better than the taught move is also good.
    expect(consequence({ cp: 10 }, { cp: 40 }, 'white', 'd4')?.kind).toBe('equal')
  })

  it('costs about a pawn from 1.0 up, in pawns beyond that (capped at 9)', () => {
    expect(consequence({ cp: 20 }, { cp: -80 }, 'white', 'Ng5')).toEqual({ kind: 'pawns', text: 'Ng5 costs about a pawn.' })
    expect(consequence({ cp: 20 }, { cp: -130 }, 'white', 'Ng5')?.text).toBe('Ng5 costs about a pawn.')
    expect(consequence({ cp: 20 }, { cp: -230 }, 'white', 'Ng5')?.text).toBe('Ng5 costs about 2 pawns.')
    expect(consequence({ cp: 0 }, { cp: -5000 }, 'white', 'Ng5')?.text).toBe('Ng5 costs about 9 pawns.')
  })

  it('gives up some of your edge between 0.3 and 1.0', () => {
    expect(consequence({ cp: 20 }, { cp: -10 }, 'white', 'Ng5')).toEqual({ kind: 'edge', text: 'Ng5 gives up some of your edge.' })
    expect(consequence({ cp: 20 }, { cp: -79 }, 'white', 'Ng5')?.kind).toBe('edge')
  })

  it('is a little worse from 21 cp to under 0.3, never "also" (it is a slip), without naming the taught move', () => {
    const playable = consequence({ cp: 40 }, { cp: 15 }, 'white', 'Ng5')
    expect(playable).toEqual({ kind: 'playable', text: 'Ng5 is a little worse.' })
  })

  it('reads the evals from your side: the same numbers flip for Black', () => {
    expect(consequence({ cp: -20 }, { cp: 80 }, 'black', 'Nc6')?.kind).toBe('pawns')
    expect(consequence({ cp: 20 }, { cp: -80 }, 'black', 'Nc6')?.kind).toBe('equal')
  })

  it('names forced mates: allowed by the tried move, or missed by it', () => {
    expect(consequence({ cp: 50 }, { mate: -3 }, 'white', 'Ng5')).toEqual({ kind: 'allows-mate', text: 'Ng5 allows a forced mate.' })
    expect(consequence({ mate: 2 }, { cp: 300 }, 'white', 'Ng5')).toEqual({ kind: 'misses-mate', text: 'Ng5 misses a forced mate.' })
    expect(consequence({ cp: -50 }, { mate: 3 }, 'black', 'Nc6')?.kind).toBe('allows-mate')
    expect(consequence({ mate: -2 }, { cp: -300 }, 'black', 'Nc6')?.kind).toBe('misses-mate')
    // A decided game counts like a mate.
    expect(consequence({ cp: 0 }, { result: '0-1' }, 'white', 'Ng5')?.kind).toBe('allows-mate')
  })

  it('compares two mates for you by speed: a slower mate is also good', () => {
    expect(consequence({ mate: 2 }, { mate: 5 }, 'white', 'Ng5')?.kind).toBe('equal')
  })
})

describe('judgeTry: what trying a move instead of the taught one costs, from the evals or the cost table', () => {
  // 1.e4 e5 2.Nf3, Black to move: 2…Nc6 taught. Evals are keyed by the positions after each move, costs by the one before.
  const FEN = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2'
  const AFTER_NC6 = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -'
  const AFTER_NF6 = 'rnbqkb1r/pppp1ppp/5n2/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -'
  const AFTER_F6 = 'rnbqkbnr/pppp2pp/5p2/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -'
  const POSITION = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq -'
  const table = (evals: EvalTable['evals'], costs?: Record<string, MoveCost>): EvalTable => ({
    engine: 'SF',
    depth: 20,
    evals,
    ...(costs && { costs: { screenDepth: 14, fullDepthBelow: 300, positions: { [POSITION]: costs } } }),
  })

  it('reads the evals when both positions have one, whatever the table says', () => {
    expect(judgeTry(table({ [AFTER_NC6]: { cp: 30 }, [AFTER_NF6]: { cp: 250 } }, { g8f6: 0 }), FEN, 'b8c6', 'g8f6', 'black')).toEqual({
      kind: 'pawns',
      text: 'Nf6 costs about 2 pawns.',
    })
    expect(judgeTry(table({ [AFTER_NC6]: { cp: 30 }, [AFTER_NF6]: { cp: 30 } }, { g8f6: 'allows-mate' }), FEN, 'b8c6', 'g8f6', 'black')?.kind).toBe('equal')
  })

  it('reads the cost table when either position has no eval', () => {
    const costs = { g8f6: 12, f7f6: 160 }
    expect(judgeTry(table({ [AFTER_NC6]: { cp: 30 } }, costs), FEN, 'b8c6', 'f7f6', 'black')).toEqual({ kind: 'pawns', text: 'f6 costs about a pawn.' })
    expect(judgeTry(table({ [AFTER_F6]: { cp: 30 } }, costs), FEN, 'b8c6', 'f7f6', 'black')?.kind).toBe('pawns')
    expect(judgeTry(table({}, costs), FEN, 'b8c6', 'g8f6', 'black')).toEqual({ kind: 'equal', text: 'Nf6 is also good · this line plays another' })
  })

  it('is null when neither has it', () => {
    expect(judgeTry(table({ [AFTER_NC6]: { cp: 30 } }), FEN, 'b8c6', 'f7f6', 'black')).toBeNull()
    expect(judgeTry(table({ [AFTER_NC6]: { cp: 30 } }, { g8f6: 12 }), FEN, 'b8c6', 'f7f6', 'black')).toBeNull()
  })

  it('says each kind from the table with the texts of the evals path', () => {
    const at = (cost: MoveCost) => judgeTry(table({}, { f7f6: cost }), FEN, 'b8c6', 'f7f6', 'black')
    expect(at(0)).toEqual({ kind: 'equal', text: 'f6 is also good · this line plays another' })
    expect(at(-60)?.kind).toBe('equal')
    expect(at(25)).toEqual({ kind: 'playable', text: 'f6 is a little worse.' })
    expect(at(40)).toEqual({ kind: 'edge', text: 'f6 gives up some of your edge.' })
    expect(at(160)).toEqual({ kind: 'pawns', text: 'f6 costs about a pawn.' })
    expect(at(230)?.text).toBe('f6 costs about 2 pawns.')
    expect(at(1000)?.text).toBe('f6 costs about 9 pawns.')
    expect(at('allows-mate')).toEqual({ kind: 'allows-mate', text: 'f6 allows a forced mate.' })
    expect(at('misses-mate')).toEqual({ kind: 'misses-mate', text: 'f6 misses a forced mate.' })
  })

  it('is also good from the table at 0 and 20 cp, a little worse (playable) at 21', () => {
    const at = (cost: MoveCost) => judgeTry(table({}, { g8f6: cost }), FEN, 'b8c6', 'g8f6', 'black')?.kind
    expect(at(0)).toBe('equal')
    expect(at(20)).toBe('equal')
    expect(at(21)).toBe('playable')
  })
})

describe('costOf: what a tried move loses against the taught move (the cost table\'s value)', () => {
  const kind = (taught: Evaluation, tried: Evaluation, side: 'white' | 'black' = 'white') => costVerdict(costOf(taught, tried, side)).kind

  it('is the centipawns lost from your side, the same numbers flipping for Black', () => {
    expect(costOf({ cp: 40 }, { cp: -35 }, 'white')).toBe(75)
    expect(costOf({ cp: -40 }, { cp: 35 }, 'black')).toBe(75)
    expect(costOf({ cp: 10 }, { cp: 60 }, 'white')).toBe(-50) // the engine prefers the tried move
  })

  it('is equal up to 20 cp (ADR 0009\'s margin), playable under 30, some of your edge under 100, then pawns', () => {
    expect(kind({ cp: 40 }, { cp: 20 })).toBe('equal')
    expect(kind({ cp: 40 }, { cp: 19 })).toBe('playable')
    expect(kind({ cp: 40 }, { cp: 11 })).toBe('playable')
    expect(kind({ cp: 40 }, { cp: 10 })).toBe('edge')
    expect(kind({ cp: 40 }, { cp: -59 })).toBe('edge')
    expect(kind({ cp: 40 }, { cp: -60 })).toBe('pawns')
    expect(kind({ cp: 10 }, { cp: 60 })).toBe('equal')
    expect(kind({ cp: -40 }, { cp: -19 }, 'black')).toBe('playable')
  })

  it('caps the loss at ±1000 cp', () => {
    expect(costOf({ cp: 0 }, { cp: -5000 }, 'white')).toBe(1000)
    expect(costOf({ cp: 0 }, { cp: 5000 }, 'white')).toBe(-1000)
  })

  it('names forced mates both ways, judged from your side', () => {
    expect(costOf({ cp: 50 }, { mate: -3 }, 'white')).toBe('allows-mate')
    expect(costOf({ mate: 2 }, { cp: 300 }, 'white')).toBe('misses-mate')
    expect(costOf({ cp: -50 }, { mate: 3 }, 'black')).toBe('allows-mate')
    expect(costOf({ mate: -2 }, { cp: -300 }, 'black')).toBe('misses-mate')
    // A mate for you either way compares by speed; a mate you allow is a loss only when the taught move doesn't allow one.
    expect(costOf({ mate: 2 }, { mate: 5 }, 'white')).toBe(3)
    expect(costOf({ mate: -6 }, { mate: -2 }, 'white')).toBe(4)
    expect(costOf({ cp: 0 }, { mate: 4 }, 'white')).toBe(-1000)
  })

  it('scores a game-over tried position by its result', () => {
    expect(costOf({ cp: 150 }, { result: '1/2-1/2' }, 'white')).toBe(150) // stalemate throws away your edge
    expect(costOf({ cp: -10 }, { result: '1/2-1/2' }, 'black')).toBe(10)
    expect(costOf({ cp: 300 }, { result: '1-0' }, 'white')).toBe(-1000) // the tried move mates
    expect(kind({ cp: -300 }, { result: '0-1' }, 'black')).toBe('equal')
    expect(costOf({ mate: 3 }, { result: '1/2-1/2' }, 'white')).toBe('misses-mate')
  })

  it('compares a mate now with a mate later by speed: a checkmate is a mate in 0', () => {
    expect(costOf({ result: '1-0' }, { mate: 3 }, 'white')).toBe(3) // the taught move mates, the tried one mates in 3
    expect(costOf({ result: '0-1' }, { mate: -2 }, 'black')).toBe(2)
    expect(costOf({ mate: 2 }, { result: '1-0' }, 'white')).toBe(-2)
    expect(costOf({ result: '1-0' }, { cp: 400 }, 'white')).toBe('misses-mate')
  })
})

describe('costVerdict: a cost table entry as the loss and kind a wrong try reads', () => {
  it('reads a loss in centipawns by the thresholds', () => {
    expect(costVerdict(-1000)).toEqual({ kind: 'equal', loss: -1000 })
    expect(costVerdict(20)).toEqual({ kind: 'equal', loss: 20 })
    expect(costVerdict(21)).toEqual({ kind: 'playable', loss: 21 })
    expect(costVerdict(29)).toEqual({ kind: 'playable', loss: 29 })
    expect(costVerdict(30)).toEqual({ kind: 'edge', loss: 30 })
    expect(costVerdict(99)).toEqual({ kind: 'edge', loss: 99 })
    expect(costVerdict(100)).toEqual({ kind: 'pawns', loss: 100 })
    expect(costVerdict(1000)).toEqual({ kind: 'pawns', loss: 1000 })
  })

  it('reads a mate without a loss', () => {
    expect(costVerdict('allows-mate')).toEqual({ kind: 'allows-mate', loss: null })
    expect(costVerdict('misses-mate')).toEqual({ kind: 'misses-mate', loss: null })
  })
})

describe('readCost: the verdict of a tried move from an opening\'s cost table', () => {
  // 1.e4 e5 2.Nf3, Black to move (clocks differ from the key: the table is keyed by position).
  const FEN = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2'
  const COSTS: CostTable = {
    screenDepth: 14,
    fullDepthBelow: 200,
    positions: { 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq -': { g8f6: 12, f7f6: 160, d8h4: 'allows-mate' } },
  }

  it('looks the move up by the position before it and its standard UCI', () => {
    expect(readCost(COSTS, FEN, 'g8f6')).toEqual({ kind: 'equal', loss: 12 })
    expect(readCost(COSTS, FEN, 'f7f6')).toEqual({ kind: 'pawns', loss: 160 })
    expect(readCost(COSTS, FEN.replace(' 1 2', ' 0 7'), 'd8h4')).toEqual({ kind: 'allows-mate', loss: null })
  })

  it('is null without a table, a position or a move in it (the taught move has none)', () => {
    expect(readCost(undefined, FEN, 'g8f6')).toBeNull()
    expect(readCost(COSTS, FEN, 'b8c6')).toBeNull()
    expect(readCost(COSTS, 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', 'g8f6')).toBeNull()
  })
})
