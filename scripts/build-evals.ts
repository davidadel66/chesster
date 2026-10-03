import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { formatEval, positionKey, showablePositions } from '../src/tree/annotations'
import type { EvalTable, Evaluation, OpeningTree } from '../src/tree/types'
import { evaluateAll } from './stockfish'

const DEPTH = 20
const WORKERS = 4
const TREE_FILE = 'src/data/italian.tree.json'
const OUT = 'src/data/italian.evals.json'
const ENGINE_LABEL = 'Stockfish 19 (npm stockfish@19.0.0, single-threaded NNUE)'

const tree = JSON.parse(readFileSync(TREE_FILE, 'utf8')) as OpeningTree
const keys = showablePositions(tree).map((fen) => ({ fen, key: positionKey(fen) }))

// Keep evals at the same depth for keys still showable; stale keys and other depths are dropped.
const previous = existsSync(OUT) ? (JSON.parse(readFileSync(OUT, 'utf8')) as EvalTable) : null
const kept = new Map<string, Evaluation>()
if (previous?.depth === DEPTH) {
  for (const { key } of keys) if (Object.hasOwn(previous.evals, key)) kept.set(key, previous.evals[key])
}

// Game-over positions get their result from chess.js; the engine can't evaluate them (`bestmove (none)`).
const fresh = new Map<string, Evaluation>()
const toEvaluate: string[] = []
for (const { fen, key } of keys) {
  if (kept.has(key)) continue
  const chess = new Chess(fen)
  if (!chess.isGameOver()) toEvaluate.push(fen)
  else if (chess.isCheckmate()) fresh.set(key, { result: chess.turn() === 'b' ? '1-0' : '0-1' })
  else fresh.set(key, { result: '1/2-1/2' })
}
for (const [key, ev] of fresh) console.log(`[game over] ${formatEval(ev)} ${key}`)

const engineEvals = await evaluateAll(toEvaluate, {
  depth: DEPTH,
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
const table: EvalTable = { engine: ENGINE_LABEL, depth: DEPTH, evals }
writeFileSync(OUT, JSON.stringify(table, null, 2) + '\n')
console.log(`evaluated ${fresh.size} new, kept ${kept.size}, total ${keys.length}`)
