import { fetchAllPages } from '../../src/account/paging'
import { readChesscom } from '../../src/games/chesscom'
import { matchAll, rematchAll, rereadNeeded } from '../../src/games/import'
import type { StoredGame } from '../../src/games/import'
import { readLichess } from '../../src/games/lichess'
import { advanceChesscom, advanceLichess, backfillPending, chesscomPlan, gameRows, lichessBackfill, lichessPlan, failedCursor, monthOf, rematchDue, rereadDue, SUMMARY_VERSION, syncHeld } from '../../src/games/sync'
import type { ChesscomCursor, LichessCursor } from '../../src/games/sync'
import type { OpeningId } from '../../src/openings'
import type { GameSummary } from '../../src/progress/progress'
import type { OpeningTree } from '../../src/tree/types'
import { connectionsOf } from './connect'
import type { Connection } from './connect'
import type { Deps } from './deps'
import { HttpError } from './http'

/**
 * Syncing an account's connected sites (profiles spec, ticket 03): per connection, fetch what is new, match
 * it with the shared matcher against the trees, insert the summaries, move the cursor; errors land on the
 * connection and never stop the others. `last_synced_at` and the cursor move only when a site's games were
 * fetched and stored: a site that failed keeps both and gets `last_error`. When a site's state itself can't be
 * written, the sync finishes the other sites and then fails as a whole (`SyncStateError`, a 500), since nothing
 * stored would say so. A Chess.com month is asked for with the ETag the cursor holds for it (fast-sync 04), so a
 * sync with nothing new is the archives list and one 304.
 *
 * The throttle is per connection (fast-sync 05, `syncHeld` in src/games/sync.ts): a call works every site that
 * didn't sync within 10 seconds and returns the held ones as they are; `skipped` only when it worked none. Each
 * attempt starts by stamping `last_attempt_at` (migration 0005), and a failure counts itself in the cursor
 * (`failures`), so a site that keeps failing waits 3 seconds, then twice as long each time up to 2 minutes.
 * Before the migration is applied the stamp is left out: the sync works, and a failing site is not held back.
 *
 * A cursor behind SUMMARY_VERSION (fast-sync 06): the connection's stored games are re-matched first, from their
 * stored moves, and the ones whose summary changed written in one write; the site is asked for nothing but the
 * sync that follows in the same call. Once that write worked the cursor keeps the new version even if the site
 * then fails. Two cases read the first-sync window from the site again instead, upserting over the stored
 * summaries (`overwrite`): a stored game inside that window without moves (the fallback, in place of the
 * re-match), and a cursor behind WINDOW_VERSION (src/games/sync.ts).
 *
 * The answer carries the game rows the call wrote (fast-sync 07), new and rewritten, so the browser merges them
 * and reads nothing: at most ANSWER_GAMES_MAX, beyond which `games` is left out and `reload` set. A throttled
 * answer has neither: it worked nothing and can't say what another tab's sync stored.
 *
 * A first sync, and the re-read, run in chunks, one a call (fast-sync 08): one Chess.com month, or 100 Lichess
 * games, newest first. The cursor keeps the place (`backfill`), so any tab, device or old client carries on; a
 * call does one unit of work per connection, the pending chunk if there is one, else the sync of what is new.
 * `last_synced_at` is null until the last chunk is read (also on a re-read, which had one), so the throttle never
 * holds a chunk back and every visit is due. A chunk that fails leaves the cursor at it, with the error on the
 * connection. The answer says `more` while a connection it worked, and that didn't fail, has chunks left, and
 * each such connection carries `next`, the month its next chunk reads.
 */
export interface SyncResult {
  connections: SyncedConnection[]
  added: number
  changed: number // stored games rewritten by this sync (the re-match, or the re-read)
  skipped: boolean // throttled: no connection was worked
  games?: SyncedGame[] // the rows this call added or rewrote, each once, as they now are
  reload?: true // more rows than the answer carries: the browser reads the games
  more?: true // a first sync or a re-read has chunks left: call again at once
}

/** A connection in the answer: mid-backfill, with the month ('YYYY/MM') its next chunk reads. */
export type SyncedConnection = Connection & { next?: string }

/** A game row as the answer carries it: what the browser's read of the games selects, and its site. */
export interface SyncedGame {
  id: string
  platform: 'lichess' | 'chesscom'
  summary: GameSummary
}

/** The most game rows an answer carries (decisions.md: a large re-match could pass Vercel's 4.5 MB response cap). */
export const ANSWER_GAMES_MAX = 200

type GameRow = ReturnType<typeof gameRows>[number]

export async function syncUser(deps: Deps, userId: string, loadTree: (id: OpeningId) => Promise<OpeningTree>): Promise<SyncResult> {
  const connections = await connectionsOf(deps, userId)
  const now = deps.now()
  const held = new Set(connections.filter((c) => syncHeld(c, now)))
  if (connections.length > 0 && held.size === connections.length) return { connections, added: 0, changed: 0, skipped: true }

  let added = 0
  let changed = 0
  const written = new Map<string, SyncedGame>() // by id: a game re-matched and then read again is carried once, as it ends up
  const out: SyncedConnection[] = []
  let unsaved: SyncStateError | null = null
  for (const c of connections) {
    if (held.has(c)) {
      out.push(c)
      continue
    }
    try {
      out.push(
        await syncConnection(deps, c, loadTree, (rows, n, rewritten) => {
          for (const { id, platform, summary } of rows) written.set(id, { id, platform, summary })
          added += n
          changed += rewritten
        }),
      )
    } catch (e) {
      if (!(e instanceof SyncStateError)) throw e
      unsaved ??= e // the other sites still get their turn
    }
  }
  if (unsaved) throw unsaved
  const carried: Pick<SyncResult, 'games' | 'reload'> = written.size > ANSWER_GAMES_MAX ? { reload: true } : { games: [...written.values()] }
  // Only a connection this call worked: a failed one waits out its hold, and the next visit takes it up.
  const more = out.some((c) => c.next !== undefined)
  return { connections: out, added, changed, skipped: false, ...carried, ...(more ? { more } : {}) }
}

/** A connection's sync state (cursor, last sync, last error) could not be written: the sync can't claim anything. */
export class SyncStateError extends HttpError {}

const SITE = { lichess: 'Lichess', chesscom: 'Chess.com' } as const

async function saveState(deps: Deps, next: Connection): Promise<void> {
  const { error } = await deps.supabase.from('connections').upsert(next, { onConflict: 'user_id,platform' })
  if (error) throw new SyncStateError(500, `could not save the sync state of ${SITE[next.platform]}: ${error.message}`)
}

/** PostgREST's answer to a write naming a column the table doesn't have (migration 0005 not applied yet). */
const noAttemptColumn = (error: { code?: string; message: string }): boolean => error.code === 'PGRST204' && error.message.includes('last_attempt_at')

/**
 * Marks the start of a sync attempt on the connection's row, before any site is asked: a call that dies mid-way
 * still leaves it, and a second call within the throttle leaves a site that has synced before alone. Resolves to
 * the connection with the stamp; when the column isn't there (or PostgREST doesn't know of it yet), without the
 * field, so the state's write names no such column either.
 */
async function stampAttempt(deps: Deps, c: Connection, now: number): Promise<Connection> {
  const last_attempt_at = new Date(now).toISOString()
  const { error } = await deps.supabase.from('connections').update({ last_attempt_at }).eq('user_id', c.user_id).eq('platform', c.platform)
  if (!error) return { ...c, last_attempt_at }
  if (noAttemptColumn(error)) {
    const { last_attempt_at: unknown, ...rest } = c
    void unknown
    return rest
  }
  throw new SyncStateError(500, `could not save the sync state of ${SITE[c.platform]}: ${error.message}`)
}

/** Every stored id, paged past the project's row cap (ordered by the key, so pages neither overlap nor skip); the first page asks for the exact count, so the read ends without an empty page. */
async function knownIds(deps: Deps, userId: string, platform: 'lichess' | 'chesscom'): Promise<Set<string>> {
  const rows = await fetchAllPages(async (from, to, first) => {
    const { data, error, count } = await deps.supabase.from('games').select('id', first ? { count: 'exact' } : undefined).eq('user_id', userId).eq('platform', platform).order('id').range(from, to)
    if (error) throw new HttpError(500, `could not read the stored games: ${error.message}`)
    return { rows: (data ?? []) as { id: string }[], total: count }
  })
  return new Set(rows.map((g) => g.id))
}

/** Every stored game of a site with its summary, paged as `knownIds` is: what a re-match reads in place of the ids alone. */
async function storedGames(deps: Deps, userId: string, platform: 'lichess' | 'chesscom'): Promise<StoredGame[]> {
  return fetchAllPages(async (from, to, first) => {
    const { data, error, count } = await deps.supabase.from('games').select('id,summary', first ? { count: 'exact' } : undefined).eq('user_id', userId).eq('platform', platform).order('id').range(from, to)
    if (error) throw new HttpError(500, `could not read the stored games: ${error.message}`)
    return { rows: (data ?? []) as StoredGame[], total: count }
  })
}

/**
 * One site's sync. Resolves to the connection as it now is: synced, or as it was with the failure in
 * `last_error`. Throws a `SyncStateError` when that state could not be written.
 */
export async function syncConnection(
  deps: Deps,
  asRead: Connection,
  loadTree: (id: OpeningId) => Promise<OpeningTree>,
  wrote: (rows: GameRow[], added: number, changed: number) => void, // called once the rows are saved: how many were new, how many rewritten
): Promise<SyncedConnection> {
  const now = deps.now()
  const c = await stampAttempt(deps, asRead, now)
  let from = c.cursor as LichessCursor & ChesscomCursor // what a failure leaves: the cursor as it was, but for a re-match that was saved
  let next: Connection
  let nextMonth: string | undefined
  try {
    let known: Set<string>
    let reread = rereadDue(from)
    const rematched = new Set<string>()
    // Mid-backfill the call reads its chunk and nothing else: a re-match that came due meanwhile waits for the end.
    if (!backfillPending(c.platform, from) && rematchDue(from)) {
      const stored = await storedGames(deps, c.user_id, c.platform)
      known = new Set(stored.map((g) => g.id))
      if (rereadNeeded(stored, now)) reread = true
      else {
        const rows = gameRows(c.user_id, c.platform, await rematchAll(stored, loadTree, c.platform))
        await saveGames(deps, rows, true)
        for (const row of rows) rematched.add(row.id)
        wrote(rows, 0, rows.length)
        from = { ...from, summaryVersion: SUMMARY_VERSION }
      }
    } else known = await knownIds(deps, c.user_id, c.platform)

    let cursor: LichessCursor | ChesscomCursor
    let rows: GameRow[]
    let overwrite: boolean
    if (c.platform === 'lichess') {
      const plan = lichessPlan(from, now, reread)
      overwrite = plan.overwrite
      const read = await readLichess(c.username, plan, deps.fetch)
      // Stored games are dropped by id before any replay (none on the re-read, which rewrites them).
      const { games } = await matchAll(overwrite ? read.games : read.games.filter((g) => !known.has(g.id)), loadTree, 'lichess')
      rows = gameRows(c.user_id, 'lichess', games)
      cursor = advanceLichess(from, read.played, now, plan)
      const pending = lichessBackfill(cursor)
      if (pending) nextMonth = monthOf(pending.until)
    } else {
      const plan = chesscomPlan(from, now, reread)
      overwrite = plan.overwrite
      // A month whose stored ETag still holds answers 304 and is skipped; the months' ETags move with the
      // cursor, below, only once the games are saved.
      const read = await readChesscom(c.username, overwrite ? new Set() : known, deps.fetch, plan)
      const { games } = await matchAll(read.games, loadTree, 'chesscom')
      rows = gameRows(c.user_id, 'chesscom', games)
      cursor = advanceChesscom(now, from, read.etags, plan.chunk ? { plan, found: read.games.length, next: read.next } : undefined)
      if (cursor.backfill && read.next !== null) nextMonth = read.next
    }
    await saveGames(deps, rows, overwrite)
    const stored = rows.filter((r) => known.has(r.id)) // a rewritten game isn't a new one
    wrote(rows, rows.length - stored.length, overwrite ? stored.filter((r) => !rematched.has(r.id)).length : 0)
    // Synced only once the last chunk is read: until then the site reads as never synced.
    next = { ...c, cursor: cursor as Record<string, unknown>, last_synced_at: nextMonth === undefined ? new Date(now).toISOString() : null, last_error: null }
  } catch (e) {
    // Not synced: the last sync's time and the cursor's place on the site stay, so the next sync reads the same
    // games again; only a re-match that was saved keeps its version (`from`). The failure is counted, for the hold.
    // The hold runs from the failure itself: a site that took 20 seconds to fail still waits its 3 afterwards.
    const failedAt = 'last_attempt_at' in c ? { last_attempt_at: new Date(deps.now()).toISOString() } : {}
    next = { ...c, ...failedAt, cursor: failedCursor(from) as Record<string, unknown>, last_error: e instanceof Error ? e.message : 'sync failed' }
  }
  await saveState(deps, next)
  return next.last_error === null && nextMonth !== undefined ? { ...next, next: nextMonth } : next
}

/** Writes game rows in one write: over the stored ones (`overwrite`), or leaving a stored one as it is. */
async function saveGames(deps: Deps, rows: GameRow[], overwrite: boolean): Promise<void> {
  if (rows.length === 0) return
  const { error } = await deps.supabase.from('games').upsert(rows, { onConflict: 'user_id,id', ignoreDuplicates: !overwrite })
  if (error) throw new HttpError(500, `could not save the games: ${error.message}`)
}
