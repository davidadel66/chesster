import type { GameSummary } from '../progress/progress'
import { fetchAllPages } from './paging'
import { supabase } from './supabase'

/**
 * The account's games (profiles 03): read through row-level security, every row in pages ordered by id (the
 * Data API caps each response); bot games written by the browser. Rejects when a page fails.
 */
export async function loadAccountGames(userId: string): Promise<Record<string, GameSummary>> {
  const client = supabase
  if (!client) return {}
  const rows = await fetchAllPages(async (from, to) => {
    const { data, error } = await client.from('games').select('id, summary').eq('user_id', userId).order('id').range(from, to)
    if (error) throw new Error(error.message)
    return (data ?? []) as { id: string; summary: GameSummary }[]
  })
  const out: Record<string, GameSummary> = {}
  for (const row of rows) out[row.id] = row.summary
  return out
}

export async function saveBotGame(userId: string, id: string, game: GameSummary): Promise<boolean> {
  if (!supabase) return false
  const { error } = await supabase
    .from('games')
    .upsert({ user_id: userId, id, platform: 'bot', played_at: new Date(game.playedAt).toISOString(), summary: game }, { onConflict: 'user_id,id', ignoreDuplicates: true })
  return !error
}
