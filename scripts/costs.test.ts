import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { askedPositions, costPass, formatEvalsFile, triedMoves } from './costs'
import type { EvalTable, Evaluation, Mistake, OpeningTree, TreeNode } from '../src/tree/types'

// The pure parts of `build-costs` (easier-learning spec "Testing Decisions"): which positions get a cost table,
// which moves they list, when a screened move is searched again at full depth, and the evals file's layout.

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const AFTER_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
const ROOT = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2' // 1.e4 e5 2.Nf3
const AFTER_NC6 = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3'
const AFTER_NC6_NC3 = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/2N2N2/PPPP1PPP/R1BQKB1R b KQkq - 3 3'
/** Four Knights, reached by 2…Nc6 3.Nc3 Nf6 and by 2…Nf6 3.Nc3 Nc6: one position, two taught moves. */
const FOUR_KNIGHTS = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/4P3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 4 4'
const AFTER_BC4 = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R b KQkq - 5 4'
const AFTER_NF6 = 'rnbqkb1r/pppp1ppp/5n2/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3'
const AFTER_NF6_NC3 = 'rnbqkb1r/pppp1ppp/5n2/4p3/4P3/2N2N2/PPPP1PPP/R1BQKB1R b KQkq - 3 3'
const AFTER_BB5 = 'r1bqkb1r/pppp1ppp/2n2n2/1B2p3/4P3/2N2N2/PPPP1PPP/R1BQK2R b KQkq - 5 4'
const AFTER_F6 = 'rnbqkbnr/pppp2pp/5p2/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3'

const key = (fen: string) => fen.split(' ').slice(0, 4).join(' ')

function node(id: string, parentId: string | null, fen: string, opp: [string, string] | null, mine: [string, string] | null, children: string[], mistakes: Mistake[] = []): TreeNode {
  return {
    id,
    parentId,
    depth: id === 'root' ? 0 : id.split('.').length / 2,
    ply: 0,
    fen,
    opponentMove: opp && { san: opp[0], uci: opp[1], share: 0.5, games: 1000 },
    learnerMove: mine && { san: mine[0], uci: mine[1], games: 900 },
    pathShare: 0.5,
    games: 1000,
    opening: null,
    children,
    mistakes,
  }
}

/** White: 1.e4 e5 2.Nf3, then 2…Nc6 3.Nc3 Nf6 4.Bc4 and 2…Nf6 3.Nc3 Nc6 4.Bb5; 2…f6? is punished by 3.Nxe5. */
const TREE: OpeningTree = {
  openingId: 'test',
  name: 'Test',
  learner: 'white',
  trunk: ['e2e4', 'e7e5', 'g1f3'],
  trunkSan: ['e4', 'e5', 'Nf3'],
  speeds: [],
  params: {} as OpeningTree['params'],
  generatedAt: '',
  bands: [
    {
      bandId: 'all',
      label: 'All',
      ratings: [],
      rootId: 'root',
      nodes: {
        root: node('root', null, ROOT, null, null, ['b8c6.b1c3', 'g8f6.b1c3'], [
          { san: 'f6', uci: 'f7f6', share: 0.03, games: 500, punish: { san: 'Nxe5', uci: 'f3e5' }, gain: 150 },
        ]),
        'b8c6.b1c3': node('b8c6.b1c3', 'root', AFTER_NC6_NC3, ['Nc6', 'b8c6'], ['Nc3', 'b1c3'], ['b8c6.b1c3.g8f6.f1c4']),
        'b8c6.b1c3.g8f6.f1c4': node('b8c6.b1c3.g8f6.f1c4', 'b8c6.b1c3', AFTER_BC4, ['Nf6', 'g8f6'], ['Bc4', 'f1c4'], []),
        'g8f6.b1c3': node('g8f6.b1c3', 'root', AFTER_NF6_NC3, ['Nf6', 'g8f6'], ['Nc3', 'b1c3'], ['g8f6.b1c3.b8c6.f1b5']),
        'g8f6.b1c3.b8c6.f1b5': node('g8f6.b1c3.b8c6.f1b5', 'g8f6.b1c3', AFTER_BB5, ['Nc6', 'b8c6'], ['Bb5', 'f1b5'], []),
      },
    },
  ],
}

describe('askedPositions: where Practice asks for your move or a punish', () => {
  it('lists your trunk moves, each node\'s move and each punish, by position with the real clocks, first seen first', () => {
    expect(askedPositions(TREE)).toEqual([
      { key: key(START), fen: START, taught: ['e2e4'] },
      { key: key(AFTER_E5), fen: AFTER_E5, taught: ['g1f3'] },
      { key: key(AFTER_NC6), fen: AFTER_NC6, taught: ['b1c3'] },
      { key: key(FOUR_KNIGHTS), fen: FOUR_KNIGHTS, taught: ['f1c4', 'f1b5'] },
      { key: key(AFTER_NF6), fen: AFTER_NF6, taught: ['b1c3'] },
      { key: key(AFTER_F6), fen: AFTER_F6, taught: ['f3e5'] },
    ])
  })
})

describe('triedMoves: every legal move but the taught ones', () => {
  it('lists them by standard UCI, each with the position after it', () => {
    const tried = triedMoves({ key: key(START), fen: START, taught: ['e2e4'] })
    expect(tried.map((m) => m.uci)).toEqual([
      'a2a3', 'a2a4', 'b1a3', 'b1c3', 'b2b3', 'b2b4', 'c2c3', 'c2c4', 'd2d3', 'd2d4',
      'e2e3', 'f2f3', 'f2f4', 'g1f3', 'g1h3', 'g2g3', 'g2g4', 'h2h3', 'h2h4',
    ])
    expect(tried[0]).toEqual({ uci: 'a2a3', fen: 'rnbqkbnr/pppppppp/8/8/8/P7/1PPPPPPP/RNBQKBNR b KQkq - 0 1' })
  })

  it('leaves out every taught move and names promotions', () => {
    const fen = '8/P7/8/8/8/8/8/k6K w - - 0 1'
    expect(triedMoves({ key: key(fen), fen, taught: ['a7a8q', 'h1h2'] }).map((m) => m.uci)).toEqual(['a7a8b', 'a7a8n', 'a7a8r', 'h1g1', 'h1g2'])
  })
})

describe('costPass: what each tried move costs, and what is left to search', () => {
  const after = (fen: string, uci: string) => {
    const chess = new Chess(fen)
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    return chess.fen()
  }
  const lookup = (entries: [string, Evaluation][]) => {
    const byKey = new Map(entries.map(([fen, ev]) => [key(fen), ev]))
    return (k: string) => byKey.get(k)
  }
  const OPENING = { key: key(START), fen: START, taught: ['e2e4'] }
  /** White mates with Qg7; Qg6 stalemates, Qa7 lets the king out. */
  const MATE = '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1'
  const MATING = { key: key(MATE), fen: MATE, taught: ['g1g7'] }
  const FULL_DEPTH_BELOW = 200

  it('costs a move with a full-depth eval against the taught move\'s, and asks for the screen of every move without one', () => {
    const full = lookup([[after(START, 'e2e4'), { cp: 30 }], [after(START, 'd2d4'), { cp: 25 }], [after(START, 'c2c4'), { cp: 60 }]])
    const pass = costPass([OPENING], 'white', { full, screen: lookup([]) }, FULL_DEPTH_BELOW)
    expect(pass.positions).toEqual({ [key(START)]: { c2c4: -30, d2d4: 5 } })
    expect(pass.full).toEqual([])
    expect(pass.screen).toHaveLength(17)
    expect(pass.screen).toContain(after(START, 'a2a3'))
    expect(pass.screen).not.toContain(after(START, 'd2d4'))
  })

  it('keeps a screened cost at or over the full-depth line, or a mate it allows; anything else is searched again at full depth', () => {
    const full = lookup([[after(START, 'e2e4'), { cp: 30 }]])
    const screen = lookup([
      [after(START, 'a2a3'), { cp: -170 }], // 200: kept
      [after(START, 'a2a4'), { cp: -169 }], // 199: again
      [after(START, 'g1f3'), { cp: 20 }], // 10: again
      [after(START, 'f2f3'), { mate: -4 }], // allows a mate: kept
    ])
    const pass = costPass([OPENING], 'white', { full, screen }, FULL_DEPTH_BELOW)
    expect(pass.positions[key(START)]).toEqual({ a2a3: 200, f2f3: 'allows-mate' })
    expect(pass.full).toEqual([after(START, 'a2a4'), after(START, 'g1f3')])
    expect(pass.screen).toHaveLength(15)
  })

  it('scores a game-over position by chess.js, never searched; a missed mate is searched again', () => {
    const screen = lookup([[after(MATE, 'g1a7'), { cp: 900 }]])
    const pass = costPass([MATING], 'white', { full: lookup([]), screen }, FULL_DEPTH_BELOW)
    expect(pass.positions[key(MATE)]).toEqual({ g1g6: 'misses-mate' }) // the taught move mates; Qg6 stalemates
    expect(pass.full).toEqual([after(MATE, 'g1a7')])
    expect(pass.screen).not.toContain(after(MATE, 'g1g6'))
  })

  it('lists each position to search once, and a complete pass has every move of every position', () => {
    // From 2…Nc6 and from 2.Nc3 Nc6, Nc3 and Nf3 reach one position, Nb1 and Ng1 another.
    const viaNf3 = { key: key(AFTER_NC6), fen: AFTER_NC6, taught: ['f1c4'] }
    const AFTER_NC3_NC6 = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/2N5/PPPP1PPP/R1BQKBNR w KQkq - 2 3'
    const viaNc3 = { key: key(AFTER_NC3_NC6), fen: AFTER_NC3_NC6, taught: ['f1c4'] }
    const taught = lookup([[after(AFTER_NC6, 'f1c4'), { cp: 30 }], [after(AFTER_NC3_NC6, 'f1c4'), { cp: 30 }]])
    const first = costPass([viaNf3, viaNc3], 'white', { full: taught, screen: lookup([]) }, FULL_DEPTH_BELOW)
    expect(first.screen).toHaveLength(26 + 30 - 2)
    expect(first.screen.filter((fen) => key(fen) === key(AFTER_NC6_NC3))).toHaveLength(1)

    const pass = costPass([OPENING, MATING], 'white', { full: () => ({ cp: 0 }), screen: lookup([]) }, FULL_DEPTH_BELOW)
    expect(pass.screen).toEqual([])
    expect(pass.full).toEqual([])
    expect(Object.keys(pass.positions)).toEqual([key(START), key(MATE)])
    expect(Object.keys(pass.positions[key(START)])).toEqual(triedMoves(OPENING).map((m) => m.uci))
    expect(pass.positions[key(START)].d2d4).toBe(0)
  })

  it('compares against the better taught move where two are taught, from your side', () => {
    const black = { key: key(ROOT), fen: ROOT, taught: ['b8c6', 'g8f6'] }
    const full = lookup([[after(ROOT, 'b8c6'), { cp: 40 }], [after(ROOT, 'g8f6'), { cp: 25 }], [after(ROOT, 'd7d6'), { cp: 50 }]])
    const pass = costPass([black], 'black', { full, screen: lookup([]) }, FULL_DEPTH_BELOW)
    expect(pass.positions[key(ROOT)].d7d6).toBe(25)
    expect(pass.positions[key(ROOT)]).not.toHaveProperty('b8c6')
  })

  it('fails without the taught move\'s full-depth eval (run build-evals first)', () => {
    expect(() => costPass([OPENING], 'white', { full: lookup([]), screen: lookup([]) }, FULL_DEPTH_BELOW)).toThrow(/build-evals/)
  })
})

describe('formatEvalsFile: the evals file, costs and all', () => {
  const TABLE: EvalTable = { engine: 'SF', depth: 20, evals: { [key(START)]: { cp: 30 }, [key(AFTER_E5)]: { mate: 3 } } }
  const EVALS_TEXT = `{
  "engine": "SF",
  "depth": 20,
  "evals": {
    "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -": {
      "cp": 30
    },
    "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -": {
      "mate": 3
    }
  }`

  it('writes a file without costs as before: two-space JSON and a newline', () => {
    expect(formatEvalsFile(TABLE)).toBe(`${EVALS_TEXT}\n}\n`)
  })

  it('writes the costs after the evals, one asked position a line', () => {
    const withCosts: EvalTable = {
      ...TABLE,
      costs: {
        screenDepth: 14,
        fullDepthBelow: 200,
        positions: { [key(START)]: { a2a3: 12, d2d4: -3 }, [key(AFTER_E5)]: { d1h5: 'allows-mate' } },
      },
    }
    const text = formatEvalsFile(withCosts)
    expect(text).toBe(`${EVALS_TEXT},
  "costs": {
    "screenDepth": 14,
    "fullDepthBelow": 200,
    "positions": {
      "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -": {"a2a3":12,"d2d4":-3},
      "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -": {"d1h5":"allows-mate"}
    }
  }
}
`)
    expect(JSON.parse(text)).toEqual(withCosts)
  })
})
