import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { MISTAKE_RATINGS, SPEEDS } from '../src/openings'
import { addMistakes } from '../src/tree/build'
import type { OpeningTree } from '../src/tree/types'
import { CACHE_DIR, createCachedEvaluator } from './engine-cache'
import { createHttpExplorer } from './explorer-http'
import { dataPath, selectOpeningsWithTree } from './openings-cli'

// Recomputes only the mistakes of the committed trees, from the games under 1400 (MISTAKE_RATINGS), at every
// position with the opponent to move (leaves after your move too: one pooled call each for the replies the tree
// would keep there); the rest of the tree file is left as it is. Then run build-evals and notes-todo.

const openings = selectOpeningsWithTree() // before the key check, so an unknown id fails fast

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
const count = (tree: OpeningTree) => tree.bands.reduce((s, b) => s + Object.values(b.nodes).reduce((t, x) => t + (x.mistakes?.length ?? 0), 0), 0)

for (const opening of openings) {
  console.log(`=== ${opening.name} ===`)
  const file = dataPath(opening.id, 'tree')
  const tree = JSON.parse(readFileSync(file, 'utf8')) as OpeningTree
  if (tree.speeds.join(',') !== SPEEDS.join(',')) {
    console.error(`${file} was built for the speeds ${tree.speeds.join(', ')}, not ${SPEEDS.join(', ')}: run build-tree instead`)
    process.exit(1)
  }
  const out = await addMistakes(tree, client, MISTAKE_RATINGS, evaluator, console.log)
  console.log(`${count(tree)} → ${count(out)} mistakes`)
  writeFileSync(file, JSON.stringify(out, null, 2) + '\n')
}
