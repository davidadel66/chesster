import { describe, expect, it } from 'vitest'
import { addGames, emptyProgress, recordReview } from '../progress/progress'
import type { GameSummary } from '../progress/progress'
import { openingReport } from './report'

const K1 = 'pos1|e2e4'
const K2 = 'pos2|g1f3'
const K3 = 'pos3|f3g5'
const base: GameSummary = {
  source: 'lichess',
  playedAt: 1,
  openingId: 'italian',
  side: 'white',
  bandId: '1400-1800',
  result: 'win',
  inBookPlies: 8,
  leftFirst: 'line-ended',
  atKey: null,
  atPly: null,
  playedSan: null,
  taughtSan: null,
  nodeId: null,
  needed: [
    { key: K1, label: '1.e4' },
    { key: K2, label: '2.Nf3' },
  ],
}
const youLeft = (playedSan: string, playedAt: number): GameSummary => ({
  ...base,
  playedAt,
  result: 'loss',
  inBookPlies: 6,
  leftFirst: 'you',
  atKey: 'posX',
  atPly: 6,
  playedSan,
  taughtSan: 'Ng5',
  nodeId: 'g8f6',
  needed: [...base.needed, { key: K3, label: '4.Ng5' }],
})

describe('openingReport', () => {
  it('is empty with no games', () => {
    const r = openingReport(emptyProgress(), 'italian', 'white')
    expect(r.games).toBe(0)
    expect(r.score).toBe(0)
    expect(r.hotspots).toEqual([])
    expect(r.unpractised).toEqual([])
    expect(r.newest).toBeNull()
  })

  it('counts results, adherence, depth and off-tree games for the opening and side only', () => {
    const p = addGames(emptyProgress(), {
      a: { ...base, playedAt: 10 },
      b: { ...base, playedAt: 20, result: 'draw', inBookPlies: 4, leftFirst: 'opponent', atKey: 'posO', atPly: 3, playedSan: 'a5', nodeId: 'root' },
      c: youLeft('a3', 30),
      d: { ...base, playedAt: 40, openingId: 'london' },
      e: { ...base, playedAt: 50, side: 'black' },
    })
    const r = openingReport(p, 'italian', 'white')
    expect(r.games).toBe(3)
    expect([r.wins, r.draws, r.losses]).toEqual([1, 1, 1])
    expect(r.score).toBeCloseTo(0.5)
    expect(r.adherence).toBeCloseTo(2 / 3)
    expect(r.avgDepth).toBeCloseTo(6)
    expect(r.offTree).toBeCloseTo(1 / 3)
    expect(r.newest?.playedAt).toBe(30)
  })

  it('groups the positions where you left into hotspots by count, with what you played there', () => {
    const p = addGames(emptyProgress(), {
      a: youLeft('a3', 1),
      b: youLeft('h3', 2),
      c: youLeft('a3', 3),
      d: { ...youLeft('d4', 4), atKey: 'posY', atPly: 8, taughtSan: 'O-O', nodeId: 'f8c5.d2d3' },
    })
    const r = openingReport(p, 'italian', 'white')
    expect(r.hotspots.map((h) => [h.key, h.count, h.taughtSan, h.playedSans, h.nodeId, h.atPly, h.gameIds])).toEqual([
      ['posX', 3, 'Ng5', ['a3', 'h3'], 'g8f6', 6, ['c', 'b', 'a']],
      ['posY', 1, 'O-O', ['d4'], 'f8c5.d2d3', 8, ['d']],
    ])
  })

  it('lists the moves your games needed that are still New, by how many games needed them', () => {
    let p = addGames(emptyProgress(), { a: base, b: youLeft('a3', 2), c: youLeft('a3', 3) })
    expect(openingReport(p, 'italian', 'white').unpractised).toEqual([
      { key: K1, label: '1.e4', count: 3 },
      { key: K2, label: '2.Nf3', count: 3 },
      { key: K3, label: '4.Ng5', count: 2 },
    ])
    p = recordReview(p, K1, true, 1_000)
    expect(openingReport(p, 'italian', 'white').unpractised.map((u) => u.key)).toEqual([K2, K3])
  })
})
