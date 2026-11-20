import { describe, it, expect } from 'vitest'
import { Chess } from 'chess.js'
import { replayEnd, takeOver, whoPlays } from './ply'
import { linesOf } from './session'
import { expectedMove, playOpponentMove, startDrill, submitMove } from '../drill'
import type { DrillState } from '../drill'
import { SPEEDS, TREE_PARAMS } from '../openings'
import { moveKey } from '../tree/annotations'
import type { OpeningTree, TreeNode } from '../tree/types'

// practice-fork spec "2. Settled moves and who plays a ply" (ADR 0011), ticket 03. Expected values are worked
// out by hand from the fixture's moves.

/**
 * A tree from its lines' node ids (the moves after the trunk, opponent's and yours in turn, joined by '.').
 * Every node on the way is built; fens and SANs come from chess.js.
 */
function treeOf(learner: 'white' | 'black', trunk: string[], leaves: string[]): OpeningTree {
  const play = (moves: string[]) => {
    const chess = new Chess()
    const sans = moves.map((m) => chess.move({ from: m.slice(0, 2), to: m.slice(2, 4) }).san)
    return { fen: chess.fen(), sans }
  }
  const nodes: Record<string, TreeNode> = {}
  const node = (id: string, parentId: string | null, moves: string[]): TreeNode => {
    const own = moves.slice(parentId === null ? moves.length : parentId === 'root' ? 0 : parentId.split('.').length)
    const { fen, sans } = play([...trunk, ...moves])
    const [oppSan, yourSan] = sans.slice(sans.length - own.length)
    return (nodes[id] = {
      id,
      parentId,
      depth: moves.length / 2,
      ply: trunk.length + moves.length,
      fen,
      opponentMove: own[0] ? { san: oppSan, uci: own[0], share: 0.5, games: 100 } : null,
      learnerMove: own[1] ? { san: yourSan, uci: own[1], games: 60 } : null,
      pathShare: 0.5 ** (moves.length / 2),
      games: 100,
      opening: null,
      children: [],
    })
  }
  node('root', null, [])
  for (const leaf of leaves) {
    const moves = leaf.split('.')
    for (let n = 2; n <= moves.length; n += 2) {
      const id = moves.slice(0, n).join('.')
      const parentId = n === 2 ? 'root' : moves.slice(0, n - 2).join('.')
      if (nodes[id]) continue
      node(id, parentId, moves.slice(0, n))
      nodes[parentId].children.push(id)
    }
  }
  return {
    openingId: 'fixture',
    name: 'Fixture',
    learner,
    trunk,
    trunkSan: play(trunk).sans,
    speeds: SPEEDS,
    params: TREE_PARAMS,
    generatedAt: '2026-11-20T00:00:00.000Z',
    bands: [{ bandId: 'all', label: 'All ratings', ratings: [1400], rootId: 'root', nodes }],
  }
}

// The Italian as White. A: 3…Bc5 4.d3 Nf6 5.Nc3. B: 3…Nf6 4.d3 Bc5 5.Nc3, which reaches A's position before
// 5.Nc3 by the other move order (the two 4.d3 are played in different positions).
const A = 'f8c5.d2d3.g8f6.b1c3'
const B = 'g8f6.d2d3.f8c5.b1c3'
const ITALIAN = treeOf('white', ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'], [A, B])
const keysOf = (tree: OpeningTree, leaf: string) => linesOf(tree).find((l) => l.leafId === leaf)!.keys
const [E4, NF3, BC4, D3_A, NC3] = keysOf(ITALIAN, A)

// The Sicilian as Black: 1.e4 c5, then 2.Nf3 d6 3.d4 cxd4, or 2.Nc3 Nc6.
const OPEN = 'g1f3.d7d6.d2d4.c5d4'
const CLOSED = 'b1c3.b8c6'
const SICILIAN = treeOf('black', ['e2e4', 'c7c5'], [OPEN, CLOSED])
const [C5, D6] = keysOf(SICILIAN, OPEN)

const noRng = () => 0

/** The drill after `plies` plies of the line to `leaf`, whoever plays them. */
function at(tree: OpeningTree, leaf: string, plies: number): DrillState {
  let d = startDrill(tree, leaf)
  while (d.moves.length < plies) d = d.status === 'your-move' ? submitMove(d, expectedMove(d)!) : playOpponentMove(d, noRng)
  return d
}

describe('whoPlays: the ply rule', () => {
  it("the opponent's ply plays itself, whatever is settled", () => {
    expect(whoPlays(at(ITALIAN, A, 1), [])).toBe('self')
    expect(whoPlays(at(SICILIAN, OPEN, 0), [])).toBe('self')
  })

  it('your ply plays itself when its key is settled', () => {
    expect(whoPlays(at(ITALIAN, A, 0), [E4])).toBe('self')
    expect(whoPlays(at(ITALIAN, A, 6), [E4, NF3, BC4, D3_A])).toBe('self')
  })

  it('your ply waits for you when it is unsettled or was never reviewed', () => {
    expect(whoPlays(at(ITALIAN, A, 0), [])).toBe('you')
    expect(whoPlays(at(ITALIAN, A, 2), [E4, BC4])).toBe('you') // 2.Nf3, slipped on: no longer settled
    expect(whoPlays(at(SICILIAN, OPEN, 1), [])).toBe('you')
  })

  it('a transposition: 5.Nc3 settled on line A plays itself on line B, though B’s 4.d3 waited for you', () => {
    const settled = keysOf(ITALIAN, A)
    expect(whoPlays(at(ITALIAN, B, 6), settled)).toBe('you') // 4.d3 after 3…Nf6: another position
    expect(whoPlays(at(ITALIAN, B, 8), settled)).toBe('self')
    expect(moveKey(at(ITALIAN, B, 8).fen, 'b1c3')).toBe(NC3)
  })

  it('a completed line has no ply', () => {
    expect(whoPlays(at(ITALIAN, A, 9), [])).toBeNull()
  })
})

describe('takeOver: the board at the first ply that waits for you', () => {
  it('nothing settled as White: the start', () => {
    expect(takeOver(startDrill(ITALIAN, A), [], noRng).moves).toEqual([])
  })

  it('the trunk settled: after 3…Bc5, with 4.d3 yours', () => {
    const d = takeOver(startDrill(ITALIAN, A), [E4, NF3, BC4], noRng)
    expect(d.moves).toEqual(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5'])
    expect(d.status).toBe('your-move')
  })

  it('a slipped move stops it: 2.Nf3 unsettled → after 1…e5', () => {
    expect(takeOver(startDrill(ITALIAN, A), [E4, BC4], noRng).moves).toEqual(['e2e4', 'e7e5'])
  })

  it('as Black with nothing settled: after 1.e4', () => {
    expect(takeOver(startDrill(SICILIAN, OPEN), [], noRng).moves).toEqual(['e2e4'])
  })

  it('every move settled: the end of the line', () => {
    expect(takeOver(startDrill(SICILIAN, OPEN), keysOf(SICILIAN, OPEN), noRng).status).toBe('complete')
  })
})

describe('replayEnd: the ply after your last move that replays at the start of the line', () => {
  it('nothing settled: 0, for either side (1.e4 as Black is the opponent’s move, not a replay)', () => {
    expect(replayEnd(startDrill(ITALIAN, A), [])).toBe(0)
    expect(replayEnd(startDrill(SICILIAN, OPEN), [])).toBe(0)
  })

  it('the trunk settled as White: 5 (after 3.Bc4; the reply that follows is not part of it)', () => {
    expect(replayEnd(startDrill(ITALIAN, A), [E4, NF3, BC4])).toBe(5)
  })

  it('as Black after the Open line, the Closed line replays 1.e4 c5: 2', () => {
    expect(replayEnd(startDrill(SICILIAN, CLOSED), [C5, D6])).toBe(2)
  })

  it('a slipped move ends it: 2.Nf3 unsettled → 1', () => {
    expect(replayEnd(startDrill(ITALIAN, A), [E4, BC4])).toBe(1)
  })
})
