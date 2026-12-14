import { withoutLevel } from '../progress/progress'
import type { GameSummary } from '../progress/progress'
import type { Connection } from './connections'
import { fetchAllPages } from './paging'
import { getSupabase } from './supabase'

/**
 * The account's games (profiles 03): read through row-level security, every row in pages ordered by id (the
 * Data API caps each response); bot games written by the browser. A row's stored level field (earlier apps'
 * rows keep theirs) is not read (one-tree 03).
 * Rejects when a page fails.
 */
export async function loadAccountGames(userId: string): Promise<Record<string, GameSummary>> {
  const client = await getSupabase()
  if (!client) return {}
  const rows = await fetchAllPages(async (from, to, first) => {
    const { data, error, count } = await client.from('games').select('id, summary', first ? { count: 'exact' } : undefined).eq('user_id', userId).order('id').range(from, to)
    if (error) throw new Error(error.message)
    return { rows: (data ?? []) as { id: string; summary: GameSummary }[], total: count }
  })
  return gamesOfRows(rows)
}

/** Game rows as the app holds them, by id: what the read of the games and a sync's answer both go through. */
export function gamesOfRows(rows: readonly { id: string; summary: GameSummary }[]): Record<string, GameSummary> {
  const out: Record<string, GameSummary> = {}
  for (const row of rows) out[row.id] = withoutLevel(row.summary)
  return out
}

/** How many of the account's games came from a site (the Disconnect confirmation); null when it can't be read. */
export async function countSiteGames(userId: string, platform: Connection['platform']): Promise<number | null> {
  const supabase = await getSupabase().catch(() => null)
  if (!supabase) return null
  const { count, error } = await supabase.from('games').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('platform', platform)
  return error || count === null ? null : count
}

export async function saveBotGame(userId: string, id: string, game: GameSummary): Promise<boolean> {
  const supabase = await getSupabase().catch(() => null)
  if (!supabase) return false
  const { error } = await supabase
    .from('games')
    .upsert({ user_id: userId, id, platform: 'bot', played_at: new Date(game.playedAt).toISOString(), summary: game }, { onConflict: 'user_id,id', ignoreDuplicates: true })
  return !error
}
