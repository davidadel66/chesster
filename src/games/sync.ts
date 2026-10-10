import type { GameSummary } from '../progress/progress'

/**
 * The server sync's pure parts (profiles spec, ticket 03): what to ask each site for, given the connection's
 * cursor, and how the cursor moves on. The first sync of a connection reaches back a year or 500 games; later
 * ones only what is new. Shared by the functions and their tests; the browser never syncs.
 */
export const FIRST_SYNC_DAYS = 365
export const FIRST_SYNC_GAMES = 500
export const LATER_SYNC_GAMES = 100
export const STALE_AFTER_MS = 55 * 60_000 // the cron's threshold
export const REFRESH_AFTER_MS = 10 * 60_000 // the Games page's threshold
export const USER_SYNC_THROTTLE_MS = 60_000

/** What a connection remembers between syncs. */
export interface LichessCursor {
  since?: number // ms: fetch games after this
}
export interface ChesscomCursor {
  lastMonth?: string // 'YYYY/MM': the newest month read; later syncs read from here on
}

const DAY_MS = 86_400_000

export function lichessPlan(cursor: LichessCursor, now: number): { since: number; max: number } {
  if (cursor.since === undefined) return { since: now - FIRST_SYNC_DAYS * DAY_MS, max: FIRST_SYNC_GAMES }
  return { since: cursor.since, max: LATER_SYNC_GAMES }
}

/** After a Lichess sync: `since` moves to the newest game fetched (the next request asks for games after it). */
export function advanceLichess(cursor: LichessCursor, fetched: { playedAt: number }[], now: number): LichessCursor {
  const newest = fetched.reduce((m, g) => Math.max(m, g.playedAt), cursor.since ?? 0)
  // Nothing fetched on a first sync: start from a year ago next time too, but don't rescan forever.
  return { since: newest > 0 ? newest : now - FIRST_SYNC_DAYS * DAY_MS }
}

const monthOf = (ms: number): string => {
  const d = new Date(ms)
  return `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

/** The Chess.com archive months to read (newest first), and how many games at most. */
export function chesscomPlan(cursor: ChesscomCursor, now: number): { includeMonth: (archiveUrl: string) => boolean; maxGames: number; maxMonths: number } {
  if (cursor.lastMonth === undefined) {
    const floor = monthOf(now - FIRST_SYNC_DAYS * DAY_MS)
    return { includeMonth: (url) => monthKey(url) >= floor, maxGames: FIRST_SYNC_GAMES, maxMonths: 13 }
  }
  const last = cursor.lastMonth
  return { includeMonth: (url) => monthKey(url) >= last, maxGames: LATER_SYNC_GAMES, maxMonths: 3 }
}

/** 'YYYY/MM' from an archive URL (…/games/2026/09). */
export const monthKey = (archiveUrl: string): string => archiveUrl.split('/games/')[1] ?? ''

export const advanceChesscom = (now: number): ChesscomCursor => ({ lastMonth: monthOf(now) })

/** Whether a connection is due for the cron (never synced, or older than the threshold). */
export const isStale = (lastSyncedAt: string | null, now: number, afterMs = STALE_AFTER_MS): boolean =>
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

/** Whether the Games page should refresh on open: a connection exists and none was synced within REFRESH_AFTER_MS. */
export function needsRefresh(connections: { last_synced_at: string | null }[], now: number): boolean {
  if (connections.length === 0) return false
  const newest = connections.reduce((m, c) => Math.max(m, c.last_synced_at ? Date.parse(c.last_synced_at) : 0), 0)
  return newest === 0 || now - newest > REFRESH_AFTER_MS
}
