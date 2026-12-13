import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { OPENINGS } from '../src/openings'
import { positionKey } from '../src/tree/annotations'
import type { Analysis, Evaluation, PositionEvaluator } from '../src/tree/types'
import { dataPath } from './openings-cli'
import { ENGINE_DEPTH, analyseAll, gameOverResult } from './stockfish'

/** The git-ignored cache of explorer calls and engine results the data scripts share. */
export const CACHE_DIR = 'scripts/.cache'
/** positionKey → Evaluation (Stockfish 19) searched at `depth`: ENGINE_DEPTH's is shared by every data script, build-costs screens at a lower one. */
const evalCacheFile = (depth: number) => `${CACHE_DIR}/evals-d${depth}.json`
const BEST_CACHE = `${CACHE_DIR}/best-d${ENGINE_DEPTH}.json` // positionKey → best move (standard UCI), for the mistakes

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

/** Every opening's committed evals (same engine) at ENGINE_DEPTH; they seed the cache. Evals are keyed by position, so they're shared. */
function committedEvals(): Record<string, Evaluation> {
  const seeded: Record<string, Evaluation> = {}
  for (const o of OPENINGS) {
    const committed = readJson(dataPath(o.id, 'evals')) as { depth?: unknown; evals?: unknown } | undefined
    if (committed?.depth === ENGINE_DEPTH) Object.assign(seeded, validEvals(committed.evals))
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

/** The cached evals at `depth`; at ENGINE_DEPTH, seeded with every committed evals file. */
export function readEvalCache(depth: number): Record<string, Evaluation> {
  return { ...(depth === ENGINE_DEPTH ? committedEvals() : {}), ...validEvals(readJson(evalCacheFile(depth))) }
}

/** Replaces the cache of evals at `depth` (written to a temporary file, then renamed). */
export function writeEvalCache(depth: number, evals: Record<string, Evaluation>): void {
  writeCache(evalCacheFile(depth), evals)
}

/**
 * Engine evaluator: Stockfish 19 at ENGINE_DEPTH, cached by positionKey; only misses hit the engine. Your move needs
 * evals alone (seeded from every committed evals file); the mistakes need best moves too, which only the
 * best-move cache holds, so a position evaluated before the mistakes existed is analysed once more.
 */
export function createCachedEvaluator(): Required<PositionEvaluator> {
  const evalCache = readEvalCache(ENGINE_DEPTH)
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
      const fresh = await analyseAll([...misses.values()], { depth: ENGINE_DEPTH, workers: 4 })
      for (const [key, a] of fresh) {
        evalCache[key] = a.ev
        if (a.best !== null) bestCache[key] = a.best
      }
      writeEvalCache(ENGINE_DEPTH, evalCache)
      writeCache(BEST_CACHE, bestCache)
    }
    return fens.map((fen) => {
      const key = positionKey(fen)
      return { ev: evalCache[key], best: Object.hasOwn(bestCache, key) ? bestCache[key] : null }
    })
  }
  return {
    evaluateMany: (fens) => analyse(fens, false).then((as) => as.map((a) => a.ev)),
    analyseMany: (fens) => analyse(fens, true),
  }
}
