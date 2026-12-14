import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { AVAILABLE } from '../src/openings'
import type { Side } from '../src/openings'
import { bandLine } from '../src/tree/format'
import { oneTree } from '../src/tree/types'
import type { MasterGame, MastersFile, OpeningTree } from '../src/tree/types'
import { MAX_MODEL_GAMES, candidateFromPgn, pickModelGames } from './masters'
import type { Candidate } from './masters'
import { dataPath, selectOpenings } from './openings-cli'

// `npm run build-masters -- <id>` (ui-ux 25, ADR 0019): 1–3 model games per opening from the Lichess masters
// database, written to src/data/<id>.masters.json (none picked: no file). With no id, every AVAILABLE opening.
// It asks the masters explorer for the top games through the trunk, then, while fewer than three games your side
// won are picked, through the main line's first positions; it reads the PGN of each game your side didn't lose
// (serial requests, cached by URL under scripts/.cache/masters/).

const MASTERS = 'https://explorer.lichess.org/masters'
const CACHE_DIR = 'scripts/.cache/masters'
/** How many of the main line's positions past the trunk are asked when the trunk gives too few games. */
const MAIN_LINE_DEPTH = 3
const MIN_INTERVAL_MS = 1100
const RETRY_WAIT_MS = 61_000

const openings = selectOpenings((o) => AVAILABLE.includes(o.id))
for (const o of openings) {
  if (!AVAILABLE.includes(o.id) || !existsSync(dataPath(o.id, 'tree'))) {
    console.error(`${o.id} isn't in AVAILABLE (src/openings.ts) with a tree file — add its data first`)
    process.exit(1)
  }
}

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const token = process.env.LICHESS_API_KEY
if (!token) {
  console.error('Set LICHESS_API_KEY in .env.local — create a token at https://lichess.org/account/oauth/token (no scopes needed)')
  process.exit(1)
}

let lastRequest = 0
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** GET `url` as text, from the cache when it has it; serial, at most one request a MIN_INTERVAL_MS, 429 waits a minute. */
async function get(url: string): Promise<string> {
  const file = join(CACHE_DIR, createHash('sha1').update(url).digest('hex'))
  if (existsSync(file)) return readFileSync(file, 'utf8')
  for (let attempt = 1; ; attempt++) {
    const wait = MIN_INTERVAL_MS - (Date.now() - lastRequest)
    if (wait > 0) await sleep(wait)
    lastRequest = Date.now()
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
    if (res.status === 200) {
      const body = await res.text()
      mkdirSync(CACHE_DIR, { recursive: true })
      writeFileSync(`${file}.tmp`, body)
      renameSync(`${file}.tmp`, file)
      return body
    }
    if (res.status === 401) throw new Error('The masters explorer answered 401: LICHESS_API_KEY is missing or invalid')
    if (res.status === 429 && attempt < 5) {
      console.log('  rate limited, waiting a minute')
      await sleep(RETRY_WAIT_MS)
      continue
    }
    throw new Error(`${url} answered ${res.status}`)
  }
}

interface TopGame {
  id: string
  winner: Side | null
}

/** The top games through the position after `play` (standard UCI from the start). */
async function topGames(play: string[]): Promise<TopGame[]> {
  const params = new URLSearchParams({ play: play.join(','), moves: '0', topGames: '15' })
  const body = JSON.parse(await get(`${MASTERS}?${params}`)) as { topGames?: TopGame[] }
  return body.topGames ?? []
}

/** The positions asked, in order: the trunk (and your first move, if the root carries one), then the main line's. */
function positions(tree: OpeningTree): string[][] {
  const band = oneTree(tree)
  const start = bandLine(tree, band)
  const out = [start]
  let path = start
  let node = band.nodes[band.rootId]
  for (let depth = 0; depth < MAIN_LINE_DEPTH && node.children.length > 0; depth++) {
    node = band.nodes[node.children[0]]
    path = [...path, node.opponentMove!.uci, ...(node.learnerMove ? [node.learnerMove.uci] : [])]
    out.push(path)
  }
  return out
}

/** One game per line, so a diff shows which games changed. */
const formatFile = (file: MastersFile): string => `{\n  "games": [\n${file.games.map((g) => `    ${JSON.stringify(g)}`).join(',\n')}\n  ]\n}\n`

const describe = (g: MasterGame) => `${g.white} – ${g.black}, ${g.event ?? '?'} ${g.year}, ${g.result}, ${Math.ceil(g.sans.length / 2)} moves`

const none: string[] = []
for (const opening of openings) {
  console.log(`=== ${opening.name} ===`)
  const tree = JSON.parse(readFileSync(dataPath(opening.id, 'tree'), 'utf8')) as OpeningTree
  const band = oneTree(tree)
  const start = bandLine(tree, band)
  const chapters = band.nodes[band.rootId].children.map((id) => [...start, band.nodes[id].opponentMove!.uci])
  const pick = { side: opening.learner, trunk: tree.trunk, chapters }
  const won = opening.learner === 'white' ? '1-0' : '0-1'
  const candidates = new Map<string, Candidate>()
  let games: MasterGame[] = []
  for (const play of positions(tree)) {
    const top = await topGames(play)
    // A game your side lost is never picked: its PGN isn't read.
    const wanted = top.filter((g) => g.winner === null || g.winner === opening.learner).filter((g) => !candidates.has(g.id))
    console.log(`${play.length} plies: ${top.length} top games, ${wanted.length} not lost`)
    for (const g of wanted) candidates.set(g.id, candidateFromPgn(g.id, await get(`${MASTERS}/pgn/${g.id}`)))
    games = pickModelGames([...candidates.values()], pick)
    // Enough once three games your side won are picked; draws only stand in until deeper positions are asked.
    if (games.length >= MAX_MODEL_GAMES && games.every((g) => g.result === won)) break
  }
  const out = `src/data/${opening.id}.masters.json`
  if (games.length === 0) {
    none.push(opening.id)
    if (existsSync(out)) rmSync(out)
    console.log('no model game')
    continue
  }
  for (const g of games) console.log(`  ${describe(g)}`)
  writeFileSync(out, formatFile({ games }))
}
if (none.length > 0) console.log(`# no model games: ${none.join(', ')}`)
