import { fetchAllPages } from '../../src/account/paging'
import { readChesscom } from '../../src/games/chesscom'
import { matchAll } from '../../src/games/import'
import { fetchGames } from '../../src/games/lichess'
import { advanceChesscom, advanceLichess, chesscomPlan, gameRows, lichessPlan, USER_SYNC_THROTTLE_MS } from '../../src/games/sync'
import type { ChesscomCursor, LichessCursor } from '../../src/games/sync'
import type { OpeningId } from '../../src/openings'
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
 * stored would say so. The user-triggered sync is throttled to once a minute (from the last sync that worked). A cursor from
 * before game analysis makes its sync the one re-import (`overwrite`, src/games/sync.ts): the first-sync window
 * again, stored games included, upserted over the old summaries. A Chess.com month is asked for with the ETag
 * the cursor holds for it (fast-sync 04), so a sync with nothing new is the archives list and one 304.
 */
export interface SyncResult {
  connections: Connection[]
  added: number
  changed: number // stored games rewritten by this sync (the re-import): the browser reads the games again
  skipped: boolean // throttled: nothing was fetched
}

export async function syncUser(deps: Deps, userId: string, loadTree: (id: OpeningId) => Promise<OpeningTree>): Promise<SyncResult> {
  const connections = await connectionsOf(deps, userId)
  const now = deps.now()
  const newest = connections.reduce((m, c) => Math.max(m, c.last_synced_at ? Date.parse(c.last_synced_at) : 0), 0)
  if (newest > 0 && now - newest < USER_SYNC_THROTTLE_MS) return { connections, added: 0, changed: 0, skipped: true }

  let added = 0
  let changed = 0
  const out: Connection[] = []
  let unsaved: SyncStateError | null = null
  for (const c of connections) {
    try {
      out.push(
        await syncConnection(deps, c, loadTree, (n, rewritten) => {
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
  return { connections: out, added, changed, skipped: false }
}

/** A connection's sync state (cursor, last sync, last error) could not be written: the sync can't claim anything. */
export class SyncStateError extends HttpError {}

const SITE = { lichess: 'Lichess', chesscom: 'Chess.com' } as const

async function saveState(deps: Deps, next: Connection): Promise<void> {
  const { error } = await deps.supabase.from('connections').upsert(next, { onConflict: 'user_id,platform' })
  if (error) throw new SyncStateError(500, `could not save the sync state of ${SITE[next.platform]}: ${error.message}`)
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

/**
 * One site's sync. Resolves to the connection as it now is: synced, or as it was with the failure in
 * `last_error`. Throws a `SyncStateError` when that state could not be written.
 */
export async function syncConnection(
  deps: Deps,
  c: Connection,
  loadTree: (id: OpeningId) => Promise<OpeningTree>,
  count: (added: number, changed: number) => void,
): Promise<Connection> {
  const now = deps.now()
  let next: Connection
  try {
    let cursor: LichessCursor | ChesscomCursor
    let rows: ReturnType<typeof gameRows>
    let overwrite: boolean
    const known = await knownIds(deps, c.user_id, c.platform)
    let skip: ReadonlySet<string> = known // the stored games not to read again (none on the re-import)
    if (c.platform === 'lichess') {
      const plan = lichessPlan(c.cursor as LichessCursor, now)
      overwrite = plan.overwrite
      if (overwrite) skip = new Set()
      const played = await fetchGames(c.username, plan.since, deps.fetch, plan.max)
      // Stored games are dropped by id before any replay.
      const { games } = await matchAll(played.filter((g) => !skip.has(g.id)), loadTree, 'lichess')
      rows = gameRows(c.user_id, 'lichess', games)
      cursor = advanceLichess(c.cursor as LichessCursor, played, now)
    } else {
      const plan = chesscomPlan(c.cursor as ChesscomCursor, now)
      overwrite = plan.overwrite
      if (overwrite) skip = new Set()
      // A month whose stored ETag still holds answers 304 and is skipped; the months' ETags move with the
      // cursor, below, only once the games are saved.
      const read = await readChesscom(c.username, skip, deps.fetch, plan)
      const { games } = await matchAll(read.games, loadTree, 'chesscom')
      rows = gameRows(c.user_id, 'chesscom', games)
      cursor = advanceChesscom(now, c.cursor as ChesscomCursor, read.etags)
    }
    if (rows.length > 0) {
      const { error } = await deps.supabase.from('games').upsert(rows, { onConflict: 'user_id,id', ignoreDuplicates: !overwrite })
      if (error) throw new HttpError(500, `could not save the games: ${error.message}`)
    }
    const stored = rows.filter((r) => known.has(r.id)).length // a rewritten game isn't a new one
    count(rows.length - stored, overwrite ? stored : 0)
    next = { ...c, cursor: cursor as Record<string, unknown>, last_synced_at: new Date(now).toISOString(), last_error: null }
  } catch (e) {
    // Not synced: the cursor and the last sync's time stay, so the next sync reads the same games again.
    next = { ...c, last_error: e instanceof Error ? e.message : 'sync failed' }
  }
  await saveState(deps, next)
  return next
}
