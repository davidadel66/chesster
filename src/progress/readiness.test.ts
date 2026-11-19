import { describe, expect, it } from 'vitest'
import { addGames, emptyProgress, recordReview, setOpeningIndex } from './progress'
import type { GameSummary } from './progress'
import { accuracyOf, readiness, readinessParts } from './readiness'

const NOW = new Date(2026, 9, 6, 12).getTime()
const day = (n: number) => NOW + n * 86_400_000
const known = (p: ReturnType<typeof emptyProgress>, key: string) => {
  let q = p
  for (let i = 0; i < 3; i++) q = recordReview(q, key, true, day(i * 30))
  return q
}
const bot = (over: Partial<GameSummary>): GameSummary => ({
  source: 'bot',
  playedAt: 1,
  openingId: 'italian',
  side: 'white',
  result: 'loss',
  inBookPlies: 8,
  leftFirst: 'line-ended',
  atKey: null,
  atPly: null,
  playedSan: null,
  taughtSan: null,
  nodeId: null,
  needed: [],
  oobLoss: 0,
  oobBlunders: 0,
  moves: [],
  ...over,
})

describe('readiness', () => {
  it('is null until the opening was practised, then the Known share alone when there is nothing else', () => {
    let p = emptyProgress()
    expect(readiness(p, 'italian')).toBeNull()
    p = setOpeningIndex(p, 'italian', ['a', 'b', 'c', 'd'])
    expect(readiness(p, 'italian')).toBe(0)
    p = known(p, 'a')
    expect(readinessParts(p, 'italian')).toEqual({ known: 0.25, punish: null, games: null })
    expect(readiness(p, 'italian')).toBe(25)
    p = known(known(known(p, 'b'), 'c'), 'd')
    expect(readiness(p, 'italian')).toBe(100)
  })

  it('weighs the punishes at 25 once the opening has some', () => {
    let p = setOpeningIndex(emptyProgress(), 'italian', ['a', 'b'], ['x', 'y'])
    p = known(known(p, 'a'), 'b') // taught 1.0, punish 0 → (50·1 + 25·0) / 75
    expect(readiness(p, 'italian')).toBe(67)
    p = known(p, 'x')
    expect(readiness(p, 'italian')).toBe(83)
  })

  it('weighs the last five bot games’ accuracy at 25, of the opening at any bot rating, ignoring imported games and other openings', () => {
    let p = setOpeningIndex(emptyProgress(), 'italian', ['a'])
    p = known(p, 'a')
    p = addGames(p, {
      g1: bot({ playedAt: 1, oobLoss: 150 }), // the oldest: pushed out by the five after it
      g2: bot({ playedAt: 2, oobLoss: 0 }),
      g3: bot({ playedAt: 3, oobLoss: 0 }),
      g4: bot({ playedAt: 4, oobLoss: 0 }),
      g5: bot({ playedAt: 5, oobLoss: 0 }),
      g6: bot({ playedAt: 6, oobLoss: 75 }), // avg over g2–g6 = 15 → accuracy 0.9
      other: bot({ playedAt: 7, oobLoss: 150, openingId: 'scotch' }),
      imported: { ...bot({ playedAt: 8 }), source: 'lichess', oobLoss: undefined, moves: undefined },
    })
    expect(readinessParts(p, 'italian')).toEqual({ known: 1, punish: null, games: 0.9 })
    expect(readiness(p, 'italian')).toBe(Math.round((100 * (50 + 25 * 0.9)) / 75))
  })

  it('a bot game with no scored move has no accuracy: it is left out, not counted as perfect', () => {
    let p = setOpeningIndex(emptyProgress(), 'italian', ['a'])
    const unscored = { ...bot({ playedAt: 1 }), oobLoss: undefined, oobBlunders: undefined }
    p = addGames(p, { unscored })
    expect(readinessParts(p, 'italian')?.games).toBeNull()
    p = addGames(p, { scored: bot({ playedAt: 2, oobLoss: 75 }) })
    expect(readinessParts(p, 'italian')?.games).toBe(0.5)
  })

  it('accuracy falls from 1 to 0 over 150 centipawns of average loss', () => {
    expect(accuracyOf(0)).toBe(1)
    expect(accuracyOf(75)).toBe(0.5)
    expect(accuracyOf(150)).toBe(0)
    expect(accuracyOf(400)).toBe(0)
  })
})
