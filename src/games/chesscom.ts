import { Chess } from 'chess.js'
import type { Side } from '../openings'
import { isGameSpeed } from '../progress/progress'
import type { GameOutcome } from '../progress/progress'
import type { PlayedGame } from './match'

/**
 * Reading your games from Chess.com (gamification ticket 06): the public, read-only monthly archives, no
 * login, straight from the browser (the API answers with an open CORS header). One archives request plus one
 * per month read, never on page load.
 */
export const CHESSCOM_API = 'https://api.chess.com/pub/player/'
export const MAX_GAMES = 100
export const MAX_MONTHS = 12
const DRAWS = new Set(['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'])

/** A game as Chess.com's archive lists it, the fields we read. */
export interface ChesscomGameJson {
  url: string // https://www.chess.com/game/live/<id>
  pgn?: string
  end_time: number // seconds since the epoch
  rated: boolean
  rules: string // 'chess' for standard chess
  time_class: string
  time_control?: string // seconds: '180+2', or '600' with no increment
  white: ChesscomPlayer
  black: ChesscomPlayer
}
interface ChesscomPlayer {
  username: string
  rating?: number
  result: string // 'win', or how the player lost or drew
}

export type ChesscomErrorKind = 'not-found' | 'unavailable'
export class ChesscomError extends Error {
  kind: ChesscomErrorKind
  constructor(kind: ChesscomErrorKind) {
    super(kind === 'not-found' ? 'No such Chess.com player' : 'Chess.com did not answer')
    this.kind = kind
  }
}

export function chesscomErrorText(kind: ChesscomErrorKind, username: string): string {
  return kind === 'not-found' ? `No Chess.com player called ${username}` : 'Chess.com didn’t answer, try again in a minute'
}

export const archivesUrl = (username: string): string => `${CHESSCOM_API}${encodeURIComponent(username)}/games/archives`

/** The game's id in the record: `chesscom-` plus the number at the end of its URL. */
export const gameId = (url: string): string => `chesscom-${url.split('/').pop() ?? url}`

/** PGN → standard UCI (chess.js reads the headers and the clock comments); [] when it can't be read. */
export function pgnToUci(pgn: string): string[] {
  try {
    const chess = new Chess()
    chess.loadPgn(pgn)
    return chess.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''))
  } catch {
    return []
  }
}

/** The result from your side: win when you won, a draw for the draw codes, otherwise a loss. */
export function outcomeFor(you: ChesscomPlayer, opponent: ChesscomPlayer): GameOutcome {
  if (you.result === 'win') return 'win'
  if (opponent.result === 'win') return 'loss'
  return DRAWS.has(you.result) || DRAWS.has(opponent.result) ? 'draw' : 'loss'
}

/** The time control as "initial+increment" ('600' → '600+0'); null when absent or not of that form (daily). */
export function clockOf(timeControl: string | undefined): string | null {
  const m = /^(\d+)(?:\+(\d+))?$/.exec(timeControl ?? '')
  return m ? `${m[1]}+${m[2] ?? '0'}` : null
}

/** A row as a game you played; null when it isn't a rated standard blitz/rapid/classical game of yours with moves. */
export function toPlayedGame(row: ChesscomGameJson, username: string): PlayedGame | null {
  const speed = row.time_class
  if (!row.rated || row.rules !== 'chess' || !isGameSpeed(speed) || !row.pgn) return null
  const name = username.toLowerCase()
  let side: Side
  if (row.white.username.toLowerCase() === name) side = 'white'
  else if (row.black.username.toLowerCase() === name) side = 'black'
  else return null
  const moves = pgnToUci(row.pgn)
  if (moves.length === 0) return null
  const you = row[side]
  const opponent = row[side === 'white' ? 'black' : 'white']
  return {
    id: gameId(row.url),
    playedAt: row.end_time * 1000,
    side,
    rating: you.rating ?? null,
    moves,
    result: outcomeFor(you, opponent),
    speed,
    clock: clockOf(row.time_control),
    ratings: { white: row.white.rating ?? null, black: row.black.rating ?? null },
  }
}

async function getJson(url: string, fetchImpl: typeof fetch): Promise<unknown> {
  let response: Response
  try {
    response = await fetchImpl(url, { headers: { Accept: 'application/json' } })
  } catch {
    throw new ChesscomError('unavailable')
  }
  if (response.status === 404) throw new ChesscomError('not-found')
  if (!response.ok) throw new ChesscomError('unavailable')
  try {
    return await response.json()
  } catch {
    throw new ChesscomError('unavailable')
  }
}

/**
 * Your recent games: the newest months first, until MAX_GAMES games not in `known` are found or MAX_MONTHS
 * months are read. Throws a ChesscomError (not-found for a 404, unavailable otherwise).
 */
export async function fetchChesscomGames(
  username: string,
  known: ReadonlySet<string>,
  fetchImpl: typeof fetch = fetch,
  opts: { maxGames?: number; maxMonths?: number; includeMonth?: (archiveUrl: string) => boolean } = {},
): Promise<PlayedGame[]> {
  const maxGames = opts.maxGames ?? MAX_GAMES
  const maxMonths = opts.maxMonths ?? MAX_MONTHS
  const archives = (await getJson(archivesUrl(username), fetchImpl)) as { archives?: unknown }
  const months = Array.isArray(archives.archives) ? archives.archives.filter((u): u is string => typeof u === 'string') : []
  const out: PlayedGame[] = []
  for (const month of months.slice().reverse().filter(opts.includeMonth ?? (() => true)).slice(0, maxMonths)) {
    const body = (await getJson(month, fetchImpl)) as { games?: unknown }
    const rows = Array.isArray(body.games) ? (body.games as ChesscomGameJson[]) : []
    for (const row of rows.slice().reverse()) {
      const game = toPlayedGame(row, username)
      if (game === null || known.has(game.id)) continue
      out.push(game)
      if (out.length >= maxGames) return out
    }
  }
  return out
}
