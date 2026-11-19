import type { GameSummary } from '../progress/progress'

/**
 * The server sync's pure parts (profiles spec, ticket 03): what to ask each site for, given the connection's
 * cursor, and how the cursor moves on. The first sync of a connection reaches back a year or 500 games; later
 * ones only what is new. Shared by the functions and their tests; the browser only asks the server to sync.
 *
 * Two versions decide what an app update owes a connection's stored games (fast-sync 06, ADR 0010):
 * - a cursor behind SUMMARY_VERSION (none: every connection from before game analysis) owes the re-match: the
 *   server matches the stored games again from their stored moves and asks the site for nothing (`rematchAll`,
 *   src/games/import.ts). Only when a stored game inside the first-sync window has no moves does it fall back to
 *   the re-read;
 * - a cursor behind WINDOW_VERSION owes the re-read: the first-sync window (these two constants) from the site
 *   again, overwriting the stored summaries. Games in no opening were never stored, so only the site has them.
 */
export const FIRST_SYNC_DAYS = 365
export const FIRST_SYNC_GAMES = 500
/**
 * The summaries' shape the cursor's games were stored with: 2 = with speed, clock and ratings; 5 = matched at
 * three levels again (one-tree 01); 6 = matched on each opening's one tree, with no level (one-tree 03, ADR 0008).
 * It exceeds production's 4 (the reverted auto-level app stored 3 and 4 with games at six levels), so every
 * connection's next sync re-matches its games here; the comparison is `<`, so each step must exceed what any
 * deployed app wrote.
 */
export const SUMMARY_VERSION = 6
/**
 * Which games the cursor's sync could store: bump it only when the set of matchable games grows (an opening is
 * added), so each connection reads its first-sync window from the site again. A cursor without it counts as current.
 */
export const WINDOW_VERSION = 1
export const LATER_SYNC_GAMES = 100
/**
 * A first sync (and the re-read) runs in chunks, one a call (fast-sync 08): one Chess.com month, or this many
 * Lichess games. An estimate of about 5 seconds a call at the export's unauthenticated pace.
 */
export const BACKFILL_LICHESS_GAMES = 100
export const VISIT_SYNC_AFTER_MS = 2 * 60_000 // a visit or a tab's return syncs a site older than this (ADR 0010)
export const SYNC_THROTTLE_MS = 10_000 // a connection synced within this is not worked again (per connection, never shown)
export const FAILURE_HOLD_MS = 3_000 // a connection whose last attempt failed waits this long, doubling with each failure in a row…
export const FAILURE_HOLD_MAX_MS = 2 * 60_000 // …up to this

/** What a connection remembers between syncs. */
interface Cursor {
  summaryVersion?: number // absent: stored before game analysis (behind every version)
  windowVersion?: number // absent: current
  failures?: number // sync attempts failed in a row (absent: none); a sync that works drops it
}
/**
 * Where a first sync (or the re-read) stands while its older chunks are still to come (fast-sync 08): `floor` is
 * where the window ends, `left` the games still allowed of FIRST_SYNC_GAMES, `overwrite` set on the re-read.
 * Gone once the last chunk is read; until then the connection's `last_synced_at` stays null.
 */
interface Backfill {
  left: number
  overwrite?: true
}
export interface LichessBackfill extends Backfill {
  // ms: the next chunk asks for games up to this, the time of the oldest one read. Not a millisecond less: whether
  // the export's `until` includes that instant or not, no game is passed over; at worst the oldest game comes
  // again, and is skipped as stored.
  until: number
  floor: number // ms
}
export interface ChesscomBackfill extends Backfill {
  before: string // 'YYYY/MM': the oldest month read; the next chunk is the newest month older than it
  floor: string // 'YYYY/MM'
}
export interface LichessCursor extends Cursor {
  since?: number // ms: fetch games after this
  backfill?: LichessBackfill
}
export interface ChesscomCursor extends Cursor {
  backfill?: ChesscomBackfill
  lastMonth?: string // 'YYYY/MM': the newest month read; later syncs read from here on
  /**
   * Each month's ETag by 'YYYY/MM', as Chess.com sent it (fast-sync 04): only for a month that was read to its
   * end and whose games were saved, and only while a later sync can read that month. Absent on older cursors.
   */
  etags?: Record<string, string>
}

/** How many months a later sync reads at most; a cursor never holds more ETags than that (in practice one: the current month's). */
const LATER_SYNC_MONTHS = 3

/** A new connection's cursor: nothing read yet, and nothing to re-match or read again. */
export const NEW_CURSOR: LichessCursor & ChesscomCursor = { summaryVersion: SUMMARY_VERSION, windowVersion: WINDOW_VERSION }

/** Whether the connection's stored games were matched by an older app: its next sync re-matches them first. */
export const rematchDue = (cursor: Cursor): boolean => (cursor.summaryVersion ?? 1) < SUMMARY_VERSION

/** Whether the connection owes the re-read: its next sync reads the first-sync window again, over the stored games. */
export const rereadDue = (cursor: Cursor): boolean => (cursor.windowVersion ?? WINDOW_VERSION) < WINDOW_VERSION

const DAY_MS = 86_400_000

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isMonth = (v: unknown): v is string => typeof v === 'string' && /^\d{4}\/\d{2}$/.test(v)

/** The Lichess backfill a cursor holds, when it is one (the cursor is jsonb: anything may be in it). */
export function lichessBackfill(cursor: { backfill?: unknown }): LichessBackfill | undefined {
  const b = cursor.backfill as Partial<LichessBackfill> | null | undefined
  return b && isCount(b.until) && isCount(b.floor) && isCount(b.left) && b.left > 0 ? { until: b.until, floor: b.floor, left: b.left, ...(b.overwrite === true ? { overwrite: true } : {}) } : undefined
}

/** The Chess.com backfill a cursor holds, when it is one. */
export function chesscomBackfill(cursor: { backfill?: unknown }): ChesscomBackfill | undefined {
  const b = cursor.backfill as Partial<ChesscomBackfill> | null | undefined
  return b && isMonth(b.before) && isMonth(b.floor) && isCount(b.left) && b.left > 0 ? { before: b.before, floor: b.floor, left: b.left, ...(b.overwrite === true ? { overwrite: true } : {}) } : undefined
}

/** Whether the connection is in the middle of a first sync or a re-read: its next call reads the next chunk, and nothing else. */
export const backfillPending = (platform: 'lichess' | 'chesscom', cursor: { backfill?: unknown }): boolean =>
  (platform === 'lichess' ? lichessBackfill(cursor) : chesscomBackfill(cursor)) !== undefined

/** A chunk of a first sync or a re-read: where its window ends and how many games it may still find. */
interface Chunk {
  floor: number
  left: number
}

export interface LichessPlan {
  since: number
  until?: number // a later chunk: only games up to here
  max: number
  overwrite: boolean
  chunk?: Chunk // a chunk of a first sync or a re-read; absent on a later sync
}

/**
 * What to ask Lichess for: the cursor's pending chunk (up to BACKFILL_LICHESS_GAMES games between its floor and
 * `until`); else, on a first sync or the re-read, the first chunk (the newest games of the last year); else what
 * is new since the cursor. `reread`: the first-sync window again, overwriting (the cursor owes it, or the caller
 * found stored games without moves).
 */
export function lichessPlan(cursor: LichessCursor, now: number, reread = rereadDue(cursor)): LichessPlan {
  const pending = lichessBackfill(cursor)
  if (pending) {
    const { until, floor, left } = pending
    return { since: floor, until, max: Math.min(BACKFILL_LICHESS_GAMES, left), overwrite: pending.overwrite === true, chunk: { floor, left } }
  }
  if (cursor.since === undefined || reread) {
    const floor = now - FIRST_SYNC_DAYS * DAY_MS
    return { since: floor, max: BACKFILL_LICHESS_GAMES, overwrite: reread, chunk: { floor, left: FIRST_SYNC_GAMES } }
  }
  return { since: cursor.since, max: LATER_SYNC_GAMES, overwrite: false }
}

/**
 * After a Lichess sync whose games were saved: `since` moves to the newest game fetched (the next request asks
 * for games after it). `fetched` is every game the site sent. After a chunk (`plan.chunk`) that came back full,
 * with games still allowed, the cursor gets the backfill for the next one; a short page, or the 500th game, ends
 * it. A later chunk keeps the versions the first one set.
 */
export function advanceLichess(cursor: LichessCursor, fetched: { playedAt: number }[], now: number, plan?: LichessPlan): LichessCursor {
  const newest = fetched.reduce((m, g) => Math.max(m, g.playedAt), cursor.since ?? 0)
  // Nothing fetched on a first sync: start from a year ago next time too, but don't rescan forever.
  const since = newest > 0 ? newest : now - FIRST_SYNC_DAYS * DAY_MS
  const versions = { summaryVersion: SUMMARY_VERSION, windowVersion: WINDOW_VERSION }
  if (!plan?.chunk) return { since, ...versions }
  const left = plan.chunk.left - fetched.length
  const more = fetched.length >= plan.max && left > 0
  const backfill: LichessBackfill | undefined = more
    ? { until: fetched.reduce((m, g) => Math.min(m, g.playedAt), Infinity), floor: plan.chunk.floor, left, ...(plan.overwrite ? { overwrite: true } : {}) }
    : undefined
  return { since, ...(plan.until === undefined ? versions : keptVersions(cursor)), ...(backfill ? { backfill } : {}) }
}

/** The versions a cursor holds, as a later chunk leaves them: a bump while the chunks ran is owed once they end. */
const keptVersions = (cursor: Cursor): Cursor => ({
  ...(cursor.summaryVersion === undefined ? {} : { summaryVersion: cursor.summaryVersion }),
  ...(cursor.windowVersion === undefined ? {} : { windowVersion: cursor.windowVersion }),
})

export const monthOf = (ms: number): string => {
  const d = new Date(ms)
  return `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

/** The entries of a stored `etags` that can be sent: non-empty strings. The cursor is jsonb, so anything may be in it. */
const validators = (etags: unknown): Record<string, string> =>
  etags !== null && typeof etags === 'object' ? Object.fromEntries(Object.entries(etags).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1] !== '')) : {}

export interface ChesscomPlan {
  includeMonth: (archiveUrl: string) => boolean
  maxGames: number
  maxMonths: number
  overwrite: boolean
  etags: Record<string, string>
  chunk?: { floor: string; left: number; first: boolean } // a chunk of a first sync or a re-read (`first`: its newest month)
}

/**
 * The Chess.com archive months to read (newest first), how many games at most, and the ETags to ask with
 * (`If-None-Match`, by month): the cursor's on a later sync, none on a first sync or the re-read (`reread`, as
 * for `lichessPlan`), which must see every game again. A first sync or a re-read is one month a call: the newest
 * month of the last year, then (the cursor's backfill) the newest month older than the last one read.
 */
export function chesscomPlan(cursor: ChesscomCursor, now: number, reread = rereadDue(cursor)): ChesscomPlan {
  const pending = chesscomBackfill(cursor)
  if (pending) {
    const { before, floor, left } = pending
    const includeMonth = (url: string) => monthKey(url) < before && monthKey(url) >= floor
    return { includeMonth, maxGames: left, maxMonths: 1, overwrite: pending.overwrite === true, etags: {}, chunk: { floor, left, first: false } }
  }
  if (cursor.lastMonth === undefined || reread) {
    const floor = monthOf(now - FIRST_SYNC_DAYS * DAY_MS)
    return { includeMonth: (url) => monthKey(url) >= floor, maxGames: FIRST_SYNC_GAMES, maxMonths: 1, overwrite: reread, etags: {}, chunk: { floor, left: FIRST_SYNC_GAMES, first: true } }
  }
  const last = cursor.lastMonth
  return { includeMonth: (url) => monthKey(url) >= last, maxGames: LATER_SYNC_GAMES, maxMonths: LATER_SYNC_MONTHS, overwrite: false, etags: validators(cursor.etags) }
}

/** 'YYYY/MM' from an archive URL (…/games/2026/09). */
export const monthKey = (archiveUrl: string): string => archiveUrl.split('/games/')[1] ?? ''

/**
 * After a Chess.com sync whose games were saved. `read` is what the reader reports for each month it asked for:
 * the ETag of a month read to its end (the one sent, on a 304), or null for a month cut short by the game cap
 * or answered with no ETag. Such a month loses its entry, so it is read plainly next time; an entry is kept only
 * from the new `lastMonth` on (the current month, so in practice one entry; never more than a later sync's
 * months). Never call it for a sync that failed: the old cursor stays whole.
 *
 * After a chunk (`chunk`: its plan, the `found` games it read and the `next` month the archives still list in the
 * window, null when none), the cursor gets the backfill for that month while games are still allowed; no month
 * left, or the 500th game, ends it. A later chunk keeps `lastMonth` and the versions the first one set.
 */
export function advanceChesscom(
  now: number,
  cursor: ChesscomCursor = {},
  read: Record<string, string | null> = {},
  chunk?: { plan: ChesscomPlan; found: number; next: string | null },
): ChesscomCursor {
  const part = chunk?.plan.chunk
  const later = part !== undefined && !part.first
  const lastMonth = later ? (cursor.lastMonth ?? monthOf(now)) : monthOf(now)
  const kept = Object.entries({ ...validators(cursor.etags), ...read })
    .filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== '' && entry[0] >= lastMonth)
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .slice(0, LATER_SYNC_MONTHS)
    .reverse()
  const left = part ? part.left - (chunk?.found ?? 0) : 0
  const next = chunk?.next ?? null
  const before = Object.keys(read).sort()[0] // the month this chunk read
  const backfill: ChesscomBackfill | undefined =
    part && next !== null && before !== undefined && left > 0 ? { before, floor: part.floor, left, ...(chunk?.plan.overwrite ? { overwrite: true } : {}) } : undefined
  return {
    lastMonth,
    ...(later ? keptVersions(cursor) : { summaryVersion: SUMMARY_VERSION, windowVersion: WINDOW_VERSION }),
    ...(kept.length > 0 ? { etags: Object.fromEntries(kept) } : {}),
    ...(backfill ? { backfill } : {}),
  }
}

/** A connection's sync times. `last_attempt_at` (migration 0005) is absent or null on a row from before it. */
export interface SyncTimes {
  last_synced_at: string | null
  last_attempt_at?: string | null // when the server last started a sync of the site, worked or not
  last_error: string | null
}

/** How long a connection waits after its `failures`th failed attempt in a row: 3 s, 6 s, 12 s… up to 2 minutes. */
export const failureHoldMs = (failures: number): number => Math.min(FAILURE_HOLD_MAX_MS, FAILURE_HOLD_MS * 2 ** (Math.min(Math.max(failures, 1), 16) - 1))

/** The cursor's count of failures in a row, as stored (jsonb: anything may be in it); 0 when it holds none. */
const failuresIn = (cursor: { failures?: unknown } | undefined): number => (typeof cursor?.failures === 'number' && cursor.failures >= 1 ? cursor.failures : 0)

/** The cursor a failed attempt leaves: as it was, with one more failure counted. */
export const failedCursor = (cursor: LichessCursor & ChesscomCursor): LichessCursor & ChesscomCursor => ({ ...cursor, failures: failuresIn(cursor) + 1 })

/**
 * The server's throttle, per connection (ADR 0010): whether a sync call leaves this site alone. A site that
 * synced (or whose sync started) within SYNC_THROTTLE_MS is held; one whose last attempt failed is held for
 * `failureHoldMs` from that attempt (stamped again when the failure is recorded) instead; one never synced, with no failure, is always worked. A failed row
 * with no `last_attempt_at` (the column not there yet) is never held.
 */
export function syncHeld(c: SyncTimes & { cursor?: { failures?: unknown } }, now: number): boolean {
  const attempted = c.last_attempt_at ? Date.parse(c.last_attempt_at) : null
  if (c.last_error !== null) return attempted !== null && now - attempted < failureHoldMs(failuresIn(c.cursor))
  if (c.last_synced_at === null) return false
  return now - Math.max(Date.parse(c.last_synced_at), attempted ?? 0) < SYNC_THROTTLE_MS
}

/**
 * When a site was last tried, for the browser's staleness: its last sync, or, while its last attempt failed, that
 * attempt, so a site that keeps failing is tried again by a visit every VISIT_SYNC_AFTER_MS, not on every load.
 */
export const lastTried = (c: SyncTimes): string | null => (c.last_error !== null && c.last_attempt_at ? c.last_attempt_at : c.last_synced_at)

/** Whether a site is due a sync: never synced, or not within `afterMs`. */
export const isStale = (lastSyncedAt: string | null, now: number, afterMs: number): boolean =>
  lastSyncedAt === null || now - Date.parse(lastSyncedAt) > afterMs

/** The rows to insert for freshly matched games. */
export function gameRows(userId: string, platform: 'lichess' | 'chesscom', games: Record<string, GameSummary>) {
  return Object.entries(games).map(([id, summary]) => ({
    user_id: userId,
    id,
    platform,
    played_at: new Date(summary.playedAt).toISOString(),
    summary,
  }))
}

/**
 * Whether a visit should start a sync (ADR 0004, 0010): some connected site was never tried, or not within
 * VISIT_SYNC_AFTER_MS (`lastTried`). Nothing connected: no.
 */
export const syncDueOnVisit = (connections: SyncTimes[], now: number): boolean => connections.some((c) => isStale(lastTried(c), now, VISIT_SYNC_AFTER_MS))

/**
 * What a tab last learned of its sites, as of `checkedAt`: when each was last tried (`lastTried`) at its visit check, or none
 * (nothing connected; a failed read; or the tab's own sync, or Profile's after Lichess, timed on the tab's clock).
 */
export interface KnownSync {
  triedAt: (string | null)[]
  checkedAt: number
}

/**
 * Whether a tab coming back into view should run the visit check again (ADR 0004), decided from what it
 * already knows, with no read: some site it knows of is over VISIT_SYNC_AFTER_MS old (or never synced); with no
 * site times, VISIT_SYNC_AFTER_MS passed since `checkedAt`. Never checked (`null`): yes.
 */
export const checkDueOnReturn = (known: KnownSync | null, now: number): boolean => {
  if (known === null) return true
  if (known.triedAt.length === 0) return now - known.checkedAt > VISIT_SYNC_AFTER_MS
  return known.triedAt.some((at) => isStale(at, now, VISIT_SYNC_AFTER_MS))
}
