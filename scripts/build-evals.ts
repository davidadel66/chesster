import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { formatEval, positionKey, showablePositions } from '../src/tree/annotations'
import type { EvalTable, Evaluation, OpeningTree } from '../src/tree/types'
import { formatEvalsFile } from './costs'
import { dataPath, selectOpeningsWithTree } from './openings-cli'
import { ENGINE_DEPTH, evaluateAll, gameOverResult } from './stockfish'

const WORKERS = 4
const ENGINE_LABEL = 'Stockfish 19 (npm stockfish@19.0.0, single-threaded NNUE)'

for (const opening of selectOpeningsWithTree()) {
  const out = dataPath(opening.id, 'evals')
  console.log(`=== ${opening.name} ===`)
  const tree = JSON.parse(readFileSync(dataPath(opening.id, 'tree'), 'utf8')) as OpeningTree
  const keys = showablePositions(tree).map((fen) => ({ fen, key: positionKey(fen) }))

  // Keep evals at the same depth for keys still showable; stale keys and other depths are dropped.
  const previous = existsSync(out) ? (JSON.parse(readFileSync(out, 'utf8')) as EvalTable) : null
  const kept = new Map<string, Evaluation>()
  if (previous?.depth === ENGINE_DEPTH) {
    for (const { key } of keys) if (Object.hasOwn(previous.evals, key)) kept.set(key, previous.evals[key])
  }

  // Game-over positions get their result from chess.js; the engine can't evaluate them (`bestmove (none)`).
  const fresh = new Map<string, Evaluation>()
  const toEvaluate: string[] = []
  for (const { fen, key } of keys) {
    if (kept.has(key)) continue
    const result = gameOverResult(fen)
    if (result) fresh.set(key, result)
    else toEvaluate.push(fen)
  }
  for (const [key, ev] of fresh) console.log(`[game over] ${formatEval(ev)} ${key}`)

  const engineEvals = await evaluateAll(toEvaluate, {
    depth: ENGINE_DEPTH,
    workers: WORKERS,
    onResult: (fen, ev, done, total) => console.log(`[${done}/${total}] ${formatEval(ev)} ${positionKey(fen)}`),
  })
  for (const [key, ev] of engineEvals) fresh.set(key, ev)

  const evals: Record<string, Evaluation> = {}
  for (const { key } of keys) {
    const ev = kept.get(key) ?? fresh.get(key)
    if (!ev) throw new Error(`No eval for ${key}`)
    evals[key] = ev
  }
  // The move costs are kept as they are (build-costs, run after this, brings them up to date with the tree).
  const costs = previous?.depth === ENGINE_DEPTH ? previous.costs : undefined
  const table: EvalTable = { engine: ENGINE_LABEL, depth: ENGINE_DEPTH, evals, ...(costs && { costs }) }
  writeFileSync(out, formatEvalsFile(table))
  console.log(`${opening.id}: evaluated ${fresh.size} new, kept ${kept.size}, total ${keys.length}`)
}
