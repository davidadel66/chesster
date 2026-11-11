import { workList } from '../analysis/queue'
import type { AnalysisRow } from '../analysis/queue'
import { localDate, streak } from '../progress/progress'
import type { GameSummary, Progress } from '../progress/progress'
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

/** The player card's name: the account's own name (Google gives one), else the email's local part. */
export function displayName(user: { name: string | null; email: string | null }): string {
  const name = user.name?.trim()
  if (name) return name
  const local = user.email?.split('@')[0]?.trim()
  return local || 'You'
}

/** "Since Mar 2026" from the account's creation ("Since today" on its first day); null when unknown. */
export function memberSince(createdAt: string | null, now: number): string | null {
  const at = createdAt === null ? NaN : Date.parse(createdAt)
  if (Number.isNaN(at)) return null
  if (localDate(at) === localDate(now)) return 'Since today'
  return `Since ${new Date(at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}`
}

/** One day of the card's practice grid. */
export interface PracticeDay {
  date: string
  reviews: number
  met: boolean
}

const PRACTICE_GRID_DAYS = 28

/** A site's figures on the Profile tile. */
export interface SiteFigures {
  games: number
  analysed: number
  analysable: number
}

/**
 * The card's numbers from the progress record: the streak, Known moves, the openings practised (one of whose
 * indexed moves has been reviewed: opening Practice alone indexes them), the last 28 days (oldest first).
 */
export function profileStats(p: Progress, now: number): { streak: number; known: number; openings: number; days: PracticeDay[] } {
  const known = Object.values(p.moves).filter((m) => m.state === 'known').length
  const openings = Object.values(p.index).filter((levels) => Object.values(levels).some((keys) => keys?.some((k) => Object.hasOwn(p.moves, k)))).length
  const today = new Date(now)
  const days: PracticeDay[] = []
  for (let back = PRACTICE_GRID_DAYS - 1; back >= 0; back--) {
    const date = localDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() - back).getTime())
    const tally = Object.hasOwn(p.days, date) ? p.days[date] : undefined
    days.push({ date, reviews: tally?.reviews ?? 0, met: tally !== undefined && tally.reviews >= tally.goal })
  }
  return { streak: streak(p, now), known, openings, days }
}

/** What's wrong with an email before a sign-in link goes to it; null when nothing is. */
export function emailProblem(text: string): string | null {
  const email = text.trim()
  if (email === '') return 'Enter your email'
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? null : 'Enter a valid email'
}

/** A Chess.com username's shape, as the server checks it (api/_lib/connect.ts); null when fine or still empty. */
export function chesscomNameProblem(text: string): string | null {
  const name = text.trim()
  return name === '' || /^[A-Za-z0-9_-]{2,30}$/.test(name) ? null : '2–30 letters, digits, _ or -'
}

/** A site's games on the account, and how many of its analysable ones have a current analysis (the queue's own rule). */
export function siteGames(games: Record<string, GameSummary>, rows: Record<string, AnalysisRow>, site: Connection['platform']): SiteFigures {
  const own: Record<string, GameSummary> = {}
  for (const [id, g] of Object.entries(games)) if (g.source === site) own[id] = g
  const { done, total } = workList(own, rows)
  return { games: Object.keys(own).length, analysed: done, analysable: total }
}
