import type { GameSummary } from '../progress/progress'
import { supabase } from './supabase'

/** The account's games (profiles 03): read through row-level security; bot games written by the browser. */
export async function loadAccountGames(userId: string): Promise<Record<string, GameSummary>> {
  if (!supabase) return {}
  const { data } = await supabase.from('games').select('id, summary').eq('user_id', userId)
  const out: Record<string, GameSummary> = {}
  for (const row of (data ?? []) as { id: string; summary: GameSummary }[]) out[row.id] = row.summary
  return out
}

export async function saveBotGame(userId: string, id: string, game: GameSummary): Promise<boolean> {
  if (!supabase) return false
  const { error } = await supabase
    .from('games')
    .upsert({ user_id: userId, id, platform: 'bot', played_at: new Date(game.playedAt).toISOString(), summary: game }, { onConflict: 'user_id,id', ignoreDuplicates: true })
  return !error
}
