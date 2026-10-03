import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { BANDS, ITALIAN, SPEEDS, TREE_PARAMS } from '../src/openings'
import { buildOpeningTree } from '../src/tree/build'
import { createHttpExplorer } from './explorer-http'

const OUT_DIR = 'src/data'
const OUT_FILE = `${OUT_DIR}/italian.tree.json`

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
  cacheDir: 'scripts/.cache',
  onRequest: ({ play, cached }) => {
    n++
    console.log(`#${n} ${cached ? 'cache' : 'net'} ${play.length} plies`)
  },
})

const tree = await buildOpeningTree(ITALIAN, BANDS, client, TREE_PARAMS, SPEEDS, console.log)
mkdirSync(OUT_DIR, { recursive: true })
writeFileSync(OUT_FILE, JSON.stringify(tree, null, 2) + '\n')
