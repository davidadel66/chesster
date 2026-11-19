import { describe, expect, it } from 'vitest'
import { advanceChesscom, advanceLichess, checkDueOnReturn, chesscomPlan, gameRows, isStale, lichessPlan, monthKey, NEW_CURSOR, SUMMARY_VERSION, syncDueOnVisit, VISIT_SYNC_AFTER_MS } from './sync'

const NOW = Date.UTC(2026, 9, 9, 12)
const DAY = 86_400_000

describe('sync plans', () => {
  it('Lichess: a year and 500 games first, then from the cursor, 100 at a time; the cursor moves to the newest game', () => {
    expect(lichessPlan(NEW_CURSOR, NOW)).toEqual({ since: NOW - 365 * DAY, max: 500, overwrite: false })
    expect(lichessPlan({ since: 123, summaryVersion: 6 }, NOW)).toEqual({ since: 123, max: 100, overwrite: false })
    expect(advanceLichess(NEW_CURSOR, [{ playedAt: 10 }, { playedAt: 30 }, { playedAt: 20 }], NOW)).toEqual({ since: 30, summaryVersion: 6 })
    expect(advanceLichess({ since: 50, summaryVersion: 6 }, [{ playedAt: 30 }], NOW)).toEqual({ since: 50, summaryVersion: 6 })
    expect(advanceLichess(NEW_CURSOR, [], NOW)).toEqual({ since: NOW - 365 * DAY, summaryVersion: 6 })
  })

  it('a cursor without summaryVersion (every connection from before game analysis) re-reads the first-sync window once, overwriting', () => {
    // Lichess: the window again, whatever the cursor says, and the cursor keeps its place.
    expect(lichessPlan({ since: 123 }, NOW)).toEqual({ since: NOW - 365 * DAY, max: 500, overwrite: true })
    expect(lichessPlan({}, NOW)).toEqual({ since: NOW - 365 * DAY, max: 500, overwrite: true })
    expect(advanceLichess({ since: NOW - 10 }, [{ playedAt: NOW - 100 }], NOW)).toEqual({ since: NOW - 10, summaryVersion: 6 })
    // Chess.com: the last year's months, 500 games, not only from the last month read.
    const again = chesscomPlan({ lastMonth: '2026/09' }, NOW)
    expect(again.overwrite).toBe(true)
    expect(again.maxGames).toBe(500)
    expect(again.includeMonth('https://api.chess.com/pub/player/x/games/2025/10')).toBe(true)
    expect(again.includeMonth('https://api.chess.com/pub/player/x/games/2025/09')).toBe(false)
    expect(chesscomPlan({ lastMonth: '2026/09', summaryVersion: 6 }, NOW).overwrite).toBe(false)
  })

  it('the summaries are at version 6, above the 5 the three-level app of one-tree 01 would store (one-tree 03)', () => {
    expect(SUMMARY_VERSION).toBe(6)
  })

  it.each([2, 3, 4, 5])('a version-%i cursor (stored by an earlier app: 4 by the six-level one, 5 at three levels) re-reads the first-sync window once, overwriting, matched on the one tree (one-tree 03)', (summaryVersion) => {
    expect(lichessPlan({ since: 123, summaryVersion }, NOW)).toEqual({ since: NOW - 365 * DAY, max: 500, overwrite: true })
    expect(chesscomPlan({ lastMonth: '2026/09', summaryVersion }, NOW).overwrite).toBe(true)
    expect(advanceLichess({ since: NOW - 10, summaryVersion }, [{ playedAt: NOW - 100 }], NOW)).toEqual({ since: NOW - 10, summaryVersion: 6 })
    expect(advanceChesscom(NOW)).toEqual({ lastMonth: '2026/10', summaryVersion: 6 })
  })

  it('Chess.com: the months of the last year first, then from the last month read', () => {
    const first = chesscomPlan(NEW_CURSOR, NOW)
    expect(first.maxGames).toBe(500)
    expect(first.overwrite).toBe(false)
    expect(first.includeMonth('https://api.chess.com/pub/player/x/games/2025/10')).toBe(true)
    expect(first.includeMonth('https://api.chess.com/pub/player/x/games/2025/09')).toBe(false)
    const later = chesscomPlan({ lastMonth: '2026/09', summaryVersion: 6 }, NOW)
    expect(later.maxGames).toBe(100)
    expect(later.includeMonth('https://api.chess.com/pub/player/x/games/2026/09')).toBe(true)
    expect(later.includeMonth('https://api.chess.com/pub/player/x/games/2026/10')).toBe(true)
    expect(later.includeMonth('https://api.chess.com/pub/player/x/games/2026/08')).toBe(false)
    expect(advanceChesscom(NOW)).toEqual({ lastMonth: '2026/10', summaryVersion: 6 })
    expect(monthKey('https://api.chess.com/pub/player/x/games/2026/10')).toBe('2026/10')
  })

  it('Chess.com ETags: sent only on a later sync, never on a first sync or the re-read', () => {
    const etags = { '2026/10': 'W/"oct"', '2026/09': '"sep"' }
    expect(chesscomPlan({ lastMonth: '2026/09', summaryVersion: 6, etags }, NOW).etags, 'verbatim, weak validators included').toEqual(etags)
    expect(chesscomPlan({ lastMonth: '2026/09', summaryVersion: 6 }, NOW).etags, 'a cursor from before ETags').toEqual({})
    expect(chesscomPlan({ summaryVersion: 6, etags }, NOW).etags, 'a first sync').toEqual({})
    expect(chesscomPlan({ lastMonth: '2026/09', summaryVersion: 5, etags }, NOW).etags, 'the re-read').toEqual({})
    expect(chesscomPlan({ lastMonth: '2026/09', etags }, NOW).etags, 'the re-read of a cursor with no version').toEqual({})
    // Stored jsonb that isn't a validator is never sent, and never kept.
    const odd = { '2026/10': '"oct"', '2026/11': null, '2026/12': 7, '2027/01': '' } as unknown as Record<string, string>
    expect(chesscomPlan({ lastMonth: '2026/09', summaryVersion: 6, etags: odd }, NOW).etags).toEqual({ '2026/10': '"oct"' })
    expect(chesscomPlan({ lastMonth: '2026/09', summaryVersion: 6, etags: 'nope' as unknown as Record<string, string> }, NOW).etags).toEqual({})
    expect(advanceChesscom(NOW, { lastMonth: '2026/10', summaryVersion: 6, etags: odd }, {}).etags).toEqual({ '2026/10': '"oct"' })
  })

  it('Chess.com ETags: a month read to its end replaces its entry, a month cut short or with no ETag loses it, and only months a later sync can read are kept', () => {
    const cursor = { lastMonth: '2026/10', summaryVersion: 6, etags: { '2026/10': '"old"' } }
    expect(advanceChesscom(NOW, cursor, { '2026/10': '"new"' })).toEqual({ lastMonth: '2026/10', summaryVersion: 6, etags: { '2026/10': '"new"' } })
    expect(advanceChesscom(NOW, cursor, { '2026/10': '"old"' }), 'a 304 keeps it').toEqual({ lastMonth: '2026/10', summaryVersion: 6, etags: { '2026/10': '"old"' } })
    // Cut short by the game cap, or a 200 with no ETag header: no entry, so the next read is plain.
    expect(advanceChesscom(NOW, cursor, { '2026/10': null })).toEqual({ lastMonth: '2026/10', summaryVersion: 6 })
    expect('etags' in advanceChesscom(NOW, cursor, { '2026/10': null }), 'no empty field').toBe(false)
    // The month's turn: October was read from September's cursor; September is behind the new lastMonth.
    expect(advanceChesscom(NOW, { lastMonth: '2026/09', summaryVersion: 6, etags: { '2026/09': '"sep"' } }, { '2026/09': '"sep"', '2026/10': '"oct"' })).toEqual({ lastMonth: '2026/10', summaryVersion: 6, etags: { '2026/10': '"oct"' } })
    // An entry for a month that wasn't asked for this time stays while a later sync can read it; never more than three.
    expect(advanceChesscom(NOW, { ...cursor, etags: { '2026/11': '"nov"' } }, { '2026/10': '"oct"' }).etags).toEqual({ '2026/10': '"oct"', '2026/11': '"nov"' })
    const many = advanceChesscom(NOW, cursor, { '2026/10': '"a"', '2026/11': '"b"', '2026/12': '"c"', '2027/01': '"d"' }).etags
    expect(many, 'the three newest').toEqual({ '2026/11': '"b"', '2026/12': '"c"', '2027/01': '"d"' })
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
      abc: { source: 'lichess', playedAt: NOW, openingId: 'italian', side: 'white', result: 'win', inBookPlies: 6, leftFirst: 'line-ended', atKey: null, atPly: null, playedSan: null, taughtSan: null, nodeId: null, needed: [], moves: [] },
    })
    expect(rows[0]).toMatchObject({ user_id: 'u1', id: 'abc', platform: 'lichess', played_at: new Date(NOW).toISOString() })
  })
})
