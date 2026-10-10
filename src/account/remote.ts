import { parseProgress, serializeProgress } from '../progress/progress'
import type { Progress } from '../progress/progress'
import { supabase } from './supabase'

/**
 * The progress record under the account (profiles spec): read once on sign-in, then written after every
 * change, debounced, with the browser copy as the cache. Reads and writes go through row-level security
 * with the user's own session.
 */
export async function loadRemote(userId: string): Promise<{ record: Progress; updatedAt: number } | null> {
  if (!supabase) return null
  const { data, error } = await supabase.from('progress').select('record, updated_at').eq('user_id', userId).maybeSingle()
  if (error || !data) return null
  const record = parseProgress(typeof data.record === 'string' ? data.record : JSON.stringify(data.record))
  return { record, updatedAt: Date.parse(String(data.updated_at)) || 0 }
}

export async function saveRemote(userId: string, record: Progress): Promise<boolean> {
  if (!supabase) return false
  const { error } = await supabase
    .from('progress')
    .upsert({ user_id: userId, record: JSON.parse(serializeProgress(record)) }, { onConflict: 'user_id' })
  return !error
}

/** A debounced saver: the last record scheduled within `delayMs` is the one written; `flush` writes it at once. */
export function createRemoteSaver(delayMs = 2_000) {
  let timer: ReturnType<typeof setTimeout> | null = null
  let pending: { userId: string; record: Progress } | null = null
  const flush = () => {
    if (timer !== null) clearTimeout(timer)
    timer = null
    const p = pending
    pending = null
    if (p) void saveRemote(p.userId, p.record)
  }
  return {
    schedule(userId: string, record: Progress) {
      pending = { userId, record }
      if (timer !== null) clearTimeout(timer)
      timer = setTimeout(flush, delayMs)
    },
    flush,
  }
}
