import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { AVAILABLE, BANDS, SPEEDS } from '../src/openings'
import type { BandId } from '../src/openings'
import { computeOpeningStats } from '../src/tree/stats'
import type { OpeningBandStats, OpeningsStatsFile } from '../src/tree/stats'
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
  const bands = {} as Record<BandId, OpeningBandStats>
  for (const config of BANDS) {
    const band = tree.bands.find((b) => b.bandId === config.id)
    if (!band) throw new Error(`${opening.id}: band ${config.id} missing from its tree`)
    const startPos = await client.position([], config.ratings)
    const rootPos = await client.position(opening.trunk, config.ratings)
    const s = computeOpeningStats({ tree: band, evals, startPos, rootPos, side: opening.learner })
    bands[config.id] = s
    console.log(
      `${config.label}: reach ${(s.reach * 100).toFixed(2)}%, ${s.games} games, ${s.lines} lines, ` +
        `punishable ${s.punishable}/${s.opponentMoves}`,
    )
  }
  out.openings[opening.id] = bands
}

writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n')
