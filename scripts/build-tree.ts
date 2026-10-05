import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { BANDS, OPENINGS, SPEEDS, treeParams } from '../src/openings'
import { positionKey } from '../src/tree/annotations'
import { buildOpeningTree } from '../src/tree/build'
import type { Evaluation, PositionEvaluator } from '../src/tree/types'
import { createHttpExplorer } from './explorer-http'
import { dataPath, selectOpenings } from './openings-cli'
import { evaluateAll, gameOverResult } from './stockfish'

const OUT_DIR = 'src/data'
const CACHE_DIR = 'scripts/.cache'
const DEPTH = 20 // engine-veto search depth; also names the cache, so a depth change starts a fresh one
const EVAL_CACHE = `${CACHE_DIR}/evals-d${DEPTH}.json` // positionKey → Evaluation (Stockfish 19)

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

/** Engine veto evaluator: Stockfish 19 at DEPTH, cached by positionKey; only misses hit the engine. */
const evalCache: Record<string, Evaluation> = { ...committedEvals(), ...validEvals(readJson(EVAL_CACHE)) }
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
    const fresh = await evaluateAll([...misses.values()], { depth: DEPTH, workers: 4 })
    for (const [key, ev] of fresh) evalCache[key] = ev
    mkdirSync(CACHE_DIR, { recursive: true })
    writeFileSync(`${EVAL_CACHE}.tmp`, JSON.stringify(evalCache, null, 2) + '\n')
    renameSync(`${EVAL_CACHE}.tmp`, EVAL_CACHE)
    return fens.map((fen) => evalCache[positionKey(fen)])
  },
}

for (const opening of openings) {
  console.log(`=== ${opening.name} ===`)
  const tree = await buildOpeningTree(opening, BANDS, client, treeParams(opening), SPEEDS, console.log, evaluator)
  mkdirSync(OUT_DIR, { recursive: true })
  writeFileSync(dataPath(opening.id, 'tree'), JSON.stringify(tree, null, 2) + '\n')
}
