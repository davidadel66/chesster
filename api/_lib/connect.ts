import { NEW_CURSOR, rematchDue } from '../../src/games/sync'
import type { Deps } from './deps'
import { HttpError } from './http'

/**
 * Connecting a chess site to an account (profiles spec, ticket 02). Lichess: the browser ran Lichess's OAuth
 * PKCE flow and hands us the access token; we ask Lichess whose it is, store the username as verified and
 * forget the token (the public export needs none). Chess.com: a username, checked against the public profile.
 */
export type Platform = 'lichess' | 'chesscom'
export const PLATFORMS: Platform[] = ['lichess', 'chesscom']
export const isPlatform = (x: unknown): x is Platform => x === 'lichess' || x === 'chesscom'

export interface Connection {
  user_id: string
  platform: Platform
  username: string
  verified: boolean
  cursor: Record<string, unknown>
  last_synced_at: string | null
  last_attempt_at?: string | null // migration 0005; absent until it is applied
  last_error: string | null
}

const CHESSCOM_UA = 'chesster (connect check)'

export async function lichessUsernameOf(deps: Deps, accessToken: string): Promise<string> {
  let res: Response
  try {
    res = await deps.fetch('https://lichess.org/api/account', { headers: { Authorization: `Bearer ${accessToken}` } })
  } catch {
    throw new HttpError(502, 'Lichess did not answer')
  }
  if (res.status === 401) throw new HttpError(400, 'Lichess did not accept the sign-in; try again')
  if (!res.ok) throw new HttpError(502, 'Lichess did not answer')
  const body = (await res.json()) as { username?: unknown }
  if (typeof body.username !== 'string' || body.username === '') throw new HttpError(502, 'Lichess sent no username')
  return body.username
}

export async function chesscomUsernameOf(deps: Deps, username: string): Promise<string> {
  const name = username.trim()
  if (!/^[A-Za-z0-9_-]{2,30}$/.test(name)) throw new HttpError(400, 'that is not a Chess.com username')
  let res: Response
  try {
    res = await deps.fetch(`https://api.chess.com/pub/player/${encodeURIComponent(name.toLowerCase())}`, {
      headers: { 'User-Agent': CHESSCOM_UA, Accept: 'application/json' },
    })
  } catch {
    throw new HttpError(502, 'Chess.com did not answer')
  }
  if (res.status === 404) throw new HttpError(404, `No Chess.com player called ${name}`)
  if (!res.ok) throw new HttpError(502, 'Chess.com did not answer')
  const body = (await res.json()) as { username?: unknown }
  return typeof body.username === 'string' && body.username !== '' ? body.username : name
}

/**
 * Writes (or replaces) the connection with a fresh cursor, so the next sync starts over for the new account. A
 * new connection owes nothing; one replacing a connection that still owed the re-match keeps owing it (its
 * stored games stay until a disconnect), so they are still matched again. The re-read needs no carrying over:
 * a fresh cursor's first sync reads the same window.
 */
export async function saveConnection(deps: Deps, userId: string, platform: Platform, username: string, verified: boolean): Promise<Connection> {
  const before = await deps.supabase.from('connections').select('cursor').eq('user_id', userId).eq('platform', platform).maybeSingle()
  if (before.error) throw new HttpError(500, `could not read the connection: ${before.error.message}`)
  const owed = before.data !== null && rematchDue((before.data as { cursor: Record<string, unknown> }).cursor)
  const row = { user_id: userId, platform, username, verified, cursor: owed ? {} : { ...NEW_CURSOR }, last_synced_at: null, last_error: null }
  const { error } = await deps.supabase.from('connections').upsert(row, { onConflict: 'user_id,platform' })
  if (error) throw new HttpError(500, `could not save the connection: ${error.message}`)
  return row
}

/** Removes the connection and the games imported from it. */
export async function removeConnection(deps: Deps, userId: string, platform: Platform): Promise<void> {
  const games = await deps.supabase.from('games').delete().eq('user_id', userId).eq('platform', platform)
  if (games.error && !/relation .* does not exist/.test(games.error.message)) {
    throw new HttpError(500, `could not remove the games: ${games.error.message}`)
  }
  const { error } = await deps.supabase.from('connections').delete().eq('user_id', userId).eq('platform', platform)
  if (error) throw new HttpError(500, `could not remove the connection: ${error.message}`)
}

export async function connectionsOf(deps: Deps, userId: string): Promise<Connection[]> {
  const { data, error } = await deps.supabase.from('connections').select('*').eq('user_id', userId)
  if (error) throw new HttpError(500, error.message)
  return (data ?? []) as Connection[]
}
