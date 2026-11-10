import { fetchAllPages } from '../../src/account/paging'
import { fetchChesscomGames } from '../../src/games/chesscom'
import { matchAll } from '../../src/games/import'
import { fetchGames } from '../../src/games/lichess'
import { advanceChesscom, advanceLichess, chesscomPlan, gameRows, isStale, lichessPlan, USER_SYNC_THROTTLE_MS } from '../../src/games/sync'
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
 * connection and never stop the others. The user-triggered sync is throttled to once a minute. A cursor from
 * before game analysis makes its sync the one re-import (`overwrite`, src/games/sync.ts): the first-sync window
 * again, stored games included, upserted over the old summaries.
 */
export interface SyncResult {
  connections: Connection[]
  added: number
  skipped: boolean // throttled: nothing was fetched
}

export async function syncUser(deps: Deps, userId: string, loadTree: (id: OpeningId) => Promise<OpeningTree>, force = false): Promise<SyncResult> {
  const connections = await connectionsOf(deps, userId)
  const now = deps.now()
  const newest = connections.reduce((m, c) => Math.max(m, c.last_synced_at ? Date.parse(c.last_synced_at) : 0), 0)
  if (!force && newest > 0 && now - newest < USER_SYNC_THROTTLE_MS) return { connections, added: 0, skipped: true }

  let added = 0
  const out: Connection[] = []
  for (const c of connections) {
    out.push(await syncConnection(deps, c, loadTree, (n) => (added += n)))
  }
  return { connections: out, added, skipped: false }
}

/** Every stored id, paged past the project's row cap (ordered by the key, so pages neither overlap nor skip). */
async function knownIds(deps: Deps, userId: string, platform: 'lichess' | 'chesscom'): Promise<Set<string>> {
  const rows = await fetchAllPages(async (from, to) => {
    const { data, error } = await deps.supabase.from('games').select('id').eq('user_id', userId).eq('platform', platform).order('id').range(from, to)
    if (error) throw new HttpError(500, `could not read the stored games: ${error.message}`)
    return (data ?? []) as { id: string }[]
  })
  return new Set(rows.map((g) => g.id))
}

export async function syncConnection(
  deps: Deps,
  c: Connection,
  loadTree: (id: OpeningId) => Promise<OpeningTree>,
  count: (n: number) => void,
): Promise<Connection> {
  const now = deps.now()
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
      const { games } = await matchAll(played.filter((g) => !skip.has(g.id)), loadTree, 'lichess')
      rows = gameRows(c.user_id, 'lichess', games)
      cursor = advanceLichess(c.cursor as LichessCursor, played, now)
    } else {
      const plan = chesscomPlan(c.cursor as ChesscomCursor, now)
      overwrite = plan.overwrite
      if (overwrite) skip = new Set()
      const played = await fetchChesscomGames(c.username, skip, deps.fetch, plan)
      const { games } = await matchAll(played, loadTree, 'chesscom')
      rows = gameRows(c.user_id, 'chesscom', games)
      cursor = advanceChesscom(now)
    }
    if (rows.length > 0) {
      const { error } = await deps.supabase.from('games').upsert(rows, { onConflict: 'user_id,id', ignoreDuplicates: !overwrite })
      if (error) throw new HttpError(500, `could not save the games: ${error.message}`)
    }
    count(rows.filter((r) => !known.has(r.id)).length) // a rewritten game isn't a new one
    const next: Connection = { ...c, cursor: cursor as Record<string, unknown>, last_synced_at: new Date(now).toISOString(), last_error: null }
    await deps.supabase.from('connections').upsert(next, { onConflict: 'user_id,platform' })
    return next
  } catch (e) {
    const message = e instanceof Error ? e.message : 'sync failed'
    const next: Connection = { ...c, last_synced_at: new Date(now).toISOString(), last_error: message }
    await deps.supabase.from('connections').upsert(next, { onConflict: 'user_id,platform' })
    return next
  }
}

/** The daily backstop cron: every stale connection, by user, in one pass (at most `limit` connections). */
export async function syncStale(deps: Deps, loadTree: (id: OpeningId) => Promise<OpeningTree>, limit = 50): Promise<{ users: number; added: number }> {
  const all = await fetchAllPages(async (from, to) => {
    const { data, error } = await deps.supabase.from('connections').select('*').order('user_id').order('platform').range(from, to)
    if (error) throw new HttpError(500, error.message)
    return (data ?? []) as Connection[]
  })
  const now = deps.now()
  // Longest unsynced first (never synced ahead), so a capped run doesn't pick the same people every day.
  const since = (c: Connection) => (c.last_synced_at ? Date.parse(c.last_synced_at) : 0)
  const stale = all
    .filter((c) => isStale(c.last_synced_at, now))
    .sort((a, b) => since(a) - since(b))
    .slice(0, limit)
  const users = [...new Set(stale.map((c) => c.user_id))]
  let added = 0
  for (const userId of users) {
    const r = await syncUser(deps, userId, loadTree, true)
    added += r.added
  }
  return { users: users.length, added }
}
