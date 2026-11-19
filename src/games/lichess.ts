import { Chess } from 'chess.js'
import type { Side } from '../openings'
import { isGameSpeed } from '../progress/progress'
import type { GameOutcome } from '../progress/progress'
import type { SiteGame } from './match'

/**
 * Reading your games from Lichess (gamification spec "Your games"): the public games export, NDJSON, no
 * token, straight from the browser. One request per import, never on page load.
 */
export const LICHESS_GAMES = 'https://lichess.org/api/games/user/'

/** Lichess's game export rows, the fields we read. */
export interface LichessGameJson {
  id: string
  createdAt: number
  moves?: string // SAN, space-separated (with `moves=true`)
  winner?: 'white' | 'black'
  speed?: string // 'blitz', 'rapid', 'classical', …
  clock?: { initial: number; increment: number } // seconds
  players: { white: LichessPlayer; black: LichessPlayer }
}
interface LichessPlayer {
  user?: { name: string }
  rating?: number
}

export type LichessErrorKind = 'not-found' | 'unavailable'
export class LichessError extends Error {
  kind: LichessErrorKind
  constructor(kind: LichessErrorKind) {
    super(kind === 'not-found' ? 'No such Lichess player' : 'Lichess did not answer')
    this.kind = kind
  }
}

/** The message shown for an import that failed. */
export function lichessErrorText(kind: LichessErrorKind, username: string): string {
  return kind === 'not-found' ? `No Lichess player called ${username}` : 'Lichess didn’t answer, try again in a minute'
}

/** The export URL: the last `max` rated blitz, rapid and classical games with their moves, newest first; `since` (ms) on a re-import; `until` (ms) for games no newer than it. */
export function gamesUrl(username: string, since: number | null, max = 100, until?: number): string {
  const params = new URLSearchParams({
    max: String(max),
    rated: 'true',
    perfType: 'blitz,rapid,classical',
    moves: 'true',
    opening: 'false',
  })
  if (since !== null) params.set('since', String(since + 1))
  if (until !== undefined) params.set('until', String(until))
  return `${LICHESS_GAMES}${encodeURIComponent(username)}?${params}`
}

/** NDJSON → rows; blank or unreadable lines are skipped. */
export function parseNdjson(text: string): LichessGameJson[] {
  const rows: LichessGameJson[] = []
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue
    try {
      const row: unknown = JSON.parse(line)
      if (typeof row === 'object' && row !== null && 'id' in row && 'players' in row) rows.push(row as LichessGameJson)
    } catch {
      // a damaged line is skipped
    }
  }
  return rows
}

/** SAN moves → standard UCI, stopping at the first move chess.js can't play (the fixtures' helper; the sync's games are replayed by the matcher). */
export function sanToUci(sans: string[]): string[] {
  const chess = new Chess()
  const out: string[] = []
  for (const san of sans) {
    try {
      const m = chess.move(san)
      out.push(m.from + m.to + (m.promotion ?? ''))
    } catch {
      break
    }
  }
  return out
}

/** A row as a game you played, its moves in SAN as they came; null when you weren't a player in it or it has no moves. */
export function toSiteGame(row: LichessGameJson, username: string): SiteGame | null {
  const name = username.toLowerCase()
  let side: Side
  if (row.players.white.user?.name.toLowerCase() === name) side = 'white'
  else if (row.players.black.user?.name.toLowerCase() === name) side = 'black'
  else return null
  const sans = (row.moves ?? '').split(' ').filter((s) => s !== '')
  if (sans.length === 0) return null
  let result: GameOutcome = 'draw'
  if (row.winner === side) result = 'win'
  else if (row.winner !== undefined) result = 'loss'
  return {
    id: row.id,
    playedAt: row.createdAt,
    side,
    rating: row.players[side].rating ?? null,
    sans,
    result,
    speed: isGameSpeed(row.speed) ? row.speed : null,
    clock: row.clock ? `${row.clock.initial}+${row.clock.increment}` : null,
    ratings: { white: row.players.white.rating ?? null, black: row.players.black.rating ?? null },
  }
}

/** Fetches and parses your games, their moves in SAN; throws a LichessError (not-found for a 404, unavailable otherwise). */
export async function fetchGames(username: string, since: number | null, fetchImpl: typeof fetch = fetch, max = 100): Promise<SiteGame[]> {
  return (await readLichess(username, { since, max }, fetchImpl)).games
}

/**
 * One request of the export: your games in it, and `played`, when each game the site sent was played (also the
 * ones that aren't kept), which is what says whether the page came back full and where the next one starts.
 */
export async function readLichess(
  username: string,
  ask: { since: number | null; until?: number; max: number },
  fetchImpl: typeof fetch = fetch,
): Promise<{ games: SiteGame[]; played: { playedAt: number }[] }> {
  let response: Response
  try {
    response = await fetchImpl(gamesUrl(username, ask.since, ask.max, ask.until), { headers: { Accept: 'application/x-ndjson' } })
  } catch {
    throw new LichessError('unavailable')
  }
  if (response.status === 404) throw new LichessError('not-found')
  if (!response.ok) throw new LichessError('unavailable')
  const rows = parseNdjson(await response.text())
  return {
    games: rows.map((row) => toSiteGame(row, username)).filter((g): g is SiteGame => g !== null),
    played: rows.filter((row) => typeof row.createdAt === 'number').map((row) => ({ playedAt: row.createdAt })),
  }
}
