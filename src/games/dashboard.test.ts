import { describe, expect, it } from 'vitest'
import { addGames, emptyProgress, recordReview } from '../progress/progress'
import type { GameSummary } from '../progress/progress'
import { depthSeries, entriesOf, everything, hotspotsOf, kpis, openingMix, scoreSplit, select, topOpening, unpractisedOf } from './dashboard'

const g = (over: Partial<GameSummary>): GameSummary => ({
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
  needed: [{ key: 'k1', label: '1.e4' }],
  ...over,
})
const p = addGames(emptyProgress(), {
  a: g({ playedAt: 10 }),
  b: g({ playedAt: 20, result: 'loss', inBookPlies: 6, leftFirst: 'you', atKey: 'X', atPly: 6, playedSan: 'a3', taughtSan: 'Ng5', nodeId: 'n' }),
  c: g({ playedAt: 30, result: 'draw', inBookPlies: 5, leftFirst: 'opponent', atKey: 'O', atPly: 5, playedSan: 'a5', nodeId: 'root' }),
  d: g({ playedAt: 40, openingId: 'sicilian', side: 'black', result: 'loss', inBookPlies: 4, leftFirst: 'you', atKey: 'Y', atPly: 3, playedSan: 'd6', taughtSan: 'Nc6', nodeId: 'm', needed: [{ key: 'k2', label: '2…Nc6' }] }),
})
const all = entriesOf(p)

describe('dashboard', () => {
  it('lists the games newest first and filters by opening and side', () => {
    expect(all.map((e) => e.id)).toEqual(['d', 'c', 'b', 'a'])
    expect(select(all, everything)).toHaveLength(4)
    expect(select(all, { openings: new Set(['italian']), sides: new Set() }).map((e) => e.id)).toEqual(['c', 'b', 'a'])
    expect(select(all, { openings: new Set(), sides: new Set(['black']) }).map((e) => e.id)).toEqual(['d'])
    expect(select(all, { openings: new Set(['sicilian']), sides: new Set(['white']) })).toEqual([])
  })

  it('the opening mix with shares, most played first, and the top opening with its numbers', () => {
    expect(openingMix(all)).toEqual([
      { openingId: 'italian', side: 'white', count: 3, share: 0.75 },
      { openingId: 'sicilian', side: 'black', count: 1, share: 0.25 },
    ])
    const top = topOpening(all)!
    expect(top.openingId).toBe('italian')
    expect(top.games).toBe(3)
    expect(top.score).toBeCloseTo(0.5)
    expect(topOpening([])).toBeNull()
  })

  it('the KPIs', () => {
    const k = kpis(all)
    expect([k.games, k.wins, k.draws, k.losses]).toEqual([4, 1, 1, 2])
    expect(k.score).toBeCloseTo(0.375)
    expect(k.adherence).toBeCloseTo(0.5)
    expect(k.avgDepth).toBeCloseTo(5.75)
    expect(k.offTree).toBeCloseTo(0.25)
    expect(kpis([]).games).toBe(0)
  })

  it('the depth series oldest first with who left, and the score split', () => {
    expect(depthSeries(all).map((d) => [d.id, d.plies, d.leftFirst])).toEqual([
      ['a', 8, 'line-ended'],
      ['b', 6, 'you'],
      ['c', 5, 'opponent'],
      ['d', 4, 'you'],
    ])
    const split = scoreSplit(all)
    expect(split.stayed).toEqual({ games: 2, score: 0.75 })
    expect(split.left).toEqual({ games: 2, score: 0 })
  })

  it('hotspots and unpractised moves over the selection', () => {
    const spots = hotspotsOf(all)
    expect(spots.map((s) => [s.openingId, s.taughtSan, s.playedSans, s.count, s.gameIds])).toEqual([
      ['sicilian', 'Nc6', ['d6'], 1, ['d']],
      ['italian', 'Ng5', ['a3'], 1, ['b']],
    ])
    expect(unpractisedOf(p, all)).toEqual([
      { key: 'k1', label: '1.e4', count: 3 },
      { key: 'k2', label: '2…Nc6', count: 1 },
    ])
    expect(unpractisedOf(recordReview(p, 'k1', true, 5), all)).toEqual([{ key: 'k2', label: '2…Nc6', count: 1 }])
  })

  it('groups the positions where you left into hotspots by count, then earliest, with what you played there most first and the games newest first', () => {
    const left = (playedSan: string, playedAt: number) =>
      g({ playedAt, result: 'loss', inBookPlies: 6, leftFirst: 'you', atKey: 'posX', atPly: 6, playedSan, taughtSan: 'Ng5', nodeId: 'g8f6' })
    const q = addGames(emptyProgress(), {
      a: left('a3', 1),
      b: left('h3', 2),
      c: left('a3', 3),
      d: g({ playedAt: 4, leftFirst: 'you', atKey: 'posY', atPly: 8, playedSan: 'd4', taughtSan: 'O-O', nodeId: 'f8c5.d2d3' }),
      e: g({ playedAt: 5, leftFirst: 'you', atKey: 'posZ', atPly: 4, playedSan: 'c3', taughtSan: 'Bc4', nodeId: 'b8c6' }),
      f: g({ playedAt: 6, leftFirst: 'opponent', atKey: 'posO', atPly: 3, playedSan: 'a5', nodeId: 'root' }),
    })
    expect(hotspotsOf(entriesOf(q)).map((h) => [h.key, h.count, h.taughtSan, h.playedSans, h.nodeId, h.atPly, h.gameIds])).toEqual([
      ['posX', 3, 'Ng5', ['a3', 'h3'], 'g8f6', 6, ['c', 'b', 'a']],
      ['posZ', 1, 'Bc4', ['c3'], 'b8c6', 4, ['e']],
      ['posY', 1, 'O-O', ['d4'], 'f8c5.d2d3', 8, ['d']],
    ])
    expect(hotspotsOf([])).toEqual([])
  })

  it('keeps the same position in two openings as two hotspots', () => {
    const q = addGames(emptyProgress(), {
      a: g({ leftFirst: 'you', atKey: 'same', atPly: 2, playedSan: 'a3', taughtSan: 'Nf3', nodeId: 'n' }),
      b: g({ openingId: 'london', leftFirst: 'you', atKey: 'same', atPly: 2, playedSan: 'a3', taughtSan: 'Nf3', nodeId: 'n' }),
    })
    expect(hotspotsOf(entriesOf(q)).map((h) => [h.openingId, h.count])).toEqual([
      ['italian', 1],
      ['london', 1],
    ])
  })
})
