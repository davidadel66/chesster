import { describe, expect, it } from 'vitest'
import { advanceChesscom, advanceLichess, chesscomPlan, gameRows, isStale, lichessPlan, monthKey, needsRefresh } from './sync'

const NOW = Date.UTC(2026, 9, 9, 12)
const DAY = 86_400_000

describe('sync plans', () => {
  it('Lichess: a year and 500 games first, then from the cursor, 100 at a time; the cursor moves to the newest game', () => {
    expect(lichessPlan({}, NOW)).toEqual({ since: NOW - 365 * DAY, max: 500 })
    expect(lichessPlan({ since: 123 }, NOW)).toEqual({ since: 123, max: 100 })
    expect(advanceLichess({}, [{ playedAt: 10 }, { playedAt: 30 }, { playedAt: 20 }], NOW)).toEqual({ since: 30 })
    expect(advanceLichess({ since: 50 }, [{ playedAt: 30 }], NOW)).toEqual({ since: 50 })
    expect(advanceLichess({}, [], NOW)).toEqual({ since: NOW - 365 * DAY })
  })

  it('Chess.com: the months of the last year first, then from the last month read', () => {
    const first = chesscomPlan({}, NOW)
    expect(first.maxGames).toBe(500)
    expect(first.includeMonth('https://api.chess.com/pub/player/x/games/2025/10')).toBe(true)
    expect(first.includeMonth('https://api.chess.com/pub/player/x/games/2025/09')).toBe(false)
    const later = chesscomPlan({ lastMonth: '2026/09' }, NOW)
    expect(later.maxGames).toBe(100)
    expect(later.includeMonth('https://api.chess.com/pub/player/x/games/2026/09')).toBe(true)
    expect(later.includeMonth('https://api.chess.com/pub/player/x/games/2026/10')).toBe(true)
    expect(later.includeMonth('https://api.chess.com/pub/player/x/games/2026/08')).toBe(false)
    expect(advanceChesscom(NOW)).toEqual({ lastMonth: '2026/10' })
    expect(monthKey('https://api.chess.com/pub/player/x/games/2026/10')).toBe('2026/10')
  })

  it('staleness and rows', () => {
    expect(needsRefresh([], NOW)).toBe(false)
    expect(needsRefresh([{ last_synced_at: null }], NOW)).toBe(true)
    expect(needsRefresh([{ last_synced_at: new Date(NOW - 5 * 60_000).toISOString() }], NOW)).toBe(false)
    expect(needsRefresh([{ last_synced_at: new Date(NOW - 11 * 60_000).toISOString() }, { last_synced_at: null }], NOW)).toBe(true)
    expect(isStale(null, NOW)).toBe(true)
    expect(isStale(new Date(NOW - 10 * 60_000).toISOString(), NOW)).toBe(false)
    expect(isStale(new Date(NOW - 60 * 60_000).toISOString(), NOW)).toBe(true)
    const rows = gameRows('u1', 'lichess', {
      abc: { source: 'lichess', playedAt: NOW, openingId: 'italian', side: 'white', bandId: 'u1400', result: 'win', inBookPlies: 6, leftFirst: 'line-ended', atKey: null, atPly: null, playedSan: null, taughtSan: null, nodeId: null, needed: [], moves: [] },
    })
    expect(rows[0]).toMatchObject({ user_id: 'u1', id: 'abc', platform: 'lichess', played_at: new Date(NOW).toISOString() })
  })
})
