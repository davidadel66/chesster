import { PLATFORM_LABEL } from './connections'
import type { Connection, ConnectionsLoad } from './connections'

/**
 * What the Profile page shows for each connected site (`#/profile`): one explicit state per row, derived from
 * the connections read and what the row is doing right now. Pure; the page passes what it knows so far.
 */
/** What the row is doing: nothing, the connect call, the sync after it (or a Retry of one), or disconnecting. */
export type RowAction = 'idle' | 'connecting' | 'syncing' | 'disconnecting'

/** What the row knows beyond the read: the row a connect or sync call returned, or 'gone' after a disconnect. */
export type RowLatest = Connection | 'gone' | null

export type RowView =
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | { state: 'not-connected'; connecting: boolean }
  | { state: 'connected'; connection: Connection; syncing: boolean; gamesLink: boolean }

/** `latest` wins over a read that predates it: a site just connected shows, a site just disconnected doesn't. */
export function connectionRow(load: ConnectionsLoad, platform: Connection['platform'], action: RowAction, latest: RowLatest = null): RowView {
  if (load.status === 'loading') return { state: 'loading' }
  if (load.status === 'error') return { state: 'error', message: load.message }
  const read = load.connections.find((c) => c.platform === platform) ?? null
  const connection = latest === 'gone' ? null : (read ?? (latest?.platform === platform ? latest : null))
  if (connection === null) return { state: 'not-connected', connecting: action === 'connecting' || action === 'syncing' }
  return { state: 'connected', connection, syncing: action === 'syncing', gamesLink: connection.last_synced_at !== null && connection.last_error === null }
}

/** The row's Connect can be used: loaded, not connected, nothing under way. */
export const canConnect = (view: RowView): boolean => view.state === 'not-connected' && !view.connecting

/**
 * How long until the server takes another sync (it runs at most once a minute per account, counted from the
 * newest sync of any site), clamped to that minute.
 */
export const SYNC_THROTTLE_MS = 60_000
export function syncWait(connections: Pick<Connection, 'last_synced_at'>[], now: number): number {
  const newest = connections.reduce((m, c) => Math.max(m, c.last_synced_at ? Date.parse(c.last_synced_at) : 0), 0)
  return Math.min(SYNC_THROTTLE_MS, Math.max(0, newest + SYNC_THROTTLE_MS - now))
}

/** The Disconnect confirmation; `count` is the site's games on the account, null when it couldn't be read. */
export function disconnectText(platform: Connection['platform'], count: number | null): string {
  const site = PLATFORM_LABEL[platform]
  if (count === null) return `This removes all of ${site}’s games from e4pawn.`
  return `This removes ${site}’s ${count} ${count === 1 ? 'game' : 'games'} from e4pawn.`
}

/** Delete my account asks for the word "delete" typed out. */
export const DELETE_WORD = 'delete'
export const deleteConfirmed = (typed: string): boolean => typed.trim().toLowerCase() === DELETE_WORD
