import { readFileSync, writeFileSync } from 'node:fs'
import { fakeDeps } from '../api/_lib/fake'
import type { FakeDb } from '../api/_lib/fake'
import { syncUser } from '../api/_lib/sync'
import { gameId, readChesscom, toSiteGame as fromChesscom } from '../src/games/chesscom'
import type { ChesscomGameJson } from '../src/games/chesscom'
import { parseNdjson, toSiteGame as fromLichess } from '../src/games/lichess'
import type { LichessGameJson } from '../src/games/lichess'
import { matchAll } from '../src/games/import'
import { walkGame } from '../src/games/match'
import type { SiteGame, Walk } from '../src/games/match'
import { gameRows, monthKey, SUMMARY_VERSION, WINDOW_VERSION } from '../src/games/sync'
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
 *   npm run bench-sync -- --month                        also a Chess.com month whose every game is stored, read with
 *                                                        no ETag (200) and with one (304): fast-sync 04's nothing-new sync
 *   npm run bench-sync -- --rematch [--stored <n>]       also a sync after a version bump over n stored games (500) per
 *                                                        site, all with a stale match: read again from a fake site (a
 *                                                        cursor behind WINDOW_VERSION, the path every bump took before
 *                                                        fast-sync 06) and re-matched from their stored moves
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

if (args.includes('--month')) await monthBench()

/**
 * A sync with nothing new (fast-sync 04): the reader over a fake Chess.com (no network) that serves the fixture's
 * games as one month, every game stored. Without an ETag the month answers 200 and its body is downloaded and
 * decoded, though no PGN is read; with the stored ETag it answers 304 and there is nothing to do.
 */
async function monthBench(): Promise<void> {
  const month = `https://api.chess.com/pub/player/${fixture.username}/games/2026/10`
  const list = JSON.stringify({ archives: [month] })
  const body = JSON.stringify({ games: fixture.chesscom })
  const etag = '"bench"'
  const known = new Set(fixture.chesscom.map((row) => gameId(row.url)))
  const run = async (etags: Record<string, string>) => {
    let requests = 0
    let bytes = 0
    const fake: typeof fetch = (input, init) => {
      requests++
      if (String(input) !== month) return Promise.resolve(new Response(list))
      if (new Headers(init?.headers).get('If-None-Match') === etag) return Promise.resolve(new Response(null, { status: 304 }))
      bytes += body.length
      return Promise.resolve(new Response(body, { headers: { ETag: etag } }))
    }
    const t0 = performance.now()
    const read = await readChesscom(fixture.username, known, fake, { etags })
    return { ms: performance.now() - t0, requests, bytes, added: read.games.length }
  }
  console.log(`\na Chess.com month of ${fixture.chesscom.length} games, all stored: median of ${ROUNDS} reads (the fake site answers at once)`)
  console.log(`${'month asked'.padEnd(20)} ${'requests'.padStart(8)} ${'month bytes'.padStart(11)} ${'new'.padStart(4)} ${'ms'.padStart(8)}`)
  for (const [label, etags] of [['plainly (200)', {}], ['with its ETag (304)', { '2026/10': etag }]] as const) {
    const runs: Awaited<ReturnType<typeof run>>[] = []
    for (let i = 0; i < ROUNDS; i++) runs.push(await run(etags))
    console.log(`${label.padEnd(20)} ${String(runs[0].requests).padStart(8)} ${String(runs[0].bytes).padStart(11)} ${String(runs[0].added).padStart(4)} ${ms(median(runs.map((r) => r.ms)))}`)
  }
}

if (args.includes('--rematch')) await rematchBench(Number(flag('--stored') ?? 500))

/**
 * A sync after a version bump (fast-sync 06), through the function's own `syncUser` over the fake database and a
 * fake site (no network): about `target` stored games per site (a third of a seeded fixture three times that
 * size is in an opening, spread over the last 360 days), every one with a stale match. The site's re-read reaches only the first-sync window
 * (500 games read, a year of months), so it rewrites fewer of them; the re-match rewrites them all.
 */
async function rematchBench(target: number): Promise<void> {
  const side = (id: string) => openingById(id)!.learner
  const made = generateFixture([...trees.values()], side, target * 3)
  // The fixture's games, played evenly over the last 360 days (it makes them three hours apart).
  const now = Date.UTC(2026, 10, 19, 12)
  const at = (i: number) => now - 3_600_000 - Math.floor(((made.chesscom.length - 1 - i) * 360 * 86_400_000) / made.chesscom.length)
  const big: SyncFixture = {
    username: made.username,
    chesscom: made.chesscom.map((row, i) => ({ ...row, end_time: at(i) / 1000 })),
    lichess: made.lichess.map((row, i) => ({ ...row, createdAt: at(made.lichess.length - 1 - i) })),
  }
  const loadTree = (id: OpeningId) => Promise.resolve(trees.get(id)!)
  const month = (ms: number) => new Date(ms).toISOString().slice(0, 7).replace('-', '/')
  const base = `https://api.chess.com/pub/player/${big.username}/games/`
  const byMonth = new Map<string, ChesscomGameJson[]>()
  for (const row of big.chesscom) byMonth.set(month(row.end_time * 1000), [...(byMonth.get(month(row.end_time * 1000)) ?? []), row])
  const bodies = new Map([...byMonth].map(([m, games]) => [m, JSON.stringify({ games })]))
  const archives = JSON.stringify({ archives: [...byMonth.keys()].sort().map((m) => base + m) })
  const ndjson = (since: number, max: number) => big.lichess.filter((g) => g.createdAt >= since).slice(0, max).map((g) => JSON.stringify(g)).join('\n') // prettier-ignore
  const stored = {
    chesscom: gameRows('u1', 'chesscom', (await matchAll(big.chesscom.map((r) => fromChesscom(r, big.username)).filter((g): g is SiteGame => g !== null), loadTree, 'chesscom')).games),
    lichess: gameRows('u1', 'lichess', (await matchAll(big.lichess.map((r) => fromLichess(r, big.username)).filter((g): g is SiteGame => g !== null), loadTree, 'lichess')).games),
  }
  const place = { chesscom: { lastMonth: month(now) }, lichess: { since: now - 1 } }
  const cursors = {
    'read again': { summaryVersion: SUMMARY_VERSION, windowVersion: WINDOW_VERSION - 1 },
    're-matched': { summaryVersion: SUMMARY_VERSION - 1, windowVersion: WINDOW_VERSION },
  }
  const run = async (platform: 'chesscom' | 'lichess', versions: object) => {
    const db: FakeDb = {
      tables: {
        connections: [{ user_id: 'u1', platform, username: big.username, verified: true, cursor: { ...place[platform], ...versions }, last_synced_at: null, last_error: null }],
        games: stored[platform].map((row) => ({ ...row, summary: { ...row.summary, inBookPlies: row.summary.inBookPlies + 1 } })),
      },
      users: {},
      log: [],
    }
    let requests = 0
    let bytes = 0
    const fake: typeof fetch = (input) => {
      const url = new URL(String(input))
      requests++
      let body: string
      if (url.host === 'lichess.org') body = ndjson(Number(url.searchParams.get('since') ?? 0), Number(url.searchParams.get('max') ?? 0))
      else body = url.pathname.endsWith('/archives') ? archives : (bodies.get(monthKey(url.pathname)) ?? '{"games":[]}')
      bytes += body.length
      return Promise.resolve(new Response(body))
    }
    const t0 = performance.now()
    const result = await syncUser(fakeDeps(db, fake, () => now), 'u1', loadTree)
    const error = result.connections[0].last_error
    if (error !== null) throw new Error(error)
    return { ms: performance.now() - t0, requests, bytes, changed: result.changed, trips: db.log!.length }
  }
  console.log(`\na sync after a version bump, every stored game with a stale match: median ms of ${ROUNDS} (the fake site and database answer at once)`)
  console.log(`${'site'.padEnd(9)} ${'stored'.padStart(6)}  ${'the stored games are'.padEnd(20)} ${'site requests'.padStart(13)} ${'site bytes'.padStart(10)} ${'db trips'.padStart(8)} ${'rewritten'.padStart(9)} ${'ms'.padStart(8)}`)
  for (const platform of ['chesscom', 'lichess'] as const) {
    for (const [label, versions] of Object.entries(cursors)) {
      const runs: Awaited<ReturnType<typeof run>>[] = []
      for (let i = 0; i < ROUNDS; i++) runs.push(await run(platform, versions))
      const r = runs[0]
      console.log(`${platform.padEnd(9)} ${String(stored[platform].length).padStart(6)}  ${label.padEnd(20)} ${String(r.requests).padStart(13)} ${String(r.bytes).padStart(10)} ${String(r.trips).padStart(8)} ${String(r.changed).padStart(9)} ${ms(median(runs.map((x) => x.ms)))}`)
    }
  }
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
