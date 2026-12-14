import { serializeProgress } from '../progress/progress'
import type { Progress } from '../progress/progress'
import { readRecord } from './remoteRead'
import type { RemoteRead } from './remoteRead'
import { getSupabase } from './supabase'

/**
 * The progress record under the account (profiles spec): read on sign-in (retried until a read succeeds),
 * then written after every change, debounced, with the browser copy as the cache. Reads and writes go
 * through row-level security with the user's own session. A failed read is `failed`, never `none`: only a
 * successful read may lead to a write (see `afterRemoteRead`).
 */
/** A read that hasn't answered by then counts as failed, so the retry loop never waits on a hung request. */
const READ_TIMEOUT_MS = 15_000

export async function loadRemote(userId: string): Promise<RemoteRead> {
  try {
    const supabase = await getSupabase()
    if (!supabase) return { status: 'failed' }
    const { data, error } = await supabase
      .from('progress')
      .select('record, updated_at')
      .eq('user_id', userId)
      .abortSignal(AbortSignal.timeout(READ_TIMEOUT_MS))
      .maybeSingle()
    if (error) return { status: 'failed' }
    if (!data) return { status: 'none' }
    return readRecord(data.record, String(data.updated_at))
  } catch {
    return { status: 'failed' }
  }
}

export async function saveRemote(userId: string, record: Progress): Promise<boolean> {
  const supabase = await getSupabase().catch(() => null)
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
