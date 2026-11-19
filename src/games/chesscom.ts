import { Chess } from 'chess.js'
import type { Side } from '../openings'
import { isGameSpeed } from '../progress/progress'
import type { GameOutcome } from '../progress/progress'
import type { SiteGame } from './match'
import { monthKey } from './sync'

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

const RESULTS = new Set(['1-0', '0-1', '1/2-1/2', '*'])
const SPACE = /\s/
const WORD_END = /[\s{}();]/
const MOVE_NUMBER = /^\d+\.+/

/**
 * The SAN moves of a PGN, read out of its movetext without playing them: the headers, `{…}` and `;` comments,
 * move numbers, NAGs, variations and the result are dropped. [] when the movetext can't be read (an unclosed
 * comment, a move number with no move, anything after the result, a header that isn't one quoted value). Whether the moves are legal is the
 * matcher's to find out (`SiteGame.whole`).
 */
export function pgnSans(pgn: string): string[] {
  const n = pgn.length
  let i = 0
  // The headers: lines that open with "[".
  for (;;) {
    while (i < n && SPACE.test(pgn[i])) i++
    if (pgn[i] !== '[') break
    const end = pgn.indexOf('\n', i)
    if (end < 0) return []
    // One quoted value a header: chess.js reads no game from a value with a quote in it, so neither do we.
    if (pgn.slice(i, end).split('"').length !== 3) return []
    i = end + 1
  }
  const sans: string[] = []
  let depth = 0 // inside this many variations
  let numbered = false // a move number is waiting for its move
  while (i < n) {
    const c = pgn[i]
    if (SPACE.test(c)) i++
    else if (c === '{') {
      const end = pgn.indexOf('}', i)
      if (end < 0) return []
      i = end + 1
    } else if (c === ';') {
      const end = pgn.indexOf('\n', i)
      i = end < 0 ? n : end + 1
    } else if (c === '(') {
      depth++
      i++
    } else if (c === ')') {
      if (depth === 0) return []
      depth--
      i++
    } else if (c === '}') return []
    else {
      let j = i + 1
      while (j < n && !WORD_END.test(pgn[j])) j++
      let word = pgn.slice(i, j)
      i = j
      if (depth > 0 || word[0] === '$') continue
      if (RESULTS.has(word)) return numbered || pgn.slice(i).trim() !== '' ? [] : sans
      if (word[0] >= '0' && word[0] <= '9') {
        const number = MOVE_NUMBER.exec(word)
        if (number) {
          word = word.slice(number[0].length)
          if (word === '') {
            numbered = true
            continue
          }
        }
      }
      sans.push(word)
      numbered = false
    }
  }
  return numbered || depth > 0 ? [] : sans
}

/**
 * PGN → standard UCI with chess.js's own PGN reader; [] when it can't be read. The reference `pgnSans` and the
 * matcher's replay are tested against; the sync no longer calls it (it replays every game a second time).
 */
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

/** The side you played in a rated standard blitz/rapid/classical game; null for any other row. Reads no moves. */
export function sideIn(row: ChesscomGameJson, username: string): Side | null {
  if (!row.rated || row.rules !== 'chess' || !isGameSpeed(row.time_class)) return null
  const name = username.toLowerCase()
  if (row.white.username.toLowerCase() === name) return 'white'
  if (row.black.username.toLowerCase() === name) return 'black'
  return null
}

/** A row as a game you played, its moves in SAN; null when it isn't a rated standard blitz/rapid/classical game of yours with moves. */
export function toSiteGame(row: ChesscomGameJson, username: string, side: Side | null = sideIn(row, username)): SiteGame | null {
  const speed = row.time_class
  if (side === null || !isGameSpeed(speed) || !row.pgn) return null
  const sans = pgnSans(row.pgn)
  if (sans.length === 0) return null
  const you = row[side]
  const opponent = row[side === 'white' ? 'black' : 'white']
  return {
    id: gameId(row.url),
    playedAt: row.end_time * 1000,
    side,
    rating: you.rating ?? null,
    sans,
    whole: true,
    result: outcomeFor(you, opponent),
    speed,
    clock: clockOf(row.time_control),
    ratings: { white: row.white.rating ?? null, black: row.black.rating ?? null },
  }
}

/** What a request answered: the JSON with the response's ETag (null without one), or "not modified". */
type Answer = { body: unknown; etag: string | null } | 'not-modified'

/**
 * One GET. With `etag` the request is conditional (`If-None-Match`, the validator sent back as it was stored),
 * and a 304 is "not modified"; a 304 nobody asked for is a failure like any other non-2xx answer. Chess.com
 * sends an ETag with every response and honours If-None-Match
 * (https://www.chess.com/news/view/published-data-api).
 */
async function get(url: string, fetchImpl: typeof fetch, etag?: string): Promise<Answer> {
  let response: Response
  try {
    response = await fetchImpl(url, { headers: { Accept: 'application/json', ...(etag === undefined ? {} : { 'If-None-Match': etag }) } })
  } catch {
    throw new ChesscomError('unavailable')
  }
  if (response.status === 404) throw new ChesscomError('not-found')
  if (response.status === 304 && etag !== undefined) return 'not-modified'
  if (!response.ok) throw new ChesscomError('unavailable')
  try {
    return { body: await response.json(), etag: response.headers.get('ETag') || null }
  } catch {
    throw new ChesscomError('unavailable')
  }
}

export interface ChesscomReadOptions {
  maxGames?: number
  maxMonths?: number
  includeMonth?: (archiveUrl: string) => boolean
  /** By 'YYYY/MM': a month with an entry is asked for with `If-None-Match` and skipped when it hasn't changed. */
  etags?: Readonly<Record<string, string>>
}

export interface ChesscomRead {
  games: SiteGame[]
  /**
   * By 'YYYY/MM', every month asked for: the ETag of a month read to its end (on a 304, the one sent), or null
   * when it came with no ETag or the game cap cut it short. A month the read never reached is absent.
   */
  etags: Record<string, string | null>
  /** 'YYYY/MM': the newest month within `includeMonth` that `maxMonths` left unasked; null when there is none. */
  next: string | null
}

/**
 * Your recent games, their moves in SAN: the newest months first, until MAX_GAMES games not in `known` are found
 * or MAX_MONTHS months are read; and what each month's ETag now is, for the caller to keep once the games are
 * saved. The archives list is always asked plainly, and the requests are serial: Chess.com answers parallel
 * ones with 429 (https://www.chess.com/news/view/published-data-api). Throws a ChesscomError (not-found for a
 * 404, unavailable otherwise).
 */
export async function readChesscom(username: string, known: ReadonlySet<string>, fetchImpl: typeof fetch = fetch, opts: ChesscomReadOptions = {}): Promise<ChesscomRead> {
  const maxGames = opts.maxGames ?? MAX_GAMES
  const maxMonths = opts.maxMonths ?? MAX_MONTHS
  const list = await get(archivesUrl(username), fetchImpl)
  if (list === 'not-modified') throw new ChesscomError('unavailable') // never happens: the list is asked plainly
  const archives = (list.body as { archives?: unknown }).archives
  const months = Array.isArray(archives) ? archives.filter((u): u is string => typeof u === 'string') : []
  const wanted = months.slice().reverse().filter(opts.includeMonth ?? (() => true))
  const read: ChesscomRead = { games: [], etags: {}, next: wanted.length > maxMonths ? monthKey(wanted[maxMonths]) : null }
  for (const month of wanted.slice(0, maxMonths)) {
    const key = monthKey(month)
    const sent = opts.etags?.[key]
    const answer = await get(month, fetchImpl, sent)
    if (answer === 'not-modified') {
      read.etags[key] = sent ?? null
      continue
    }
    const body = answer.body as { games?: unknown }
    const rows = Array.isArray(body.games) ? (body.games as ChesscomGameJson[]) : []
    for (const row of rows.slice().reverse()) {
      // The filter and the stored ids first: a game we won't keep costs no reading of its PGN.
      const side = sideIn(row, username)
      if (side === null || known.has(gameId(row.url))) continue
      const game = toSiteGame(row, username, side)
      if (game === null) continue
      read.games.push(game)
      if (read.games.length >= maxGames) {
        read.etags[key] = null // cut short: the rest of the month is unseen, so its ETag must not be kept
        return read
      }
    }
    read.etags[key] = answer.etag
  }
  return read
}
