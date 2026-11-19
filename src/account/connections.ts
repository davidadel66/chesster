import type { GameSummary } from '../progress/progress'
import { api } from './api'
import { supabase } from './supabase'

/** A connected chess site as the account has it (the `connections` table, readable by its owner). */
export interface Connection {
  platform: 'lichess' | 'chesscom'
  username: string
  verified: boolean
  last_synced_at: string | null
  last_attempt_at?: string | null // when the server last started a sync of it (migration 0005; absent before it)
  last_error: string | null
}

export const PLATFORM_LABEL = { lichess: 'Lichess', chesscom: 'Chess.com' } as const
/** The sites an account connects, in the order the pages list them. */
export const PLATFORMS: readonly Connection['platform'][] = ['lichess', 'chesscom']

/** The account's connections; rejects when the read fails (the page shows it, with Retry). */
export async function loadConnections(userId: string): Promise<Connection[]> {
  if (!supabase) return []
  const columns = 'platform, username, verified, last_synced_at, last_error'
  const read = await supabase.from('connections').select(`${columns}, last_attempt_at`).eq('user_id', userId)
  if (!read.error) return (read.data ?? []) as Connection[]
  // Postgres knows no such column (42703): migration 0005 isn't applied yet. Read without it; no site then has an attempt time.
  if (read.error.code !== '42703') throw new Error(read.error.message)
  const { data, error } = await supabase.from('connections').select(columns).eq('user_id', userId)
  if (error) throw new Error(error.message)
  return (data ?? []) as Connection[]
}

export const connectLichess = (accessToken: string) => api<{ connection: Connection }>('/api/connect/lichess', { body: { accessToken } })
export const connectChesscom = (username: string) => api<{ connection: Connection }>('/api/connect/chesscom', { body: { username } })
export const disconnect = (platform: Connection['platform']) => api<{ ok: true }>(`/api/connect/${platform}`, { method: 'DELETE' })

let syncing = 0

/** Whether a `syncNow()` of this tab is under way (the visit sync's, Refresh's, a connect's): a tab's return waits it out. */
export const syncInFlight = (): boolean => syncing > 0

/**
 * The sync's answer (`api/_lib/sync.ts`). `games` are the rows the sync added or rewrote, to merge into the store;
 * past 200 rows it sends `reload` instead. A throttled answer, and a server from before fast-sync 07, carry
 * neither; `changed` (stored games rewritten) is absent from a server before fast-sync 02.
 */
export interface SyncAnswer {
  connections: Connection[]
  added: number
  changed?: number
  skipped: boolean
  games?: SyncedGame[]
  reload?: boolean
}

/** A game row in the sync's answer. */
export interface SyncedGame {
  id: string
  platform: Connection['platform']
  summary: GameSummary
}

/** Pulls new games for every connected site now (the server leaves alone a site synced within 10 seconds, and says nothing of it); the caller applies the answer to the store. */
export async function syncNow(): Promise<SyncAnswer> {
  syncing++
  try {
    return await api<SyncAnswer>('/api/sync')
  } finally {
    syncing--
  }
}
