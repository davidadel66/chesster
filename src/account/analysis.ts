import type { AnalysisRow } from '../analysis/queue'
import { fetchAllPages } from './paging'
import { getSupabase } from './supabase'

/**
 * The account's game analyses (game-analysis spec "Storage"): every row read in pages ordered by id, and each
 * finished game's row upserted by the browser under row-level security. Both reject on a failed request.
 */
export async function loadAnalysisRows(userId: string): Promise<Record<string, AnalysisRow>> {
  const client = await getSupabase()
  if (!client) return {}
  const rows = await fetchAllPages(async (from, to, first) => {
    const { data, error, count } = await client
      .from('game_analysis')
      .select('id, engine, version, analysed_at, evals, best, grades, stages, summary', first ? { count: 'exact' } : undefined)
      .eq('user_id', userId)
      .order('id')
      .range(from, to)
    if (error) throw new Error(error.message)
    return { rows: (data ?? []) as AnalysisRow[], total: count }
  })
  const out: Record<string, AnalysisRow> = {}
  for (const row of rows) out[row.id] = row
  return out
}

export async function saveAnalysisRow(userId: string, row: AnalysisRow): Promise<void> {
  const supabase = await getSupabase()
  if (!supabase) throw new Error('Accounts aren’t set up')
  const { error } = await supabase.from('game_analysis').upsert({ user_id: userId, ...row }, { onConflict: 'user_id,id' })
  if (error) throw new Error(error.message)
}
