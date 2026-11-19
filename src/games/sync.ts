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
export interface LichessCursor extends Cursor {
  since?: number // ms: fetch games after this
}
export interface ChesscomCursor extends Cursor {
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

/** What to ask Lichess for. `reread`: the first-sync window again, overwriting (the cursor owes it, or the caller found stored games without moves). */
export function lichessPlan(cursor: LichessCursor, now: number, reread = rereadDue(cursor)): { since: number; max: number; overwrite: boolean } {
  const overwrite = reread
  if (cursor.since === undefined || overwrite) return { since: now - FIRST_SYNC_DAYS * DAY_MS, max: FIRST_SYNC_GAMES, overwrite }
  return { since: cursor.since, max: LATER_SYNC_GAMES, overwrite }
}

/** After a Lichess sync: `since` moves to the newest game fetched (the next request asks for games after it). */
export function advanceLichess(cursor: LichessCursor, fetched: { playedAt: number }[], now: number): LichessCursor {
  const newest = fetched.reduce((m, g) => Math.max(m, g.playedAt), cursor.since ?? 0)
  // Nothing fetched on a first sync: start from a year ago next time too, but don't rescan forever.
  return { since: newest > 0 ? newest : now - FIRST_SYNC_DAYS * DAY_MS, summaryVersion: SUMMARY_VERSION, windowVersion: WINDOW_VERSION }
}

const monthOf = (ms: number): string => {
  const d = new Date(ms)
  return `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

/** The entries of a stored `etags` that can be sent: non-empty strings. The cursor is jsonb, so anything may be in it. */
const validators = (etags: unknown): Record<string, string> =>
  etags !== null && typeof etags === 'object' ? Object.fromEntries(Object.entries(etags).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1] !== '')) : {}

/**
 * The Chess.com archive months to read (newest first), how many games at most, and the ETags to ask with
 * (`If-None-Match`, by month): the cursor's on a later sync, none on a first sync or the re-read (`reread`, as
 * for `lichessPlan`), which must see every game again.
 */
export function chesscomPlan(
  cursor: ChesscomCursor,
  now: number,
  reread = rereadDue(cursor),
): { includeMonth: (archiveUrl: string) => boolean; maxGames: number; maxMonths: number; overwrite: boolean; etags: Record<string, string> } {
  const overwrite = reread
  if (cursor.lastMonth === undefined || overwrite) {
    const floor = monthOf(now - FIRST_SYNC_DAYS * DAY_MS)
    return { includeMonth: (url) => monthKey(url) >= floor, maxGames: FIRST_SYNC_GAMES, maxMonths: 13, overwrite, etags: {} }
  }
  const last = cursor.lastMonth
  return { includeMonth: (url) => monthKey(url) >= last, maxGames: LATER_SYNC_GAMES, maxMonths: LATER_SYNC_MONTHS, overwrite, etags: validators(cursor.etags) }
}

/** 'YYYY/MM' from an archive URL (…/games/2026/09). */
export const monthKey = (archiveUrl: string): string => archiveUrl.split('/games/')[1] ?? ''

/**
 * After a Chess.com sync whose games were saved. `read` is what the reader reports for each month it asked for:
 * the ETag of a month read to its end (the one sent, on a 304), or null for a month cut short by the game cap
 * or answered with no ETag. Such a month loses its entry, so it is read plainly next time; an entry is kept only
 * from the new `lastMonth` on (the current month, so in practice one entry; never more than a later sync's
 * months). Never call it for a sync that failed: the old cursor stays whole.
 */
export function advanceChesscom(now: number, cursor: ChesscomCursor = {}, read: Record<string, string | null> = {}): ChesscomCursor {
  const lastMonth = monthOf(now)
  const kept = Object.entries({ ...validators(cursor.etags), ...read })
    .filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== '' && entry[0] >= lastMonth)
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .slice(0, LATER_SYNC_MONTHS)
    .reverse()
  return { lastMonth, summaryVersion: SUMMARY_VERSION, windowVersion: WINDOW_VERSION, ...(kept.length > 0 ? { etags: Object.fromEntries(kept) } : {}) }
}

/** A connection's sync times. `last_attempt_at` (migration 0005) is absent or null on a row from before it. */
export interface SyncTimes {
  last_synced_at: string | null
  last_attempt_at?: string | null // when the server last started a sync of the site, worked or not
  last_error: string | null
}

/** How long a connection waits after its `failures`th failed attempt in a row: 3 s, 6 s, 12 s… up to 2 minutes. */
export const failureHoldMs = (failures: number): number => Math.min(FAILURE_HOLD_MAX_MS, FAILURE_HOLD_MS * 2 ** (Math.min(Math.max(failures, 1), 16) - 1))

/** The cursor's count of failures in a row, as stored (jsonb: anything may be in it); 1 when it holds none. */
const failuresOf = (cursor: { failures?: unknown } | undefined): number => (typeof cursor?.failures === 'number' && cursor.failures >= 1 ? cursor.failures : 1)

/** The cursor a failed attempt leaves: as it was, with one more failure counted. */
export const failedCursor = (cursor: LichessCursor & ChesscomCursor): LichessCursor & ChesscomCursor => ({ ...cursor, failures: (typeof cursor.failures === 'number' && cursor.failures >= 1 ? cursor.failures : 0) + 1 })

/**
 * The server's throttle, per connection (ADR 0010): whether a sync call leaves this site alone. A site that
 * synced (or whose sync started) within SYNC_THROTTLE_MS is held; one whose last attempt failed is held for
 * `failureHoldMs` from that attempt instead; one never synced, with no failure, is always worked. A failed row
 * with no `last_attempt_at` (the column not there yet) is never held.
 */
export function syncHeld(c: SyncTimes & { cursor?: { failures?: unknown } }, now: number): boolean {
  const attempted = c.last_attempt_at ? Date.parse(c.last_attempt_at) : null
  if (c.last_error !== null) return attempted !== null && now - attempted < failureHoldMs(failuresOf(c.cursor))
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
  syncedAt: (string | null)[]
  checkedAt: number
}

/**
 * Whether a tab coming back into view should run the visit check again (ADR 0004), decided from what it
 * already knows, with no read: some site it knows of is over VISIT_SYNC_AFTER_MS old (or never synced); with no
 * site times, VISIT_SYNC_AFTER_MS passed since `checkedAt`. Never checked (`null`): yes.
 */
export const checkDueOnReturn = (known: KnownSync | null, now: number): boolean => {
  if (known === null) return true
  if (known.syncedAt.length === 0) return now - known.checkedAt > VISIT_SYNC_AFTER_MS
  return known.syncedAt.some((at) => isStale(at, now, VISIT_SYNC_AFTER_MS))
}
