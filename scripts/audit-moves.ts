import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { AVAILABLE, OPENINGS } from '../src/openings'
import { formatEval, positionKey, povScore } from '../src/tree/annotations'
import { bandLine, lineMoves, playUci } from '../src/tree/format'
import type { Analysis, Evaluation, OpeningTree } from '../src/tree/types'
import { dataPath } from './openings-cli'
import { analyseAll } from './stockfish'

/**
 * Audit of the taught moves: at every position where a tree teaches your move, Stockfish's best move and
 * eval at DEPTH against the eval after the taught move (White's view, flipped to your side). Writes
 * `.scratch/audit/taught-moves.md`. Shares the build-tree caches, so only unseen positions hit the engine.
 */
const DEPTH = 20
const CACHE_DIR = 'scripts/.cache'
const EVAL_CACHE = `${CACHE_DIR}/evals-d${DEPTH}.json`
const BEST_CACHE = `${CACHE_DIR}/best-d${DEPTH}.json`
const OUT = '.scratch/audit/taught-moves.md'

const readJson = (f: string): unknown => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {})
const evalCache = readJson(EVAL_CACHE) as Record<string, Evaluation>
const bestCache = readJson(BEST_CACHE) as Record<string, string>
const write = (file: string, data: unknown) => {
  mkdirSync(CACHE_DIR, { recursive: true })
  writeFileSync(`${file}.tmp`, JSON.stringify(data, null, 2) + '\n')
  renameSync(`${file}.tmp`, file)
}

interface Row {
  opening: string
  band: string
  line: string
  taught: string
  taughtEval: Evaluation
  best: string
  bestEval: Evaluation
  loss: number // centipawns from your side, taught vs best
  games: number
}

const only = process.argv.slice(2).filter((a) => !a.startsWith('-'))
const openings = OPENINGS.filter((o) => AVAILABLE.includes(o.id) && (only.length === 0 || only.includes(o.id)))
const rows: Row[] = []
const toAnalyse = new Map<string, string>() // positionKey → fen (positions before your move)
const taughtPositions: { fen: string; openingId: string; band: string; nodeId: string }[] = []

for (const o of openings) {
  const tree = JSON.parse(readFileSync(dataPath(o.id, 'tree'), 'utf8')) as OpeningTree
  const committed = JSON.parse(readFileSync(dataPath(o.id, 'evals'), 'utf8')) as { evals: Record<string, Evaluation> }
  Object.assign(evalCache, committed.evals)
  for (const band of tree.bands) {
    for (const node of Object.values(band.nodes)) {
      if (!node.learnerMove) continue
      let before: string
      if (node.parentId === null) {
        const line = bandLine(tree, band).slice(0, -1) // the trunk: the root's first move is the last band-line move
        const c = new Chess()
        for (const u of line) playUci(c, u)
        before = c.fen()
      } else {
        const c = new Chess(band.nodes[node.parentId].fen)
        playUci(c, node.opponentMove!.uci)
        before = c.fen()
      }
      taughtPositions.push({ fen: before, openingId: o.id, band: band.bandId, nodeId: node.id })
      const key = positionKey(before)
      if (!Object.hasOwn(bestCache, key) || !Object.hasOwn(evalCache, key)) toAnalyse.set(key, before)
    }
  }
}
console.log(`${taughtPositions.length} taught moves; ${toAnalyse.size} positions to analyse at depth ${DEPTH}`)
if (toAnalyse.size > 0) {
  let n = 0
  const fresh = await analyseAll([...toAnalyse.values()], {
    depth: DEPTH,
    workers: 4,
    timeoutMs: 600_000, // a few positions take minutes at depth 20 on the single-threaded build
    onResult: (fen, a: Analysis, done, total) => {
      evalCache[positionKey(fen)] = a.ev
      if (a.best) bestCache[positionKey(fen)] = a.best
      if (++n % 25 === 0 || done === total) {
        write(EVAL_CACHE, evalCache)
        write(BEST_CACHE, bestCache)
        console.log(`[${done}/${total}]`)
      }
    },
  })
  for (const [key, a] of fresh) {
    evalCache[key] = a.ev
    if (a.best) bestCache[key] = a.best
  }
  write(EVAL_CACHE, evalCache)
  write(BEST_CACHE, bestCache)
}

for (const o of openings) {
  const tree = JSON.parse(readFileSync(dataPath(o.id, 'tree'), 'utf8')) as OpeningTree
  for (const band of tree.bands) {
    for (const node of Object.values(band.nodes)) {
      if (!node.learnerMove) continue
      const tp = taughtPositions.find((t) => t.openingId === o.id && t.band === band.bandId && t.nodeId === node.id)!
      const key = positionKey(tp.fen)
      const best = bestCache[key]
      const bestEval = evalCache[key] // the position's eval is the eval of its best line
      const taughtEval = evalCache[positionKey(node.fen)]
      if (!best || !bestEval || !taughtEval) continue
      const bestSan = playUci(new Chess(tp.fen), best).san
      const loss = Math.max(0, povScore(bestEval, tree.learner) - povScore(taughtEval, tree.learner))
      const line = lineMoves(tree, band, node.id).map((m) => m.san)
      rows.push({
        opening: tree.name,
        band: band.label,
        line: line.slice(0, -1).join(' '),
        taught: node.learnerMove.san,
        taughtEval,
        best: bestSan,
        bestEval,
        loss: Math.min(loss, 1000),
        games: node.games,
      })
    }
  }
}

rows.sort((a, b) => b.loss - a.loss)
const same = rows.filter((r) => r.best === r.taught).length
const bucket = (lo: number, hi: number) => rows.filter((r) => r.best !== r.taught && r.loss >= lo && r.loss < hi).length
const md: string[] = [
  `# Audit of the taught moves (${new Date().toISOString().slice(0, 10)}, Stockfish 19 depth ${DEPTH})`,
  '',
  `Positions audited: ${rows.length}. The taught move is the engine's best move in ${same} (${Math.round((100 * same) / rows.length)}%).`,
  `Where it differs: ${bucket(0, 30)} within 0.3 pawns, ${bucket(30, 100)} between 0.3 and 1.0, ${bucket(100, 10_000)} a pawn or more worse.`,
  '',
  '| Loss | Opening | Level | Position | Taught (eval) | Best (eval) | Games |',
  '|---:|---|---|---|---|---|---:|',
  ...rows
    .filter((r) => r.best !== r.taught)
    .map(
      (r) =>
        `| ${(r.loss / 100).toFixed(2)} | ${r.opening} | ${r.band} | ${r.line} | ${r.taught} (${formatEval(r.taughtEval)}) | ${r.best} (${formatEval(r.bestEval)}) | ${r.games.toLocaleString('en-US')} |`,
    ),
  '',
]
mkdirSync('.scratch/audit', { recursive: true })
writeFileSync(OUT, md.join('\n'))
console.log(md.slice(0, 4).join('\n'))
console.log(`→ ${OUT}`)
