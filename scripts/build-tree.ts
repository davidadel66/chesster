import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { BANDS, ITALIAN, SPEEDS, TREE_PARAMS } from '../src/openings'
import { positionKey } from '../src/tree/annotations'
import { buildOpeningTree } from '../src/tree/build'
import type { Evaluation, PositionEvaluator } from '../src/tree/types'
import { createHttpExplorer } from './explorer-http'
import { evaluateAll, gameOverResult } from './stockfish'

const OUT_DIR = 'src/data'
const OUT_FILE = `${OUT_DIR}/italian.tree.json`
const CACHE_DIR = 'scripts/.cache'
const EVAL_CACHE = `${CACHE_DIR}/evals-d20.json` // positionKey → Evaluation (Stockfish 19, depth 20)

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

/** Engine veto evaluator: Stockfish 19 at depth 20, cached by positionKey; only misses hit the engine. */
const evalCache: Record<string, Evaluation> = existsSync(EVAL_CACHE)
  ? (JSON.parse(readFileSync(EVAL_CACHE, 'utf8')) as Record<string, Evaluation>)
  : {}
const evaluator: PositionEvaluator = {
  async evaluateMany(fens) {
    const misses = new Map<string, string>() // positionKey → fen
    for (const fen of fens) {
      const key = positionKey(fen)
      if (Object.hasOwn(evalCache, key) || misses.has(key)) continue
      const result = gameOverResult(fen)
      if (result) evalCache[key] = result
      else misses.set(key, fen)
    }
    const fresh = await evaluateAll([...misses.values()], { depth: 20, workers: 4 })
    for (const [key, ev] of fresh) evalCache[key] = ev
    mkdirSync(CACHE_DIR, { recursive: true })
    writeFileSync(EVAL_CACHE, JSON.stringify(evalCache, null, 2) + '\n')
    return fens.map((fen) => evalCache[positionKey(fen)])
  },
}

const tree = await buildOpeningTree(ITALIAN, BANDS, client, TREE_PARAMS, SPEEDS, console.log, evaluator)
mkdirSync(OUT_DIR, { recursive: true })
writeFileSync(OUT_FILE, JSON.stringify(tree, null, 2) + '\n')
