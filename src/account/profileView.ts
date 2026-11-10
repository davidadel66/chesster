import { PLATFORM_LABEL } from './connections'
import type { Connection } from './connections'

/**
 * What the Profile page shows for each connected site (`#/profile`): one explicit state per row, derived from
 * the connections read and what the row is doing right now. Pure; the page passes what it knows so far.
 */
export type ConnectionsLoad = { status: 'loading' } | { status: 'error'; message: string } | { status: 'done'; connections: Connection[] }

/** What the row is doing: nothing, the connect call, or the first sync after it (or a Retry of one). */
export type RowAction = 'idle' | 'connecting' | 'syncing'

export type RowView =
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | { state: 'not-connected'; connecting: boolean }
  | { state: 'connected'; connection: Connection; syncing: boolean; gamesLink: boolean }

/** `fresh` is the row the last connect or sync call returned, shown until the connections reload with it. */
export function connectionRow(load: ConnectionsLoad, platform: Connection['platform'], action: RowAction, fresh: Connection | null = null): RowView {
  if (load.status === 'loading') return { state: 'loading' }
  if (load.status === 'error') return { state: 'error', message: load.message }
  const connection = load.connections.find((c) => c.platform === platform) ?? (fresh?.platform === platform ? fresh : null)
  if (connection === null) return { state: 'not-connected', connecting: action !== 'idle' }
  return { state: 'connected', connection, syncing: action === 'syncing', gamesLink: connection.last_synced_at !== null }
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
