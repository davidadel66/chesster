import { Chess } from 'chess.js'
import type { Side } from '../src/openings'
import { gameTitle } from '../src/practice/guess'
import { bandLine } from '../src/tree/format'
import { oneTree } from '../src/tree/types'
import type { GameResult, MasterGame, OpeningTree } from '../src/tree/types'
import { parseJson } from './explorer-http'
import type { BodyReader } from './explorer-http'

/**
 * The pure parts of `build-masters` (ui-ux 25, ADR 0019; decisions #17): what the masters explorer is asked and
 * how its answers are read, a candidate game read from its PGN, and the pick of an opening's model games. The moves
 * are replayed from the PGN's SAN with chess.js, so castling is the king's own move (`e1g1`), never the API's
 * king-takes-rook (`e1h1`).
 */

const MASTERS = 'https://explorer.lichess.org/masters'

/** The masters explorer at the position after `play` (standard UCI from the start): its 15 top games (the API's most), no moves. */
export const mastersUrl = (play: string[]): string => `${MASTERS}?${new URLSearchParams({ play: play.join(','), moves: '0', topGames: '15' })}`

/** A game's PGN in the masters database. */
export const mastersPgnUrl = (id: string): string => `${MASTERS}/pgn/${id}`

/** A top game as the masters explorer lists it (the fields the build reads). */
export interface TopGame {
  id: string
  winner: Side | null
}

/** The explorer's top games at a position (none at a rare one); undefined for anything that isn't its answer. */
export const TOP_GAMES: BodyReader<TopGame[]> = {
  accept: 'application/json',
  ext: '.json',
  expected: 'a topGames list of games with ids',
  parse: (text) => {
    const body = parseJson(text)
    if (typeof body !== 'object' || body === null) return undefined
    const top = (body as { topGames?: unknown }).topGames ?? []
    if (!Array.isArray(top) || !top.every((g) => typeof (g as Partial<TopGame> | null)?.id === 'string')) return undefined
    return top as TopGame[]
  },
}

/** A game's PGN: tags first. */
export const PGN: BodyReader<string> = {
  accept: 'application/x-chess-pgn',
  ext: '.pgn',
  expected: 'a PGN',
  parse: (text) => (text.trimStart().startsWith('[') ? text : undefined),
}

/** A game the masters database offers, read from its PGN: the committed fields, plus its moves in standard UCI and whether it was classical over the board. */
export interface Candidate extends MasterGame {
  ucis: string[]
  classical: boolean
}

const RESULTS: GameResult[] = ['1-0', '0-1', '1/2-1/2']

/** The result your side wins. */
export const wonResult = (side: Side): GameResult => (side === 'white' ? '1-0' : '0-1')

/** A tag the source knows: not absent, empty or "?". */
const known = (value: string | undefined): string | undefined => (value === undefined || value === '' || value.includes('?') ? undefined : value)

/**
 * An event that names a faster format than classical, or play away from the board: a word that starts so
 * ("SpeedChess", "Rapidplay"), or one of the short names whole ("TB", not "Tbilisi"; "rap"). The rapid series held
 * in a hall are named too, since their names say nothing of the speed: the Champions Chess Tour's (Esports Cup,
 * Crypto Cup, CCT), Saint Louis's Showdowns, the Asian Indoor Games.
 */
const FASTER =
  /\b(blitz|rapid|bullet|speed|armageddon|blindfold|tie-?break|online|titled|simul|esports|showdown)|\b(tb|rap|960|chess960|fischer|freestyle|clutch|gcl|global chess league|crypto cup|cct|asian indoor)\b/i
/** An event that gives a time control, which classical events don't: "m 5'", "15+10", "60min". */
const TIME_CONTROL = /\d\s*['′]|\d\s*\+\s*\d|\d\s*min\b/i
/**
 * A site that is a server or the post, not a hall: the masters database writes online games' sites "<server> INT",
 * and correspondence games' "ICCF" or "FICGS".
 */
const ONLINE = /(\bINT$|chess\.com|chess24|lichess|playchess|\bicc\b|\biccf\b|ficgs)/i

/**
 * Whether a game was classical over the board, as far as its tags say (decisions #17): an event to read, neither
 * naming a faster format, nor played on a server. A game the tags say nothing of counts as not.
 */
export function classicalOverTheBoard(event: string | undefined, site: string | undefined): boolean {
  if (event === undefined) return false
  return !FASTER.test(event) && !TIME_CONTROL.test(event) && !ONLINE.test(event) && !(site !== undefined && ONLINE.test(site))
}

/**
 * Players whose surname comes first, written whole (decisions #17): the source gives them either way ("Ding, Liren",
 * "Ding Liren"), and the list shows a name's part before the comma, so one form keeps one player one name.
 */
const SURNAME_FIRST = ['Ding Liren', 'Wei Yi', 'Yu Yangyi', 'Wang Hao', 'Wang Yue', 'Bu Xiangzhi', 'Li Chao', 'Ni Hua', 'Hou Yifan', 'Ju Wenjun', 'Le Quang Liem']

/**
 * A player's name as committed: one of `SURNAME_FIRST` whole, from "Surname, Given" or "Surname, G."; any other
 * as the source gives it, with stray spaces and doubled dots ("So, W..") tidied.
 */
export function normalName(name: string): string {
  const tidy = name.trim().replace(/\s+/g, ' ').replace(/\.{2,}/g, '.').replace(/\s*,\s*/, ', ')
  const [surname, given] = tidy.split(', ')
  if (given === undefined) return tidy
  const whole = SURNAME_FIRST.find((full) => {
    if (!full.startsWith(`${surname} `)) return false
    const first = full.slice(surname.length + 1)
    return first === given || (given.endsWith('.') && given.length === 2 && first.startsWith(given[0]))
  })
  return whole ?? tidy
}

/** The game `id` from its PGN (`/masters/pgn/<id>`): tags as the source gives them, the names normalised, the moves replayed with chess.js. */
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
    white: normalName(tags.White ?? '?'),
    black: normalName(tags.Black ?? '?'),
    ...(whiteElo !== undefined && { whiteElo }),
    ...(blackElo !== undefined && { blackElo }),
    year,
    ...(event !== undefined && { event }),
    result,
    sans: moves.map((m) => m.san),
    ucis: moves.map((m) => m.from + m.to + (m.promotion ?? '')),
    classical: classicalOverTheBoard(event, known(tags.Site)),
  }
}

/** At most this many model games per opening. */
export const MAX_MODEL_GAMES = 3
/** A model game reaches this move. */
export const MIN_MOVES = 25
/** How many of the main line's positions past the trunk are asked after the chapters'. */
export const MAIN_LINE_DEPTH = 3

/** What the pick needs of the opening: your side, the trunk, and each chapter's path (the trunk through its reply). */
export interface PickOpening {
  side: Side
  trunk: string[]
  chapters: string[][]
}

/** The opening as the pick reads it: the chapters are the root's children, most played first. */
export function pickOpening(tree: OpeningTree, side: Side): PickOpening {
  const band = oneTree(tree)
  const start = bandLine(tree, band)
  const chapters = band.nodes[band.rootId].children.map((id) => [...start, band.nodes[id].opponentMove!.uci])
  return { side, trunk: tree.trunk, chapters }
}

/**
 * The positions the build asks, in order (decisions #17): the trunk's (with your first move, if the root carries
 * one), each chapter's, then the main line's (each node's first child) to `MAIN_LINE_DEPTH`; each once.
 */
export function positionsToAsk(tree: OpeningTree): string[][] {
  const band = oneTree(tree)
  const start = bandLine(tree, band)
  const out = [start]
  let node = band.nodes[band.rootId]
  for (const id of node.children) out.push([...start, band.nodes[id].opponentMove!.uci])
  let path = start
  for (let depth = 0; depth < MAIN_LINE_DEPTH && node.children.length > 0; depth++) {
    node = band.nodes[node.children[0]]
    path = [...path, node.opponentMove!.uci, ...(node.learnerMove ? [node.learnerMove.uci] : [])]
    out.push(path)
  }
  const seen = new Set<string>()
  return out.filter((p) => !seen.has(p.join()) && seen.add(p.join()))
}

const startsWith = (ucis: string[], path: string[]) => path.every((u, i) => ucis[i] === u)
const chapterOf = (c: Candidate, opening: PickOpening) => opening.chapters.findIndex((path) => startsWith(c.ucis, path))

/** The pick, as candidates (see `pickModelGames`). */
function pick(candidates: Candidate[], opening: PickOpening): Candidate[] {
  const won = wonResult(opening.side)
  const seen = new Set<string>()
  const eligible = candidates.filter((c) => {
    if (seen.has(c.id)) return false
    seen.add(c.id)
    return startsWith(c.ucis, opening.trunk) && Math.ceil(c.ucis.length / 2) >= MIN_MOVES && (c.result === won || c.result === '1/2-1/2')
  })
  const byYear = [...eligible].sort((a, b) => b.year - a.year || a.id.localeCompare(b.id))
  const picked: Candidate[] = []
  const chapters = new Set<number>()
  const take = (c: Candidate) => {
    if (picked.length >= MAX_MODEL_GAMES || picked.includes(c)) return
    picked.push(c)
    chapters.add(chapterOf(c, opening))
  }
  const reads = (c: Candidate) => `${gameTitle(c)} · ${c.year}`.toLowerCase()
  const fresh = (c: Candidate) => !picked.some((p) => reads(p) === reads(c))
  const groups = [true, false].flatMap((classical) => [won, '1/2-1/2'].map((result) => byYear.filter((c) => c.classical === classical && c.result === result)))
  for (const group of groups) {
    for (const c of group) if (fresh(c) && chapterOf(c, opening) >= 0 && !chapters.has(chapterOf(c, opening))) take(c)
    for (const c of group) if (fresh(c)) take(c)
  }
  for (const group of groups) for (const c of group) take(c)
  return picked
}

/**
 * An opening's model games (ui-ux 25; decisions #17): of the games that follow the trunk and reach move 25, never
 * one your side lost; classical over-the-board games first (your side's wins, then draws), then the rest the same
 * way. Within each, games through a chapter (the root's children) not picked yet come first, then the rest; later
 * years first. A game that would read like one picked (the same players' surnames and year, as the list names it)
 * comes after every other. At most 3, each once; the committed fields only.
 */
export function pickModelGames(candidates: Candidate[], opening: PickOpening): MasterGame[] {
  return pick(candidates, opening).map(({ ucis: _ucis, classical: _classical, ...game }) => game)
}

/**
 * Whether asking more positions can't better the pick: three classical wins of your side, over three chapters (or
 * every chapter, when there are fewer).
 */
export function enoughModelGames(candidates: Candidate[], opening: PickOpening): boolean {
  const picked = pick(candidates, opening)
  const won = wonResult(opening.side)
  const chapters = new Set(picked.map((c) => chapterOf(c, opening)))
  return (
    picked.length === MAX_MODEL_GAMES &&
    picked.every((c) => c.classical && c.result === won) &&
    chapters.size >= Math.min(MAX_MODEL_GAMES, opening.chapters.length) &&
    !chapters.has(-1)
  )
}
