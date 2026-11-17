import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { OPENINGS, SPEEDS, TREE_RATINGS, treeParams } from '../src/openings'
import { positionKey } from '../src/tree/annotations'
import { buildOpeningTree } from '../src/tree/build'
import type { Analysis, Evaluation, PositionEvaluator } from '../src/tree/types'
import { createHttpExplorer } from './explorer-http'
import { dataPath, selectOpenings } from './openings-cli'
import { analyseAll, gameOverResult } from './stockfish'

const OUT_DIR = 'src/data'
const CACHE_DIR = 'scripts/.cache'
const DEPTH = 20 // search depth for your move's candidates and the mistakes; also names the cache, so a depth change starts a fresh one
const EVAL_CACHE = `${CACHE_DIR}/evals-d${DEPTH}.json` // positionKey → Evaluation (Stockfish 19)
const BEST_CACHE = `${CACHE_DIR}/best-d${DEPTH}.json` // positionKey → best move (standard UCI), for the mistakes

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

function isEvaluation(v: unknown): v is Evaluation {
  if (typeof v !== 'object' || v === null || Array.isArray(v) || Object.keys(v).length !== 1) return false
  const r = v as Record<string, unknown>
  if ('cp' in r) return Number.isInteger(r.cp)
  if ('mate' in r) return Number.isInteger(r.mate) && r.mate !== 0
  return r.result === '1-0' || r.result === '0-1' || r.result === '1/2-1/2'
}

/** The valid positionKey → Evaluation entries of `evals`; anything else counts as missing. */
function validEvals(evals: unknown): Record<string, Evaluation> {
  if (typeof evals !== 'object' || evals === null) return {}
  return Object.fromEntries(Object.entries(evals).filter(([, v]) => isEvaluation(v)))
}

/** Parsed JSON, or undefined when the file is missing or unparseable (a cache miss, not an error). */
function readJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return undefined
  }
}

/** Every opening's committed evals (same engine) at DEPTH; they seed the cache. Evals are keyed by position, so they're shared. */
function committedEvals(): Record<string, Evaluation> {
  const seeded: Record<string, Evaluation> = {}
  for (const o of OPENINGS) {
    const committed = readJson(dataPath(o.id, 'evals')) as { depth?: unknown; evals?: unknown } | undefined
    if (committed?.depth === DEPTH) Object.assign(seeded, validEvals(committed.evals))
  }
  return seeded
}

/** The valid positionKey → UCI entries of a best-move cache. */
function validBest(best: unknown): Record<string, string> {
  if (typeof best !== 'object' || best === null) return {}
  return Object.fromEntries(Object.entries(best).filter(([, v]) => typeof v === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(v)))
}

function writeCache(file: string, data: unknown): void {
  mkdirSync(CACHE_DIR, { recursive: true })
  writeFileSync(`${file}.tmp`, JSON.stringify(data, null, 2) + '\n')
  renameSync(`${file}.tmp`, file)
}

/**
 * Engine evaluator: Stockfish 19 at DEPTH, cached by positionKey; only misses hit the engine. Your move needs
 * evals alone (seeded from every committed evals file); the mistakes need best moves too, which only the
 * best-move cache holds, so a position evaluated before the mistakes existed is analysed once more.
 */
const evalCache: Record<string, Evaluation> = { ...committedEvals(), ...validEvals(readJson(EVAL_CACHE)) }
const bestCache: Record<string, string> = validBest(readJson(BEST_CACHE))
async function analyse(fens: string[], needBest: boolean): Promise<Analysis[]> {
  const misses = new Map<string, string>() // positionKey → fen
  for (const fen of fens) {
    const key = positionKey(fen)
    if (misses.has(key)) continue
    if (Object.hasOwn(evalCache, key) && (!needBest || Object.hasOwn(bestCache, key))) continue
    const result = gameOverResult(fen)
    if (result) evalCache[key] = result
    else misses.set(key, fen)
  }
  if (misses.size > 0) {
    const fresh = await analyseAll([...misses.values()], { depth: DEPTH, workers: 4 })
    for (const [key, a] of fresh) {
      evalCache[key] = a.ev
      if (a.best !== null) bestCache[key] = a.best
    }
    writeCache(EVAL_CACHE, evalCache)
    writeCache(BEST_CACHE, bestCache)
  }
  return fens.map((fen) => {
    const key = positionKey(fen)
    return { ev: evalCache[key], best: Object.hasOwn(bestCache, key) ? bestCache[key] : null }
  })
}
const evaluator: PositionEvaluator = {
  evaluateMany: (fens) => analyse(fens, false).then((as) => as.map((a) => a.ev)),
  analyseMany: (fens) => analyse(fens, true),
}

for (const opening of openings) {
  console.log(`=== ${opening.name} ===`)
  const tree = await buildOpeningTree(opening, TREE_RATINGS, client, treeParams(opening), SPEEDS, console.log, evaluator)
  mkdirSync(OUT_DIR, { recursive: true })
  writeFileSync(dataPath(opening.id, 'tree'), JSON.stringify(tree, null, 2) + '\n')
}
