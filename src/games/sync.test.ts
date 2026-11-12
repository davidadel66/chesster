import { describe, expect, it } from 'vitest'
import { advanceChesscom, advanceLichess, checkDueOnReturn, chesscomPlan, gameRows, isStale, lichessPlan, monthKey, NEW_CURSOR, SUMMARY_VERSION, syncDueOnVisit, VISIT_SYNC_AFTER_MS } from './sync'

const NOW = Date.UTC(2026, 9, 9, 12)
const DAY = 86_400_000

describe('sync plans', () => {
  it('Lichess: a year and 500 games first, then from the cursor, 100 at a time; the cursor moves to the newest game', () => {
    expect(lichessPlan(NEW_CURSOR, NOW)).toEqual({ since: NOW - 365 * DAY, max: 500, overwrite: false })
    expect(lichessPlan({ since: 123, summaryVersion: 4 }, NOW)).toEqual({ since: 123, max: 100, overwrite: false })
    expect(advanceLichess(NEW_CURSOR, [{ playedAt: 10 }, { playedAt: 30 }, { playedAt: 20 }], NOW)).toEqual({ since: 30, summaryVersion: 4 })
    expect(advanceLichess({ since: 50, summaryVersion: 4 }, [{ playedAt: 30 }], NOW)).toEqual({ since: 50, summaryVersion: 4 })
    expect(advanceLichess(NEW_CURSOR, [], NOW)).toEqual({ since: NOW - 365 * DAY, summaryVersion: 4 })
  })

  it('a cursor without summaryVersion (every connection from before game analysis) re-reads the first-sync window once, overwriting', () => {
    // Lichess: the window again, whatever the cursor says, and the cursor keeps its place.
    expect(lichessPlan({ since: 123 }, NOW)).toEqual({ since: NOW - 365 * DAY, max: 500, overwrite: true })
    expect(lichessPlan({}, NOW)).toEqual({ since: NOW - 365 * DAY, max: 500, overwrite: true })
    expect(advanceLichess({ since: NOW - 10 }, [{ playedAt: NOW - 100 }], NOW)).toEqual({ since: NOW - 10, summaryVersion: 4 })
    // Chess.com: the last year's months, 500 games, not only from the last month read.
    const again = chesscomPlan({ lastMonth: '2026/09' }, NOW)
    expect(again.overwrite).toBe(true)
    expect(again.maxGames).toBe(500)
    expect(again.includeMonth('https://api.chess.com/pub/player/x/games/2025/10')).toBe(true)
    expect(again.includeMonth('https://api.chess.com/pub/player/x/games/2025/09')).toBe(false)
    expect(chesscomPlan({ lastMonth: '2026/09', summaryVersion: 4 }, NOW).overwrite).toBe(false)
  })

  it('a version-2 cursor (games matched before Chess.com ratings were converted) re-reads the first-sync window once, overwriting', () => {
    expect(lichessPlan({ since: 123, summaryVersion: 2 }, NOW)).toEqual({ since: NOW - 365 * DAY, max: 500, overwrite: true })
    const again = chesscomPlan({ lastMonth: '2026/09', summaryVersion: 2 }, NOW)
    expect(again.overwrite).toBe(true)
    expect(again.maxGames).toBe(500)
    expect(again.includeMonth('https://api.chess.com/pub/player/x/games/2025/10')).toBe(true)
    expect(advanceLichess({ since: NOW - 10, summaryVersion: 2 }, [{ playedAt: NOW - 100 }], NOW)).toEqual({ since: NOW - 10, summaryVersion: 4 })
    expect(advanceChesscom(NOW)).toEqual({ lastMonth: '2026/10', summaryVersion: 4 })
  })

  it('a version-3 cursor (games matched at the three old levels) re-reads the first-sync window once, overwriting (auto-level 06)', () => {
    expect(SUMMARY_VERSION).toBe(4)
    expect(lichessPlan({ since: 123, summaryVersion: 3 }, NOW)).toEqual({ since: NOW - 365 * DAY, max: 500, overwrite: true })
    expect(chesscomPlan({ lastMonth: '2026/09', summaryVersion: 3 }, NOW).overwrite).toBe(true)
    expect(advanceLichess({ since: NOW - 10, summaryVersion: 3 }, [{ playedAt: NOW - 100 }], NOW)).toEqual({ since: NOW - 10, summaryVersion: 4 })
  })

  it('Chess.com: the months of the last year first, then from the last month read', () => {
    const first = chesscomPlan(NEW_CURSOR, NOW)
    expect(first.maxGames).toBe(500)
    expect(first.overwrite).toBe(false)
    expect(first.includeMonth('https://api.chess.com/pub/player/x/games/2025/10')).toBe(true)
    expect(first.includeMonth('https://api.chess.com/pub/player/x/games/2025/09')).toBe(false)
    const later = chesscomPlan({ lastMonth: '2026/09', summaryVersion: 4 }, NOW)
    expect(later.maxGames).toBe(100)
    expect(later.includeMonth('https://api.chess.com/pub/player/x/games/2026/09')).toBe(true)
    expect(later.includeMonth('https://api.chess.com/pub/player/x/games/2026/10')).toBe(true)
    expect(later.includeMonth('https://api.chess.com/pub/player/x/games/2026/08')).toBe(false)
    expect(advanceChesscom(NOW)).toEqual({ lastMonth: '2026/10', summaryVersion: 4 })
    expect(monthKey('https://api.chess.com/pub/player/x/games/2026/10')).toBe('2026/10')
  })

  it('a visit syncs when any connected site is older than 15 minutes or never synced', () => {
    const ago = (min: number) => ({ last_synced_at: new Date(NOW - min * 60_000).toISOString() })
    expect(syncDueOnVisit([], NOW), 'nothing connected').toBe(false)
    expect(syncDueOnVisit([{ last_synced_at: null }], NOW), 'never synced').toBe(true)
    expect(syncDueOnVisit([ago(5)], NOW), 'synced 5 min ago').toBe(false)
    expect(syncDueOnVisit([ago(15)], NOW), 'exactly 15 min: still fresh').toBe(false)
    expect(syncDueOnVisit([ago(16)], NOW)).toBe(true)
    expect(syncDueOnVisit([ago(2), ago(40)], NOW), 'one site stale is enough').toBe(true)
    expect(syncDueOnVisit([ago(2), { last_synced_at: null }], NOW), 'a site never synced beside a fresh one').toBe(true)
  })

  it('a tab coming back checks again only once the oldest site it knows of is over 15 minutes old', () => {
    const at = (min: number) => new Date(NOW - min * 60_000).toISOString()
    const MIN = 60_000
    expect(checkDueOnReturn(null, NOW), 'never checked (a failed read, or back from Lichess)').toBe(true)
    expect(checkDueOnReturn({ syncedAt: [at(5)], checkedAt: NOW - 5 * MIN }, NOW), 'synced 5 min ago').toBe(false)
    expect(checkDueOnReturn({ syncedAt: [at(15)], checkedAt: NOW - MIN }, NOW), 'exactly 15 min: still fresh').toBe(false)
    expect(checkDueOnReturn({ syncedAt: [at(16)], checkedAt: NOW - MIN }, NOW), 'stale since the last check').toBe(true)
    expect(checkDueOnReturn({ syncedAt: [at(2), at(20)], checkedAt: NOW - MIN }, NOW), 'one site stale is enough').toBe(true)
    expect(checkDueOnReturn({ syncedAt: [null], checkedAt: NOW - MIN }, NOW), 'a site never synced').toBe(true)
    // No site times (nothing connected, or after the tab's own sync, timed by its finish): 15 minutes after that.
    expect(checkDueOnReturn({ syncedAt: [], checkedAt: NOW - 10 * MIN }, NOW)).toBe(false)
    expect(checkDueOnReturn({ syncedAt: [], checkedAt: NOW - 16 * MIN }, NOW)).toBe(true)
  })

  it('staleness and rows', () => {
    expect(isStale(null, NOW, VISIT_SYNC_AFTER_MS)).toBe(true)
    expect(isStale(new Date(NOW - 10 * 60_000).toISOString(), NOW, VISIT_SYNC_AFTER_MS)).toBe(false)
    expect(isStale(new Date(NOW - 60 * 60_000).toISOString(), NOW, VISIT_SYNC_AFTER_MS)).toBe(true)
    const rows = gameRows('u1', 'lichess', {
      abc: { source: 'lichess', playedAt: NOW, openingId: 'italian', side: 'white', bandId: '1000-1200', result: 'win', inBookPlies: 6, leftFirst: 'line-ended', atKey: null, atPly: null, playedSan: null, taughtSan: null, nodeId: null, needed: [], moves: [] },
    })
    expect(rows[0]).toMatchObject({ user_id: 'u1', id: 'abc', platform: 'lichess', played_at: new Date(NOW).toISOString() })
  })
})
