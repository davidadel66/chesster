import { readFileSync, writeFileSync } from 'node:fs'
import { gameId, toSiteGame as fromChesscom } from '../src/games/chesscom'
import type { ChesscomGameJson } from '../src/games/chesscom'
import { parseNdjson, toSiteGame as fromLichess } from '../src/games/lichess'
import type { LichessGameJson } from '../src/games/lichess'
import { walkGame } from '../src/games/match'
import type { SiteGame, Walk } from '../src/games/match'
import { AVAILABLE, OPENINGS, openingById } from '../src/openings'
import type { OpeningId } from '../src/openings'
import type { GameSummary } from '../src/progress/progress'
import type { OpeningTree } from '../src/tree/types'
import { dataPath } from './openings-cli'
import { generateFixture } from './sync-fixture'
import type { SyncFixture } from './sync-fixture'

/**
 * The CPU a sync spends on its games (fast-sync spec, "The bench"): milliseconds to parse the sites' rows, to
 * find each game's opening, and to match the games that have one. Offline; no test asserts the numbers.
 *
 *   npm run bench-sync                                   the seeded fixture (scripts/sync-fixture.ts), both sites' shapes
 *   npm run bench-sync -- --games <file> --user <name>   a local export instead: a Chess.com archive month (JSON) or
 *                                                        a Lichess export (NDJSON); keep it out of git (*.games.json, *.games.ndjson)
 *   npm run bench-sync -- --write-golden                 rewrite src/games/__fixtures__/walk.golden.json from the
 *                                                        fixture with this matcher (after a tree rebuild; see src/games/import.test.ts)
 */
const GOLDEN = 'src/games/__fixtures__/walk.golden.json'
const ROUNDS = 5
const args = process.argv.slice(2)
const flag = (name: string): string | undefined => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined)

const available = OPENINGS.filter((o) => (AVAILABLE as readonly string[]).includes(o.id))
const trees = new Map<OpeningId, OpeningTree>(available.map((o) => [o.id, JSON.parse(readFileSync(dataPath(o.id, 'tree'), 'utf8')) as OpeningTree]))

function localExport(file: string, username: string): SyncFixture {
  const text = readFileSync(file, 'utf8')
  let month: { games?: ChesscomGameJson[] } | null = null
  try {
    month = JSON.parse(text) as { games?: ChesscomGameJson[] }
  } catch {
    // not one JSON document: a Lichess export, a row per line
  }
  return month?.games ? { username, chesscom: month.games, lichess: [] } : { username, chesscom: [], lichess: parseNdjson(text) }
}

const file = flag('--games')
const user = flag('--user')
if (file !== undefined && user === undefined) {
  console.error('usage: npm run bench-sync -- --games <file> --user <name>')
  process.exit(2)
}
const fixture = file !== undefined ? localExport(file, user!) : generateFixture([...trees.values()], (id) => openingById(id)!.learner)

interface Round {
  games: number
  matched: number
  parse: number
  detect: number
  match: number
  summaries: Record<string, GameSummary>
}

function round<Row>(rows: Row[], read: (row: Row, username: string) => SiteGame | null, source: 'chesscom' | 'lichess'): Round {
  const t0 = performance.now()
  const games = rows.map((row) => read(row, fixture.username)).filter((g): g is SiteGame => g !== null)
  const t1 = performance.now()
  const walks: [SiteGame, Walk][] = []
  for (const game of games) {
    const walk = walkGame(game, available)
    if (walk) walks.push([game, walk])
  }
  const t2 = performance.now()
  const summaries: Record<string, GameSummary> = {}
  for (const [game, walk] of walks) {
    const summary = walk.summary(trees.get(walk.opening.id)!, source)
    if (summary) summaries[game.id] = summary
  }
  const t3 = performance.now()
  return { games: rows.length, matched: Object.keys(summaries).length, parse: t1 - t0, detect: t2 - t1, match: t3 - t2, summaries }
}

const rounds = Array.from({ length: ROUNDS }, () => ({
  chesscom: round(fixture.chesscom, (row, name) => fromChesscom(row, name), 'chesscom'),
  lichess: round(fixture.lichess, fromLichess, 'lichess'),
}))

const median = (xs: number[]): number => xs.slice().sort((a, b) => a - b)[Math.floor(xs.length / 2)]
const ms = (x: number): string => x.toFixed(1).padStart(8)
const total = (r: Round): number => r.parse + r.detect + r.match
console.log(`${file ?? 'the seeded fixture'}: ms, the first run (its first site builds the trees' indexes) and the median of ${ROUNDS}`)
console.log(`${'site'.padEnd(9)} ${'games'.padStart(5)} ${'matched'.padStart(7)}  ${'run'.padEnd(6)} ${'parse'.padStart(8)} ${'detect'.padStart(8)} ${'match'.padStart(8)} ${'total'.padStart(8)}`)
for (const site of ['chesscom', 'lichess'] as const) {
  const runs = rounds.map((r) => r[site])
  if (runs[0].games === 0) continue
  const head = `${site.padEnd(9)} ${String(runs[0].games).padStart(5)} ${String(runs[0].matched).padStart(7)} `
  console.log(`${head} ${'first'.padEnd(6)} ${ms(runs[0].parse)} ${ms(runs[0].detect)} ${ms(runs[0].match)} ${ms(total(runs[0]))}`)
  console.log(`${head} ${'median'.padEnd(6)} ${ms(median(runs.map((r) => r.parse)))} ${ms(median(runs.map((r) => r.detect)))} ${ms(median(runs.map((r) => r.match)))} ${ms(median(runs.map(total)))}`)
}

if (args.includes('--write-golden')) {
  if (file !== undefined) {
    console.error('--write-golden writes from the seeded fixture, not from --games')
    process.exit(2)
  }
  // Every seventh game, in alternating pairs to Chess.com's shape and Lichess's, so both get both sides and games in and out of book.
  const sampled = (i: number, pair: number) => i % 7 === 0 && Math.floor(i / 14) % 2 === pair
  const chesscom = fixture.chesscom.filter((_, i) => sampled(i, 0))
  const lichess: LichessGameJson[] = fixture.lichess.slice().reverse().filter((_, i) => sampled(i, 1))
  const summaries: Record<string, GameSummary | null> = {}
  for (const row of chesscom) summaries[gameId(row.url)] = rounds[0].chesscom.summaries[gameId(row.url)] ?? null
  for (const row of lichess) summaries[row.id] = rounds[0].lichess.summaries[row.id] ?? null
  writeFileSync(GOLDEN, `${JSON.stringify({ username: fixture.username, chesscom, lichess, summaries }, null, 1)}\n`)
  console.log(`wrote ${GOLDEN}: ${Object.keys(summaries).length} games, ${Object.values(summaries).filter((s) => s !== null).length} in an opening`)
}
