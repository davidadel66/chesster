import { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import { supabase } from './supabase'

/** A connected chess site as the account has it (the `connections` table, readable by its owner). */
export interface Connection {
  platform: 'lichess' | 'chesscom'
  username: string
  verified: boolean
  last_synced_at: string | null
  last_error: string | null
}

/** The connections read: loading, failed (with the message), or done. */
export type ConnectionsLoad = { status: 'loading' } | { status: 'error'; message: string } | { status: 'done'; connections: Connection[] }

export const PLATFORM_LABEL = { lichess: 'Lichess', chesscom: 'Chess.com' } as const
/** The sites an account connects, in the order the pages list them. */
export const PLATFORMS: readonly Connection['platform'][] = ['lichess', 'chesscom']

/** The account's connections; rejects when the read fails (the page shows it, with Retry). */
export async function loadConnections(userId: string): Promise<Connection[]> {
  if (!supabase) return []
  const { data, error } = await supabase.from('connections').select('platform, username, verified, last_synced_at, last_error').eq('user_id', userId)
  if (error) throw new Error(error.message)
  return (data ?? []) as Connection[]
}

/**
 * The account's connections, reloaded on demand (after a connect, a disconnect or a sync). A reload keeps the
 * rows on screen until the new read lands; after a failed read it starts over from loading (the Retry). Only
 * the latest read lands. A new `version` (the sync on visit finished) reads again the same way.
 */
export function useConnections(userId: string | null, version = 0): { load: ConnectionsLoad; connections: Connection[]; loading: boolean; reload: () => void } {
  const [state, setState] = useState<{ load: ConnectionsLoad; tick: number }>({
    load: userId === null ? { status: 'done', connections: [] } : { status: 'loading' },
    tick: 0,
  })
  const reload = useCallback(() => setState((s) => ({ load: s.load.status === 'error' ? { status: 'loading' } : s.load, tick: s.tick + 1 })), [])
  useEffect(() => {
    if (userId === null) return
    let live = true
    loadConnections(userId).then(
      (connections) => {
        if (live) setState((s) => ({ ...s, load: { status: 'done', connections } }))
      },
      (e: unknown) => {
        if (live) setState((s) => ({ ...s, load: { status: 'error', message: e instanceof Error ? e.message : String(e) } }))
      },
    )
    return () => {
      live = false
    }
  }, [userId, state.tick, version])
  const { load } = state
  return { load, connections: load.status === 'done' ? load.connections : [], loading: load.status === 'loading', reload }
}

export const connectLichess = (accessToken: string) => api<{ connection: Connection }>('/api/connect/lichess', { body: { accessToken } })
export const connectChesscom = (username: string) => api<{ connection: Connection }>('/api/connect/chesscom', { body: { username } })
export const disconnect = (platform: Connection['platform']) => api<{ ok: true }>(`/api/connect/${platform}`, { method: 'DELETE' })

let syncing = 0

/** Whether a `syncNow()` of this tab is under way (the visit sync's, Refresh's, a connect's): a tab's return waits it out. */
export const syncInFlight = (): boolean => syncing > 0

const gamesAdded = new Set<() => void>()

/** Calls `listener` after each sync of this tab that added games (the analysis queue reads them); returns the unsubscribe. */
export function onGamesAdded(listener: () => void): () => void {
  gamesAdded.add(listener)
  return () => gamesAdded.delete(listener)
}

/** Pulls new games for every connected site now (the server throttles it to once a minute). */
export async function syncNow() {
  syncing++
  try {
    const result = await api<{ connections: Connection[]; added: number; skipped: boolean }>('/api/sync')
    if (result.added > 0) for (const listener of gamesAdded) listener()
    return result
  } finally {
    syncing--
  }
}
