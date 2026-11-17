import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { AVAILABLE, SPEEDS, TREE_RATINGS } from '../src/openings'
import { computeOpeningStats } from '../src/tree/stats'
import type { OpeningsStatsFile } from '../src/tree/stats'
import type { EvalTable, OpeningTree } from '../src/tree/types'
import { createHttpExplorer } from './explorer-http'
import { dataPath, selectOpenings } from './openings-cli'

const OUT = 'src/data/openings.stats.json'
const CACHE_DIR = 'scripts/.cache'

const isReady = (id: (typeof AVAILABLE)[number]) => AVAILABLE.includes(id) && existsSync(dataPath(id, 'tree'))
const openings = selectOpenings((o) => isReady(o.id))
for (const o of openings) {
  if (!isReady(o.id)) {
    console.error(`${o.id} isn't in AVAILABLE (src/openings.ts) with a tree file — add its data first`)
    process.exit(1)
  }
}

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const token = process.env.LICHESS_API_KEY
if (!token) {
  console.error(
    'Set LICHESS_API_KEY in .env.local — create a token at https://lichess.org/account/oauth/token (no scopes needed)',
  )
  process.exit(1)
}

const client = createHttpExplorer({
  token,
  speeds: SPEEDS,
  cacheDir: CACHE_DIR,
  onRequest: ({ play, cached }) => console.log(`${cached ? 'cache' : 'net'} ${play.length} plies`),
})

const readJson = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T

// Keep entries for other still-available openings, so `build-stats -- <id>` refreshes just that one.
const previous = existsSync(OUT) ? readJson<OpeningsStatsFile>(OUT) : null
const out: OpeningsStatsFile = { generatedAt: new Date().toISOString(), openings: {} }
for (const id of AVAILABLE) {
  const kept = previous?.openings[id]
  if (kept) out.openings[id] = kept
}

for (const opening of openings) {
  console.log(`=== ${opening.name} ===`)
  const tree = readJson<OpeningTree>(dataPath(opening.id, 'tree'))
  const evals = readJson<EvalTable>(dataPath(opening.id, 'evals'))
  // One tree per opening (ADR 0008): the tree file's single entry, with the start and root positions pooled the same way.
  const one = tree.bands.find((b) => b.bandId === 'all')
  if (!one) throw new Error(`${opening.id}: its tree has no 'all' entry — rebuild it with build-tree`)
  const startPos = await client.position([], TREE_RATINGS)
  const rootPos = await client.position(opening.trunk, TREE_RATINGS)
  const s = computeOpeningStats({ tree: one, evals, startPos, rootPos, side: opening.learner })
  console.log(
    `reach ${(s.reach * 100).toFixed(2)}%, ${s.games} games, ${s.lines} lines, punishable ${s.punishable}/${s.opponentMoves}`,
  )
  out.openings[opening.id] = { all: s } as NonNullable<OpeningsStatsFile['openings'][typeof opening.id]>
}

writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n')
