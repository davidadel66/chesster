import { Chess } from 'chess.js'
import type { Side } from '../src/openings'
import { gameTitle } from '../src/practice/guess'
import type { GameResult, MasterGame } from '../src/tree/types'

/**
 * The pure parts of `build-masters` (ui-ux 25, ADR 0019): a candidate game read from the Lichess masters
 * database's PGN, and the pick of an opening's model games. The moves are replayed from the PGN's SAN with
 * chess.js, so castling is the king's own move (`e1g1`), never the API's king-takes-rook (`e1h1`).
 */

/** A game the masters database offers, read from its PGN: the committed fields, plus its moves in standard UCI. */
export interface Candidate extends MasterGame {
  ucis: string[]
}

const RESULTS: GameResult[] = ['1-0', '0-1', '1/2-1/2']

/** A tag the source knows: not absent, empty or "?". */
const known = (value: string | undefined): string | undefined => (value === undefined || value === '' || value.includes('?') ? undefined : value)

/** The game `id` from its PGN (`/masters/pgn/<id>`): tags as the source gives them, the moves replayed with chess.js. */
export function candidateFromPgn(id: string, pgn: string): Candidate {
  const chess = new Chess()
  chess.loadPgn(pgn)
  const tags = chess.getHeaders()
  const result = tags.Result as GameResult
  if (!RESULTS.includes(result)) throw new Error(`game ${id}: no result (${tags.Result})`)
  const year = Number.parseInt(tags.Date ?? '', 10)
  if (!Number.isInteger(year)) throw new Error(`game ${id}: no year (${tags.Date})`)
  const moves = chess.history({ verbose: true })
  const elo = (tag: string | undefined) => {
    const n = Number.parseInt(known(tag) ?? '', 10)
    return Number.isInteger(n) ? n : undefined
  }
  const whiteElo = elo(tags.WhiteElo)
  const blackElo = elo(tags.BlackElo)
  const event = known(tags.Event)
  return {
    id,
    white: tags.White ?? '?',
    black: tags.Black ?? '?',
    ...(whiteElo !== undefined && { whiteElo }),
    ...(blackElo !== undefined && { blackElo }),
    year,
    ...(event !== undefined && { event }),
    result,
    sans: moves.map((m) => m.san),
    ucis: moves.map((m) => m.from + m.to + (m.promotion ?? '')),
  }
}

/** At most this many model games per opening. */
export const MAX_MODEL_GAMES = 3
/** A model game reaches this move. */
export const MIN_MOVES = 25

/** What the pick needs of the opening: your side, the trunk, and each chapter's path (the trunk through its reply). */
export interface PickOpening {
  side: Side
  trunk: string[]
  chapters: string[][]
}

const startsWith = (ucis: string[], path: string[]) => path.every((u, i) => ucis[i] === u)

/**
 * An opening's model games (ui-ux 25): of the games that follow the trunk and reach move 25, the ones your side won,
 * else drew, never lost. Wins come before draws; within each, games through a chapter (the root's children) not
 * picked yet come first, then the rest; later years first. A game that would read like one picked (the same
 * players' surnames and year, as the list names it) comes after every other. At most 3, each once; the committed
 * fields only.
 */
export function pickModelGames(candidates: Candidate[], opening: PickOpening): MasterGame[] {
  const won: GameResult = opening.side === 'white' ? '1-0' : '0-1'
  const seen = new Set<string>()
  const eligible = candidates.filter((c) => {
    if (seen.has(c.id)) return false
    seen.add(c.id)
    return startsWith(c.ucis, opening.trunk) && Math.ceil(c.ucis.length / 2) >= MIN_MOVES && (c.result === won || c.result === '1/2-1/2')
  })
  const byYear = [...eligible].sort((a, b) => b.year - a.year || a.id.localeCompare(b.id))
  const chapterOf = (c: Candidate) => opening.chapters.findIndex((path) => startsWith(c.ucis, path))
  const picked: Candidate[] = []
  const chapters = new Set<number>()
  const take = (c: Candidate) => {
    if (picked.length >= MAX_MODEL_GAMES || picked.includes(c)) return
    picked.push(c)
    chapters.add(chapterOf(c))
  }
  const reads = (c: Candidate) => `${gameTitle(c)} · ${c.year}`.toLowerCase()
  const fresh = (c: Candidate) => !picked.some((p) => reads(p) === reads(c))
  const groups = [won, '1/2-1/2'].map((result) => byYear.filter((c) => c.result === result))
  for (const group of groups) {
    for (const c of group) if (fresh(c) && chapterOf(c) >= 0 && !chapters.has(chapterOf(c))) take(c)
    for (const c of group) if (fresh(c)) take(c)
  }
  for (const group of groups) for (const c of group) take(c)
  return picked.map(({ ucis: _ucis, ...game }) => game)
}
