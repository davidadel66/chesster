import { Chess } from 'chess.js'
import type { Side } from '../src/openings'
import { finishedEval } from '../src/game/finished'
import { costOf } from '../src/practice/consequence'
import { positionKey, povScore } from '../src/tree/annotations'
import { bandLine, playUci, replayUcis } from '../src/tree/format'
import { mistakesOf, oneTree } from '../src/tree/types'
import type { EvalTable, Evaluation, MoveCost, OpeningTree } from '../src/tree/types'

/**
 * The pure parts of `build-costs` (easier-learning spec "The cost data"): the positions where Practice asks for
 * your move, the moves tried there, the passes that say what to search, and the evals file's layout.
 */

/** A position where Practice asks for your move or a punish (its real FEN, clocks included), with the move(s) taught there. */
export interface AskedPosition {
  key: string
  fen: string
  taught: string[] // standard UCI; two only where lines transpose into a position with different moves
}

/**
 * Every position where Practice asks for your move, deduped by position, first seen first: your band-line moves
 * (the trunk's, plus the root's first move), each node's move, then each punish (the order of `yourMoveKeys`
 * then `punishKeys`).
 */
export function askedPositions(tree: OpeningTree): AskedPosition[] {
  const band = oneTree(tree)
  const byKey = new Map<string, AskedPosition>()
  const add = (fen: string, uci: string) => {
    const key = positionKey(fen)
    const found = byKey.get(key)
    if (found === undefined) byKey.set(key, { key, fen, taught: [uci] })
    else if (!found.taught.includes(uci)) found.taught.push(uci)
  }
  const after = (fen: string, uci: string) => {
    const chess = new Chess(fen)
    playUci(chess, uci)
    return chess.fen()
  }

  const line = replayUcis(bandLine(tree, band))
  for (let i = tree.learner === 'white' ? 0 : 1; i < line.length; i += 2) add(i === 0 ? new Chess().fen() : line[i - 1].fen, line[i].uci)
  for (const node of Object.values(band.nodes)) {
    if (node.parentId === null || !node.opponentMove || !node.learnerMove) continue
    add(after(band.nodes[node.parentId].fen, node.opponentMove.uci), node.learnerMove.uci)
  }
  for (const node of Object.values(band.nodes)) {
    for (const mistake of mistakesOf(node)) add(after(node.fen, mistake.uci), mistake.punish.uci)
  }
  return [...byKey.values()]
}

/** A move you might try instead of the taught one, and the position after it. */
export interface TriedMove {
  uci: string
  fen: string
}

/** Every legal move at the position but the taught ones, by standard UCI. */
export function triedMoves(position: AskedPosition): TriedMove[] {
  const out: TriedMove[] = []
  for (const move of new Chess(position.fen).moves({ verbose: true })) {
    const uci = move.from + move.to + (move.promotion ?? '')
    if (!position.taught.includes(uci)) out.push({ uci, fen: move.after })
  }
  return out.sort((a, b) => (a.uci < b.uci ? -1 : a.uci > b.uci ? 1 : 0))
}

/** The evals a pass reads, by positionKey: at full depth (the committed evals and the engine cache), and at the screen depth. */
export interface CostEvals {
  full: (key: string) => Evaluation | undefined
  screen: (key: string) => Evaluation | undefined
}
export interface CostPass {
  positions: Record<string, Record<string, MoveCost>> // complete once nothing is left to search
  screen: string[] // FENs to search at the screen depth, one per position
  full: string[] // FENs to search again at full depth, one per position
}

/**
 * One pass over the asked positions: each tried move's cost against the taught move's full-depth eval (the better
 * one, from your side, where lines transpose into two), from the tried position's full-depth eval if there is one,
 * else from its screened eval when that costs `fullDepthBelow` or more or allows a mate (a clearly worse move);
 * otherwise the position is listed to search, at the screen depth first. A finished position is scored by chess.js.
 * Run it, search what it lists, and run it again until it lists nothing.
 */
export function costPass(asked: AskedPosition[], side: Side, evals: CostEvals, fullDepthBelow: number): CostPass {
  const positions: CostPass['positions'] = {}
  const screen = new Map<string, string>()
  const full = new Map<string, string>()
  const fullEval = (fen: string) => finishedEval(fen) ?? evals.full(positionKey(fen))

  for (const position of asked) {
    const taughtEvals = position.taught.map((uci) => {
      const chess = new Chess(position.fen)
      playUci(chess, uci)
      const ev = fullEval(chess.fen())
      if (ev === undefined) throw new Error(`No eval after ${uci} at ${position.key}: run npm run build-evals first`)
      return ev
    })
    const taught = taughtEvals.reduce((a, b) => (povScore(b, side) > povScore(a, side) ? b : a))
    const costs: Record<string, MoveCost> = {}
    for (const { uci, fen } of triedMoves(position)) {
      const key = positionKey(fen)
      const known = fullEval(fen)
      if (known !== undefined) {
        costs[uci] = costOf(taught, known, side)
        continue
      }
      const screened = evals.screen(key)
      if (screened === undefined) {
        if (!screen.has(key)) screen.set(key, fen)
        continue
      }
      const cost = costOf(taught, screened, side)
      if (cost === 'allows-mate' || (typeof cost === 'number' && cost >= fullDepthBelow)) costs[uci] = cost
      else if (!full.has(key)) full.set(key, fen)
    }
    positions[position.key] = costs
  }
  return { positions, screen: [...screen.values()], full: [...full.values()] }
}

/**
 * The evals file's text (`build-evals` and `build-costs` both write it): `engine`, `depth` and `evals` as two-space
 * JSON, as before; then `costs`, if any, with each asked position's moves on one line, which keeps the file short.
 */
export function formatEvalsFile(table: EvalTable): string {
  const { costs, ...rest } = table
  const head = JSON.stringify(rest, null, 2)
  if (costs === undefined) return `${head}\n`
  const rows = Object.entries(costs.positions).map(([key, moves]) => `      ${JSON.stringify(key)}: ${JSON.stringify(moves)}`)
  return [
    `${head.slice(0, -2)},`,
    '  "costs": {',
    `    "screenDepth": ${costs.screenDepth},`,
    `    "fullDepthBelow": ${costs.fullDepthBelow},`,
    '    "positions": {',
    rows.join(',\n'),
    '    }',
    '  }',
    '}',
    '',
  ].join('\n')
}
