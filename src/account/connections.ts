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

export const PLATFORM_LABEL = { lichess: 'Lichess', chesscom: 'Chess.com' } as const

export async function loadConnections(userId: string): Promise<Connection[]> {
  if (!supabase) return []
  const { data } = await supabase.from('connections').select('platform, username, verified, last_synced_at, last_error').eq('user_id', userId)
  return (data ?? []) as Connection[]
}

/** The account's connections, reloaded on demand (after a connect or disconnect). */
export function useConnections(userId: string | null): { connections: Connection[]; loading: boolean; reload: () => void } {
  const [state, setState] = useState<{ connections: Connection[]; loading: boolean; tick: number }>({ connections: [], loading: userId !== null, tick: 0 })
  const reload = useCallback(() => setState((s) => ({ ...s, tick: s.tick + 1 })), [])
  useEffect(() => {
    if (userId === null) return
    let live = true
    void loadConnections(userId).then((connections) => {
      if (live) setState((s) => ({ ...s, connections, loading: false }))
    })
    return () => {
      live = false
    }
  }, [userId, state.tick])
  return { connections: state.connections, loading: state.loading, reload }
}

export const connectLichess = (accessToken: string) => api<{ connection: Connection }>('/api/connect/lichess', { body: { accessToken } })
export const connectChesscom = (username: string) => api<{ connection: Connection }>('/api/connect/chesscom', { body: { username } })
export const disconnect = (platform: Connection['platform']) => api<{ ok: true }>(`/api/connect/${platform}`, { method: 'DELETE' })
