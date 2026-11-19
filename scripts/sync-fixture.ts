import { Chess } from 'chess.js'
import type { ChesscomGameJson } from '../src/games/chesscom'
import type { LichessGameJson } from '../src/games/lichess'
import type { Side } from '../src/openings'
import { lineMoves } from '../src/tree/format'
import { oneTree } from '../src/tree/types'
import type { OpeningTree } from '../src/tree/types'

/**
 * The sync bench's games (fast-sync spec, "The bench"): made up from the committed trees by a seeded generator,
 * so the bench runs offline, the same everywhere, with nobody's real games. About a third follow a line of a
 * tree for a while and then play random legal moves to 40–90 plies; the rest start in openings the app doesn't
 * teach. Each game comes in both sites' shapes: a Chess.com archive row (PGN with clock comments) and a
 * Lichess export row.
 */
export const FIXTURE_USER = 'benchuser'
export const FIXTURE_GAMES = 244
export const FIXTURE_SEED = 20261119

export interface SyncFixture {
  username: string
  chesscom: ChesscomGameJson[] // one month's rows, oldest first, as the archive lists them
  lichess: LichessGameJson[] // newest first, as the export sends them
}

/** mulberry32: a small seeded generator, [0, 1). */
function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// First moves (SAN) of games in none of the app's openings, for each side you play.
const OTHER: Record<Side, string[][]> = {
  white: [['c4', 'e5'], ['Nf3', 'd5', 'g3'], ['e4', 'c5', 'Nf3'], ['d4', 'Nf6', 'c4'], ['e4', 'e5', 'Nc3'], ['b3', 'e5']],
  black: [['e4', 'g6'], ['e4', 'd6', 'd4', 'Nf6'], ['d4', 'Nf6', 'c4', 'g6'], ['c4', 'e5'], ['Nf3', 'd5'], ['e4', 'Nf6'], ['d4', 'e6', 'c4', 'b6']],
}

const pad = (n: number) => String(n).padStart(2, '0')
const clk = (seconds: number) => `0:${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`

function pgnOf(sans: string[], white: string, black: string, result: string, n: number, endMs: number, timeControl: string): string {
  const d = new Date(endMs)
  const date = `${d.getUTCFullYear()}.${pad(d.getUTCMonth() + 1)}.${pad(d.getUTCDate())}`
  const headers = [
    ['Event', 'Live Chess'],
    ['Site', 'Chess.com'],
    ['Date', date],
    ['Round', '-'],
    ['White', white],
    ['Black', black],
    ['Result', result],
    ['Timezone', 'UTC'],
    ['UTCDate', date],
    ['UTCTime', `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`],
    ['WhiteElo', '1500'],
    ['BlackElo', '1500'],
    ['TimeControl', timeControl],
    ['Termination', 'Game over'],
    ['Link', `https://www.chess.com/game/live/${n}`],
  ]
  const left = [600, 600]
  const text = sans.map((san, ply) => {
    left[ply % 2] = Math.max(1, left[ply % 2] - 1 - (ply % 7))
    return `${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? '.' : '...'} ${san} {[%clk ${clk(left[ply % 2])}]}`
  })
  return `${headers.map(([k, v]) => `[${k} "${v}"]`).join('\n')}\n\n${[...text, result].join(' ')}\n`
}

/** `count` games, the same for the same `seed` and trees. */
export function generateFixture(trees: OpeningTree[], openingSide: (id: string) => Side, count = FIXTURE_GAMES, seed = FIXTURE_SEED): SyncFixture {
  const rand = seeded(seed)
  const pick = <T>(xs: T[]): T => xs[Math.floor(rand() * xs.length)]
  const chesscom: ChesscomGameJson[] = []
  const lichess: LichessGameJson[] = []
  const start = Date.UTC(2026, 9, 1, 8)
  for (let i = 0; i < count; i++) {
    const side: Side = i % 2 === 0 ? 'white' : 'black'
    const chess = new Chess()
    if (i % 3 === 0) {
      // In book: a line of one of your openings, to somewhere between its trunk and its end.
      const tree = pick(trees.filter((t) => openingSide(t.openingId) === side))
      const band = oneTree(tree)
      const leaf = pick(Object.values(band.nodes).filter((n) => n.children.length === 0))
      const line = lineMoves(tree, band, leaf.id)
      const keep = tree.trunk.length + Math.floor(rand() * (line.length - tree.trunk.length + 1))
      for (const m of line.slice(0, keep)) chess.move(m.san)
    } else {
      for (const san of pick(OTHER[side])) chess.move(san)
    }
    const plies = 40 + Math.floor(rand() * 51)
    while (chess.history().length < plies && !chess.isGameOver()) chess.move(pick(chess.moves()))
    const sans = chess.history()

    let winner: Side | null = pick<Side | null>(['white', 'black', null])
    if (chess.isCheckmate()) winner = chess.turn() === 'w' ? 'black' : 'white'
    else if (chess.isGameOver()) winner = null
    const result = winner === 'white' ? '1-0' : winner === 'black' ? '0-1' : '1/2-1/2'
    const playedAt = start + i * 3 * 3_600_000
    const speed = i % 4 === 0 ? 'rapid' : 'blitz'
    const [initial, increment] = speed === 'rapid' ? [600, 0] : [180, 2]
    const yours = 1400 + Math.floor(rand() * 200)
    const theirs = 1400 + Math.floor(rand() * 200)
    const ratings = side === 'white' ? { white: yours, black: theirs } : { white: theirs, black: yours }
    const names = side === 'white' ? { white: FIXTURE_USER, black: `opponent${i}` } : { white: `opponent${i}`, black: FIXTURE_USER }
    const code = (s: Side) => (winner === null ? 'agreed' : winner === s ? 'win' : chess.isCheckmate() ? 'checkmated' : 'resigned')
    const n = 9_000_000_000 + i
    const timeControl = increment ? `${initial}+${increment}` : String(initial)

    chesscom.push({
      url: `https://www.chess.com/game/live/${n}`,
      pgn: pgnOf(sans, names.white, names.black, result, n, playedAt, timeControl),
      end_time: playedAt / 1000,
      rated: true,
      rules: 'chess',
      time_class: speed,
      time_control: timeControl,
      white: { username: names.white, rating: ratings.white, result: code('white') },
      black: { username: names.black, rating: ratings.black, result: code('black') },
    })
    lichess.unshift({
      id: `bench${String(i).padStart(3, '0')}`,
      createdAt: playedAt,
      moves: sans.join(' '),
      ...(winner ? { winner } : {}),
      speed,
      clock: { initial, increment },
      players: { white: { user: { name: names.white }, rating: ratings.white }, black: { user: { name: names.black }, rating: ratings.black } },
    })
  }
  return { username: FIXTURE_USER, chesscom, lichess }
}
