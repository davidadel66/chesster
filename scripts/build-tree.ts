import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { MISTAKE_RATINGS, SPEEDS, TREE_RATINGS, treeParams } from '../src/openings'
import { buildOpeningTree } from '../src/tree/build'
import { createCachedEvaluator } from './engine-cache'
import { createHttpExplorer } from './explorer-http'
import { dataPath, selectOpenings } from './openings-cli'

const OUT_DIR = 'src/data'
const CACHE_DIR = 'scripts/.cache'

const openings = selectOpenings() // before the key check, so an unknown id fails fast

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const token = process.env.LICHESS_API_KEY
if (!token) {
  console.error(
    'Set LICHESS_API_KEY in .env.local — create a token at https://lichess.org/account/oauth/token (no scopes needed)',
  )
  process.exit(1)
}

let n = 0
const client = createHttpExplorer({
  token,
  speeds: SPEEDS,
  cacheDir: CACHE_DIR,
  onRequest: ({ play, cached }) => {
    n++
    console.log(`#${n} ${cached ? 'cache' : 'net'} ${play.length} plies`)
  },
})

const evaluator = createCachedEvaluator()

for (const opening of openings) {
  console.log(`=== ${opening.name} ===`)
  const tree = await buildOpeningTree(opening, TREE_RATINGS, client, treeParams(opening), SPEEDS, console.log, evaluator, MISTAKE_RATINGS)
  mkdirSync(OUT_DIR, { recursive: true })
  writeFileSync(dataPath(opening.id, 'tree'), JSON.stringify(tree, null, 2) + '\n')
}
