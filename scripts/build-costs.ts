import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { positionKey } from '../src/tree/annotations'
import type { CostTable, EvalTable, Evaluation, OpeningTree } from '../src/tree/types'
import { askedPositions, costPass, formatEvalsFile } from './costs'
import type { CostEvals } from './costs'
import { readEvalCache, writeEvalCache } from './engine-cache'
import { dataPath, selectOpeningsWithTree } from './openings-cli'
import { ENGINE_DEPTH, evaluateAll } from './stockfish'

// The cost of every legal move but the taught one at each position where Practice asks for your move or a punish
// (easier-learning spec "The cost data"), into `costs` in src/data/<id>.evals.json; run it after build-evals.
// Seeded from the depth-20 engine cache and the committed evals; every other tried position is screened at
// SCREEN_DEPTH and searched again at ENGINE_DEPTH when it costs under FULL_DEPTH_BELOW there. Both depths are
// cached by positionKey under scripts/.cache, so a rerun searches only what's missing.

/**
 * Measured on the 9,662 tried moves under a pawn at depth 20 that were searched at both depths: depth 14 overstated
 * a cost by at most 161 cp (99.9% within 110, 99% within 41).
 */
const SCREEN_DEPTH = 14
/**
 * A pawn (the line under which a move is also good, playable or some of your edge) plus a 200 cp margin over that
 * gap: of the 1,704 moves screened at 250–299 cp, none was under a pawn at depth 20.
 */
const FULL_DEPTH_BELOW = 300
const WORKERS = 6 // other work shares the machine

const started = Date.now()
const minutes = (ms: number) => `${(ms / 60_000).toFixed(1)} min`

const openings = selectOpeningsWithTree().map((opening) => {
  const file = dataPath(opening.id, 'evals')
  const table = JSON.parse(readFileSync(file, 'utf8')) as EvalTable
  if (table.depth !== ENGINE_DEPTH) {
    console.error(`${file} is at depth ${table.depth}, not ${ENGINE_DEPTH}: run npm run build-evals -- ${opening.id} first`)
    process.exit(1)
  }
  const tree = JSON.parse(readFileSync(dataPath(opening.id, 'tree'), 'utf8')) as OpeningTree
  return { opening, file, table, side: tree.learner, asked: askedPositions(tree), bytesBefore: statSync(file).size }
})

const caches: Record<number, Record<string, Evaluation>> = {
  [ENGINE_DEPTH]: readEvalCache(ENGINE_DEPTH),
  [SCREEN_DEPTH]: readEvalCache(SCREEN_DEPTH),
}
const lookup = (depth: number) => (key: string) => (Object.hasOwn(caches[depth], key) ? caches[depth][key] : undefined)
const evals: CostEvals = { full: lookup(ENGINE_DEPTH), screen: lookup(SCREEN_DEPTH) }
const searched: Record<number, number> = { [SCREEN_DEPTH]: 0, [ENGINE_DEPTH]: 0 }

/** Searches `fens` at `depth` into that depth's cache, saving it as it goes (an interrupted run keeps its work). */
async function search(fens: string[], depth: number): Promise<void> {
  const cache = caches[depth]
  const flushEvery = depth === ENGINE_DEPTH ? 100 : 2000
  const t0 = Date.now()
  console.log(`--- ${fens.length} positions at depth ${depth} ---`)
  try {
    await evaluateAll(fens, {
      depth,
      workers: WORKERS,
      onResult: (fen, ev, done, total) => {
        cache[positionKey(fen)] = ev
        searched[depth]++
        if (done % flushEvery === 0 || done === total) {
          writeEvalCache(depth, cache)
          const left = ((Date.now() - t0) / done) * (total - done)
          console.log(`[d${depth} ${done}/${total}] ${minutes(Date.now() - t0)} so far, about ${minutes(left)} left`)
        }
      },
    })
  } finally {
    writeEvalCache(depth, cache)
  }
}

/** One pass over every opening; the positions it lists, deduped across openings. */
function passAll() {
  const passes = openings.map((o) => costPass(o.asked, o.side, evals, FULL_DEPTH_BELOW))
  const unique = (fens: string[]) => [...new Map(fens.map((fen) => [positionKey(fen), fen])).values()]
  return { passes, screen: unique(passes.flatMap((p) => p.screen)), full: unique(passes.flatMap((p) => p.full)) }
}

let pass = passAll()
while (pass.screen.length > 0 || pass.full.length > 0) {
  if (pass.screen.length > 0) await search(pass.screen, SCREEN_DEPTH)
  else await search(pass.full, ENGINE_DEPTH)
  pass = passAll()
}

openings.forEach((o, i) => {
  const costs: CostTable = { screenDepth: SCREEN_DEPTH, fullDepthBelow: FULL_DEPTH_BELOW, positions: pass.passes[i].positions }
  writeFileSync(o.file, formatEvalsFile({ engine: o.table.engine, depth: o.table.depth, evals: o.table.evals, costs }))
  const moves = Object.values(costs.positions).reduce((n, m) => n + Object.keys(m).length, 0)
  const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`
  console.log(`${o.opening.id}: ${o.asked.length} positions, ${moves} moves; ${o.file} ${kb(o.bytesBefore)} → ${kb(statSync(o.file).size)}`)
})
console.log(
  `searched ${searched[SCREEN_DEPTH]} new positions at depth ${SCREEN_DEPTH} and ${searched[ENGINE_DEPTH]} at depth ${ENGINE_DEPTH} in ${minutes(Date.now() - started)}`,
)
