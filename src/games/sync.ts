import type { GameSummary } from '../progress/progress'

/**
 * The server sync's pure parts (profiles spec, ticket 03): what to ask each site for, given the connection's
 * cursor, and how the cursor moves on. The first sync of a connection reaches back a year or 500 games; later
 * ones only what is new. Shared by the functions and their tests; the browser only asks the server to sync.
 *
 * The one re-import (game analysis, ticket 02): a cursor older than SUMMARY_VERSION (none: every connection
 * from before game analysis) reads the first-sync window again and overwrites the stored summaries, so old
 * games get their moves, time control and ratings; the window is these two constants, for both.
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
export const LATER_SYNC_GAMES = 100
export const VISIT_SYNC_AFTER_MS = 15 * 60_000 // a visit syncs a site older than this (ADR 0004)
export const USER_SYNC_THROTTLE_MS = 60_000

/** What a connection remembers between syncs. */
interface Cursor {
  summaryVersion?: number // absent: stored before game analysis (re-import once)
}
export interface LichessCursor extends Cursor {
  since?: number // ms: fetch games after this
}
export interface ChesscomCursor extends Cursor {
  lastMonth?: string // 'YYYY/MM': the newest month read; later syncs read from here on
}

/** A new connection's cursor: nothing read yet, and nothing to re-import. */
export const NEW_CURSOR: LichessCursor & ChesscomCursor = { summaryVersion: SUMMARY_VERSION }

/** Whether the connection still owes the one re-import: its next sync's games overwrite the stored ones. */
export const reimportDue = (cursor: Cursor): boolean => (cursor.summaryVersion ?? 1) < SUMMARY_VERSION

const DAY_MS = 86_400_000

export function lichessPlan(cursor: LichessCursor, now: number): { since: number; max: number; overwrite: boolean } {
  const overwrite = reimportDue(cursor)
  if (cursor.since === undefined || overwrite) return { since: now - FIRST_SYNC_DAYS * DAY_MS, max: FIRST_SYNC_GAMES, overwrite }
  return { since: cursor.since, max: LATER_SYNC_GAMES, overwrite }
}

/** After a Lichess sync: `since` moves to the newest game fetched (the next request asks for games after it). */
export function advanceLichess(cursor: LichessCursor, fetched: { playedAt: number }[], now: number): LichessCursor {
  const newest = fetched.reduce((m, g) => Math.max(m, g.playedAt), cursor.since ?? 0)
  // Nothing fetched on a first sync: start from a year ago next time too, but don't rescan forever.
  return { since: newest > 0 ? newest : now - FIRST_SYNC_DAYS * DAY_MS, summaryVersion: SUMMARY_VERSION }
}

const monthOf = (ms: number): string => {
  const d = new Date(ms)
  return `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

/** The Chess.com archive months to read (newest first), and how many games at most. */
export function chesscomPlan(
  cursor: ChesscomCursor,
  now: number,
): { includeMonth: (archiveUrl: string) => boolean; maxGames: number; maxMonths: number; overwrite: boolean } {
  const overwrite = reimportDue(cursor)
  if (cursor.lastMonth === undefined || overwrite) {
    const floor = monthOf(now - FIRST_SYNC_DAYS * DAY_MS)
    return { includeMonth: (url) => monthKey(url) >= floor, maxGames: FIRST_SYNC_GAMES, maxMonths: 13, overwrite }
  }
  const last = cursor.lastMonth
  return { includeMonth: (url) => monthKey(url) >= last, maxGames: LATER_SYNC_GAMES, maxMonths: 3, overwrite }
}

/** 'YYYY/MM' from an archive URL (…/games/2026/09). */
export const monthKey = (archiveUrl: string): string => archiveUrl.split('/games/')[1] ?? ''

export const advanceChesscom = (now: number): ChesscomCursor => ({ lastMonth: monthOf(now), summaryVersion: SUMMARY_VERSION })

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
 * Whether a visit should start a sync (ADR 0004): some connected site was never synced, or not within
 * VISIT_SYNC_AFTER_MS. Nothing connected: no.
 */
export const syncDueOnVisit = (connections: { last_synced_at: string | null }[], now: number): boolean =>
  connections.some((c) => isStale(c.last_synced_at, now, VISIT_SYNC_AFTER_MS))

/**
 * What a tab last learned of its sites, as of `checkedAt`: their `last_synced_at` from its visit check, or none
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
