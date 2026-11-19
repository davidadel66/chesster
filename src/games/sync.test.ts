import { describe, expect, it } from 'vitest'
import { advanceChesscom, advanceLichess, backfillPending, checkDueOnReturn, chesscomBackfill, chesscomPlan, lichessBackfill, FAILURE_HOLD_MAX_MS, FAILURE_HOLD_MS, failedCursor, failureHoldMs, gameRows, isStale, lastTried, lichessPlan, monthKey, NEW_CURSOR, rematchDue, rereadDue, SUMMARY_VERSION, SYNC_THROTTLE_MS, syncDueOnVisit, syncHeld, VISIT_SYNC_AFTER_MS, WINDOW_VERSION } from './sync'

const NOW = Date.UTC(2026, 9, 9, 12)
const DAY = 86_400_000

describe('sync plans', () => {
  it('Lichess: a year and 500 games first, then from the cursor, 100 at a time; the cursor moves to the newest game', () => {
    expect(lichessPlan(NEW_CURSOR, NOW)).toEqual({ since: NOW - 365 * DAY, max: 100, overwrite: false, chunk: { floor: NOW - 365 * DAY, left: 500 } })
    expect(lichessPlan({ since: 123, summaryVersion: 6, windowVersion: 1 }, NOW)).toEqual({ since: 123, max: 100, overwrite: false })
    expect(advanceLichess(NEW_CURSOR, [{ playedAt: 10 }, { playedAt: 30 }, { playedAt: 20 }], NOW)).toEqual({ since: 30, summaryVersion: 6, windowVersion: 1 })
    expect(advanceLichess({ since: 50, summaryVersion: 6, windowVersion: 1 }, [{ playedAt: 30 }], NOW)).toEqual({ since: 50, summaryVersion: 6, windowVersion: 1 })
    expect(advanceLichess(NEW_CURSOR, [], NOW)).toEqual({ since: NOW - 365 * DAY, summaryVersion: 6, windowVersion: 1 })
  })

  it('a cursor behind WINDOW_VERSION, or a re-read asked for (stored games without moves), reads the first-sync window again, overwriting', () => {
    // Lichess: the window again, whatever the cursor says, and the cursor keeps its place.
    expect(lichessPlan({ since: 123, summaryVersion: 6, windowVersion: 0 }, NOW)).toEqual({ since: NOW - 365 * DAY, max: 100, overwrite: true, chunk: { floor: NOW - 365 * DAY, left: 500 } })
    expect(lichessPlan({ since: 123 }, NOW, true)).toEqual({ since: NOW - 365 * DAY, max: 100, overwrite: true, chunk: { floor: NOW - 365 * DAY, left: 500 } })
    expect(advanceLichess({ since: NOW - 10, windowVersion: 0 }, [{ playedAt: NOW - 100 }], NOW)).toEqual({ since: NOW - 10, summaryVersion: 6, windowVersion: 1 })
    // Chess.com: the last year's months, 500 games, not only from the last month read.
    for (const again of [chesscomPlan({ lastMonth: '2026/09', windowVersion: 0 }, NOW), chesscomPlan({ lastMonth: '2026/09' }, NOW, true)]) {
      expect(again.overwrite).toBe(true)
      expect(again.maxGames).toBe(500)
      expect(again.includeMonth('https://api.chess.com/pub/player/x/games/2025/10')).toBe(true)
      expect(again.includeMonth('https://api.chess.com/pub/player/x/games/2025/09')).toBe(false)
    }
    expect(chesscomPlan({ lastMonth: '2026/09', summaryVersion: 6, windowVersion: 1 }, NOW).overwrite).toBe(false)
  })

  it('the summaries are at version 6, above the 5 the three-level app of one-tree 01 would store (one-tree 03); the window is at its first version', () => {
    expect(SUMMARY_VERSION).toBe(6)
    expect(WINDOW_VERSION).toBe(1)
  })

  it.each([undefined, 2, 3, 4, 5])('a version-%s cursor (none: from before game analysis; 4 by the six-level app, 5 at three levels) owes a re-match, not a read of its site: the plan is the later sync’s (fast-sync 06)', (summaryVersion) => {
    expect(rematchDue({ summaryVersion })).toBe(true)
    expect(rereadDue({ summaryVersion }), 'no windowVersion counts as current').toBe(false)
    expect(lichessPlan({ since: 123, summaryVersion }, NOW)).toEqual({ since: 123, max: 100, overwrite: false })
    const plan = chesscomPlan({ lastMonth: '2026/09', summaryVersion }, NOW)
    expect(plan.overwrite).toBe(false)
    expect(plan.maxGames).toBe(100)
    expect(plan.includeMonth('https://api.chess.com/pub/player/x/games/2026/08')).toBe(false)
    expect(advanceLichess({ since: NOW - 10, summaryVersion }, [{ playedAt: NOW - 100 }], NOW)).toEqual({ since: NOW - 10, summaryVersion: 6, windowVersion: 1 })
    expect(advanceChesscom(NOW)).toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1 })
  })

  it('a current cursor owes neither', () => {
    expect(rematchDue(NEW_CURSOR)).toBe(false)
    expect(rereadDue(NEW_CURSOR)).toBe(false)
    expect(rereadDue({ windowVersion: 0 })).toBe(true)
    expect(NEW_CURSOR).toEqual({ summaryVersion: 6, windowVersion: 1 })
  })

  it('Chess.com: the months of the last year first, then from the last month read', () => {
    const first = chesscomPlan(NEW_CURSOR, NOW)
    expect(first.maxGames).toBe(500)
    expect(first.overwrite).toBe(false)
    expect(first.includeMonth('https://api.chess.com/pub/player/x/games/2025/10')).toBe(true)
    expect(first.includeMonth('https://api.chess.com/pub/player/x/games/2025/09')).toBe(false)
    const later = chesscomPlan({ lastMonth: '2026/09', summaryVersion: 6, windowVersion: 1 }, NOW)
    expect(later.maxGames).toBe(100)
    expect(later.includeMonth('https://api.chess.com/pub/player/x/games/2026/09')).toBe(true)
    expect(later.includeMonth('https://api.chess.com/pub/player/x/games/2026/10')).toBe(true)
    expect(later.includeMonth('https://api.chess.com/pub/player/x/games/2026/08')).toBe(false)
    expect(advanceChesscom(NOW)).toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1 })
    expect(monthKey('https://api.chess.com/pub/player/x/games/2026/10')).toBe('2026/10')
  })

  it('Chess.com ETags: sent only on a later sync, never on a first sync or the re-read', () => {
    const etags = { '2026/10': 'W/"oct"', '2026/09': '"sep"' }
    expect(chesscomPlan({ lastMonth: '2026/09', summaryVersion: 6, windowVersion: 1, etags }, NOW).etags, 'verbatim, weak validators included').toEqual(etags)
    expect(chesscomPlan({ lastMonth: '2026/09', summaryVersion: 6, windowVersion: 1 }, NOW).etags, 'a cursor from before ETags').toEqual({})
    expect(chesscomPlan({ summaryVersion: 6, windowVersion: 1, etags }, NOW).etags, 'a first sync').toEqual({})
    expect(chesscomPlan({ lastMonth: '2026/09', summaryVersion: 6, windowVersion: 0, etags }, NOW).etags, 'the re-read').toEqual({})
    expect(chesscomPlan({ lastMonth: '2026/09', etags }, NOW, true).etags, 'the re-read for stored games without moves').toEqual({})
    expect(chesscomPlan({ lastMonth: '2026/09', summaryVersion: 5, etags }, NOW).etags, 'a cursor owing only the re-match asks as a later sync does').toEqual(etags)
    // Stored jsonb that isn't a validator is never sent, and never kept.
    const odd = { '2026/10': '"oct"', '2026/11': null, '2026/12': 7, '2027/01': '' } as unknown as Record<string, string>
    expect(chesscomPlan({ lastMonth: '2026/09', summaryVersion: 6, windowVersion: 1, etags: odd }, NOW).etags).toEqual({ '2026/10': '"oct"' })
    expect(chesscomPlan({ lastMonth: '2026/09', summaryVersion: 6, windowVersion: 1, etags: 'nope' as unknown as Record<string, string> }, NOW).etags).toEqual({})
    expect(advanceChesscom(NOW, { lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: odd }, {}).etags).toEqual({ '2026/10': '"oct"' })
  })

  it('Chess.com ETags: a month read to its end replaces its entry, a month cut short or with no ETag loses it, and only months a later sync can read are kept', () => {
    const cursor = { lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: { '2026/10': '"old"' } }
    expect(advanceChesscom(NOW, cursor, { '2026/10': '"new"' })).toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: { '2026/10': '"new"' } })
    expect(advanceChesscom(NOW, cursor, { '2026/10': '"old"' }), 'a 304 keeps it').toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: { '2026/10': '"old"' } })
    // Cut short by the game cap, or a 200 with no ETag header: no entry, so the next read is plain.
    expect(advanceChesscom(NOW, cursor, { '2026/10': null })).toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1 })
    expect('etags' in advanceChesscom(NOW, cursor, { '2026/10': null }), 'no empty field').toBe(false)
    // The month's turn: October was read from September's cursor; September is behind the new lastMonth.
    expect(advanceChesscom(NOW, { lastMonth: '2026/09', summaryVersion: 6, windowVersion: 1, etags: { '2026/09': '"sep"' } }, { '2026/09': '"sep"', '2026/10': '"oct"' })).toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: { '2026/10': '"oct"' } })
    // An entry for a month that wasn't asked for this time stays while a later sync can read it; never more than three.
    expect(advanceChesscom(NOW, { ...cursor, etags: { '2026/11': '"nov"' } }, { '2026/10': '"oct"' }).etags).toEqual({ '2026/10': '"oct"', '2026/11': '"nov"' })
    const many = advanceChesscom(NOW, cursor, { '2026/10': '"a"', '2026/11': '"b"', '2026/12': '"c"', '2027/01': '"d"' }).etags
    expect(many, 'the three newest').toEqual({ '2026/11': '"b"', '2026/12': '"c"', '2027/01': '"d"' })
  })

  it('a visit syncs when any connected site is older than 2 minutes or never synced', () => {
    const ago = (sec: number) => ({ last_synced_at: new Date(NOW - sec * 1000).toISOString(), last_error: null })
    const never = { last_synced_at: null, last_error: null }
    expect(syncDueOnVisit([], NOW), 'nothing connected').toBe(false)
    expect(syncDueOnVisit([never], NOW), 'never synced').toBe(true)
    expect(syncDueOnVisit([ago(119)], NOW), 'synced 1 min 59 s ago').toBe(false)
    expect(syncDueOnVisit([ago(120)], NOW), 'exactly 2 min: still fresh').toBe(false)
    expect(syncDueOnVisit([ago(121)], NOW), 'synced 2 min 1 s ago').toBe(true)
    expect(syncDueOnVisit([ago(30), ago(2400)], NOW), 'one site stale is enough').toBe(true)
    expect(syncDueOnVisit([ago(30), never], NOW), 'a site never synced beside a fresh one').toBe(true)
  })

  it('a site whose last attempt failed is due again 2 minutes after that attempt, not on every visit', () => {
    const iso = (sec: number) => new Date(NOW - sec * 1000).toISOString()
    const failed = (attemptSec: number | null, syncedSec: number | null = 3600) => ({
      last_synced_at: syncedSec === null ? null : iso(syncedSec),
      last_error: 'Lichess did not answer',
      ...(attemptSec === null ? {} : { last_attempt_at: iso(attemptSec) }),
    })
    expect(syncDueOnVisit([failed(30)], NOW), 'failed 30 s ago').toBe(false)
    expect(syncDueOnVisit([failed(30, null)], NOW), 'never synced, failed 30 s ago').toBe(false)
    expect(syncDueOnVisit([failed(121)], NOW), 'failed 2 min 1 s ago').toBe(true)
    expect(syncDueOnVisit([failed(null)], NOW), 'no attempt time (the column is not there yet): by its last sync').toBe(true)
    expect(syncDueOnVisit([{ ...failed(null), last_attempt_at: null }], NOW), 'a null attempt time').toBe(true)
    // Only a failure counts the attempt: a first sync still under way in small calls stays due.
    expect(syncDueOnVisit([{ last_synced_at: null, last_error: null, last_attempt_at: iso(5) }], NOW)).toBe(true)
    expect(lastTried(failed(30))).toBe(iso(30))
    expect(lastTried({ last_synced_at: iso(600), last_error: null, last_attempt_at: iso(5) })).toBe(iso(600))
  })

  it('a tab coming back checks again only once the oldest site it knows of is over 2 minutes old', () => {
    const at = (sec: number) => new Date(NOW - sec * 1000).toISOString()
    const SEC = 1000
    expect(checkDueOnReturn(null, NOW), 'never checked (a failed read, or back from Lichess)').toBe(true)
    expect(checkDueOnReturn({ triedAt: [at(119)], checkedAt: NOW - 119 * SEC }, NOW), 'synced 1 min 59 s ago').toBe(false)
    expect(checkDueOnReturn({ triedAt: [at(120)], checkedAt: NOW - 60 * SEC }, NOW), 'exactly 2 min: still fresh').toBe(false)
    expect(checkDueOnReturn({ triedAt: [at(121)], checkedAt: NOW - 60 * SEC }, NOW), 'synced 2 min 1 s ago').toBe(true)
    expect(checkDueOnReturn({ triedAt: [at(30), at(1200)], checkedAt: NOW - 60 * SEC }, NOW), 'one site stale is enough').toBe(true)
    expect(checkDueOnReturn({ triedAt: [null], checkedAt: NOW - 60 * SEC }, NOW), 'a site never synced').toBe(true)
    // No site times (nothing connected, or after the tab's own sync, timed by its finish): 2 minutes after that.
    expect(checkDueOnReturn({ triedAt: [], checkedAt: NOW - 119 * SEC }, NOW)).toBe(false)
    expect(checkDueOnReturn({ triedAt: [], checkedAt: NOW - 121 * SEC }, NOW)).toBe(true)
  })

  it('the throttle holds a connection synced within 10 seconds; one never synced is always worked', () => {
    const iso = (ms: number) => new Date(NOW - ms).toISOString()
    const synced = (ms: number) => ({ last_synced_at: iso(ms), last_attempt_at: iso(ms), last_error: null })
    expect(SYNC_THROTTLE_MS).toBe(10_000)
    expect(VISIT_SYNC_AFTER_MS).toBe(120_000)
    expect(syncHeld(synced(5_000), NOW)).toBe(true)
    expect(syncHeld(synced(9_999), NOW)).toBe(true)
    expect(syncHeld(synced(10_000), NOW)).toBe(false)
    expect(syncHeld({ last_synced_at: iso(5_000), last_error: null }, NOW), 'a row without the attempt column').toBe(true)
    expect(syncHeld({ last_synced_at: null, last_error: null }, NOW), 'never synced').toBe(false)
    expect(syncHeld({ last_synced_at: null, last_attempt_at: iso(1_000), last_error: null }, NOW), 'never synced, a call under way or cut short').toBe(false)
    expect(syncHeld({ last_synced_at: iso(600_000), last_attempt_at: iso(4_000), last_error: null }, NOW), 'an attempt that started 4 s ago and has not landed').toBe(true)
  })

  it('a failed attempt holds its connection 3 seconds, doubling with each failure in a row up to 2 minutes', () => {
    const iso = (ms: number) => new Date(NOW - ms).toISOString()
    const failed = (ms: number, failures?: unknown) => ({ last_synced_at: iso(3_600_000), last_attempt_at: iso(ms), last_error: 'Lichess did not answer', cursor: failures === undefined ? {} : { failures } })
    expect([1, 2, 3, 4, 5, 6, 7, 8, 50].map(failureHoldMs)).toEqual([3_000, 6_000, 12_000, 24_000, 48_000, 96_000, 120_000, 120_000, 120_000])
    expect(failureHoldMs(0), 'never less than the first hold').toBe(FAILURE_HOLD_MS)
    expect(failureHoldMs(1e9)).toBe(FAILURE_HOLD_MAX_MS)
    expect(syncHeld(failed(1_000, 1), NOW), 'failed 1 s ago').toBe(true)
    expect(syncHeld(failed(4_000, 1), NOW), 'failed 4 s ago').toBe(false)
    expect(syncHeld(failed(4_000, 2), NOW), 'the second failure in a row waits 6 s').toBe(true)
    expect(syncHeld(failed(7_000, 2), NOW)).toBe(false)
    expect(syncHeld(failed(119_000, 20), NOW)).toBe(true)
    expect(syncHeld(failed(121_000, 20), NOW), 'never longer than 2 minutes').toBe(false)
    expect(syncHeld(failed(1_000), NOW), 'no count in the cursor: the first hold').toBe(true)
    expect(syncHeld(failed(4_000, 'many'), NOW), 'a count that is no number: the first hold').toBe(false)
    expect(syncHeld({ last_synced_at: iso(1_000), last_error: 'x' }, NOW), 'failed, with no attempt time (the column is not there yet): not held').toBe(false)
    expect(syncHeld({ last_synced_at: null, last_attempt_at: iso(1_000), last_error: 'x' }, NOW), 'a first sync that failed 1 s ago').toBe(true)
    expect(failedCursor({ since: 5 })).toEqual({ since: 5, failures: 1 })
    expect(failedCursor({ since: 5, failures: 3 })).toEqual({ since: 5, failures: 4 })
    expect(advanceLichess(failedCursor({ since: 5 }), [], NOW), 'a sync that works drops the count').not.toHaveProperty('failures')
    expect(advanceChesscom(NOW, failedCursor({ lastMonth: '2026/10' }))).not.toHaveProperty('failures')
  })

  it('staleness and rows', () => {
    expect(isStale(null, NOW, VISIT_SYNC_AFTER_MS)).toBe(true)
    expect(isStale(new Date(NOW - 60_000).toISOString(), NOW, VISIT_SYNC_AFTER_MS)).toBe(false)
    expect(isStale(new Date(NOW - 60 * 60_000).toISOString(), NOW, VISIT_SYNC_AFTER_MS)).toBe(true)
    const rows = gameRows('u1', 'lichess', {
      abc: { source: 'lichess', playedAt: NOW, openingId: 'italian', side: 'white', result: 'win', inBookPlies: 6, leftFirst: 'line-ended', atKey: null, atPly: null, playedSan: null, taughtSan: null, nodeId: null, needed: [], moves: [] },
    })
    expect(rows[0]).toMatchObject({ user_id: 'u1', id: 'abc', platform: 'lichess', played_at: new Date(NOW).toISOString() })
  })
})

describe('a first sync in chunks (fast-sync 08)', () => {
  const FLOOR = NOW - 365 * DAY
  const page = (n: number, newest: number) => Array.from({ length: n }, (_, i) => ({ playedAt: newest - i * 1000 }))

  it('Lichess: a full first page leaves a backfill from its oldest game; `since` is the newest game', () => {
    const plan = lichessPlan(NEW_CURSOR, NOW)
    const cursor = advanceLichess(NEW_CURSOR, page(100, NOW - 5000), NOW, plan)
    expect(cursor).toEqual({ since: NOW - 5000, summaryVersion: 6, windowVersion: 1, backfill: { until: NOW - 5000 - 99_000, floor: FLOOR, left: 400 } })
    expect(backfillPending('lichess', cursor)).toBe(true)
    // The next chunk: between the floor and `until`, 100 at most.
    expect(lichessPlan(cursor, NOW + 9000)).toEqual({ since: FLOOR, until: NOW - 104_000, max: 100, overwrite: false, chunk: { floor: FLOOR, left: 400 } })
  })

  it('Lichess: a short page ends it; so does the 500th game; a later chunk never moves `since` back', () => {
    const first = lichessPlan(NEW_CURSOR, NOW)
    expect(advanceLichess(NEW_CURSOR, page(99, NOW - 5000), NOW, first), 'a short first page').toEqual({ since: NOW - 5000, summaryVersion: 6, windowVersion: 1 })
    const mid = { since: NOW - 5000, summaryVersion: 6, windowVersion: 1, backfill: { until: NOW - DAY, floor: FLOOR, left: 150 } }
    const second = advanceLichess(mid, page(100, NOW - DAY), NOW, lichessPlan(mid, NOW))
    expect(second).toEqual({ since: NOW - 5000, summaryVersion: 6, windowVersion: 1, backfill: { until: NOW - DAY - 99_000, floor: FLOOR, left: 50 } })
    const last = lichessPlan(second, NOW)
    expect(last.max, 'only the games still allowed').toBe(50)
    expect(advanceLichess(second, page(50, NOW - 2 * DAY), NOW, last), 'the 500th game').toEqual({ since: NOW - 5000, summaryVersion: 6, windowVersion: 1 })
    expect(advanceLichess(mid, page(40, NOW - DAY), NOW, lichessPlan(mid, NOW)), 'a short page').toEqual({ since: NOW - 5000, summaryVersion: 6, windowVersion: 1 })
  })

  it('Lichess: the re-read runs in the same chunks, overwriting to its end, and drops the failures counted', () => {
    const owed = { since: NOW - 10, summaryVersion: 6, windowVersion: 0, failures: 2 }
    const plan = lichessPlan(owed, NOW)
    expect(plan).toMatchObject({ max: 100, overwrite: true })
    const cursor = advanceLichess(owed, page(100, NOW - 5000), NOW, plan)
    expect(cursor).toEqual({ since: NOW - 10, summaryVersion: 6, windowVersion: 1, backfill: { until: NOW - 104_000, floor: FLOOR, left: 400, overwrite: true } })
    expect(lichessPlan(cursor, NOW).overwrite).toBe(true)
  })

  it('a later chunk keeps the versions its cursor has: a bump while the chunks ran is owed once they end', () => {
    const behind = { since: NOW - 5000, summaryVersion: 5, windowVersion: 1, backfill: { until: NOW - DAY, floor: FLOOR, left: 150 } }
    expect(advanceLichess(behind, page(3, NOW - DAY), NOW, lichessPlan(behind, NOW))).toEqual({ since: NOW - 5000, summaryVersion: 5, windowVersion: 1 })
    const month = { lastMonth: '2026/10', summaryVersion: 5, backfill: { before: '2026/10', floor: '2025/10', left: 400 } }
    expect(advanceChesscom(NOW, month, { '2026/09': '"sep"' }, { plan: chesscomPlan(month, NOW), found: 3, next: null })).toEqual({ lastMonth: '2026/10', summaryVersion: 5 })
  })

  it('Chess.com: one month a call, the newest of the year first, then the newest month older than the one read', () => {
    const url = (m: string) => `https://api.chess.com/pub/player/x/games/${m}`
    const first = chesscomPlan(NEW_CURSOR, NOW)
    expect(first).toMatchObject({ maxMonths: 1, maxGames: 500, overwrite: false, etags: {}, chunk: { floor: '2025/10', left: 500, first: true } })
    const cursor = advanceChesscom(NOW, NEW_CURSOR, { '2026/10': '"oct"' }, { plan: first, found: 30, next: '2026/08' })
    expect(cursor).toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: { '2026/10': '"oct"' }, backfill: { before: '2026/10', floor: '2025/10', left: 470 } })
    expect(backfillPending('chesscom', cursor)).toBe(true)
    const second = chesscomPlan(cursor, NOW)
    expect(second).toMatchObject({ maxMonths: 1, maxGames: 470, overwrite: false, etags: {}, chunk: { floor: '2025/10', left: 470, first: false } })
    expect(['2026/10', '2026/09', '2026/08', '2025/10', '2025/09'].map((m) => second.includeMonth(url(m)))).toEqual([false, true, true, true, false])
    // The month read was August (September has no archive): `before` moves to it; an old month's ETag is not kept.
    const third = advanceChesscom(NOW + 5000, cursor, { '2026/08': '"aug"' }, { plan: second, found: 70, next: '2026/07' })
    expect(third).toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: { '2026/10': '"oct"' }, backfill: { before: '2026/08', floor: '2025/10', left: 400 } })
  })

  it('Chess.com: no month left ends it; so does the 500th game; a window with no month never starts one', () => {
    const first = chesscomPlan(NEW_CURSOR, NOW)
    expect(advanceChesscom(NOW, NEW_CURSOR, {}, { plan: first, found: 0, next: null }), 'no archive in the window').toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1 })
    expect(advanceChesscom(NOW, NEW_CURSOR, { '2026/10': null }, { plan: first, found: 500, next: '2026/09' }), 'the cap, in the first month').toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1 })
    const mid = { lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, backfill: { before: '2026/03', floor: '2025/10', left: 20 } }
    const plan = chesscomPlan(mid, NOW)
    expect(advanceChesscom(NOW, mid, { '2026/02': '"feb"' }, { plan, found: 5, next: null }), 'the last month').toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1 })
    expect(advanceChesscom(NOW, mid, { '2026/02': null }, { plan, found: 20, next: '2026/01' }), 'the 500th game').toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1 })
  })

  it('Chess.com: the re-read runs in the same chunks, overwriting to its end; `lastMonth` stays where the first chunk put it', () => {
    const owed = { lastMonth: '2026/09', summaryVersion: 6, windowVersion: 0, etags: { '2026/09': '"sep"' } }
    const first = chesscomPlan(owed, NOW)
    expect(first).toMatchObject({ overwrite: true, maxMonths: 1, etags: {} })
    const cursor = advanceChesscom(NOW, owed, { '2026/10': '"oct"' }, { plan: first, found: 10, next: '2026/09' })
    expect(cursor).toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: { '2026/10': '"oct"' }, backfill: { before: '2026/10', floor: '2025/10', left: 490, overwrite: true } })
    const next = chesscomPlan(cursor, Date.UTC(2026, 10, 2))
    expect(next.overwrite).toBe(true)
    // A month's turn mid-way: the later chunks don't move `lastMonth` past months no sync has read.
    expect(advanceChesscom(Date.UTC(2026, 10, 2), cursor, { '2026/09': '"sep-2"' }, { plan: next, found: 1, next: null })).toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: { '2026/10': '"oct"' } })
  })

  it('a stored backfill that isn’t one is none (the cursor is jsonb)', () => {
    for (const odd of [null, 7, 'x', {}, { until: '1', floor: 2, left: 3 }, { until: 1, floor: 2, left: 0 }, { before: '2026/10', floor: 'x', left: 3 }]) {
      expect(lichessBackfill({ backfill: odd })).toBeUndefined()
      expect(chesscomBackfill({ backfill: odd })).toBeUndefined()
    }
    expect(backfillPending('lichess', {})).toBe(false)
    expect(lichessPlan({ since: 123, summaryVersion: 6, windowVersion: 1, backfill: { before: '2026/10', floor: '2025/10', left: 3 } as never }, NOW)).toEqual({ since: 123, max: 100, overwrite: false })
  })
})
