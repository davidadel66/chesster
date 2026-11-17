import { Chess } from 'chess.js'
import type { OpeningId, Side } from '../openings'
import { positionKey, povScore } from './annotations'
import { playUci } from './format'
import { FALLBACK, ONE_TREE } from './types'
import type { BandTree, EvalTable, Evaluation, ExplorerPosition, Opening, TreeNode } from './types'

/** Shares in `topReplies` and `branches`. */
export interface ReplyShare {
  san: string
  share: number
}

/** One root reply for the 3D gallery: the opponent move, the taught answer, and the opponent's next moves. */
export interface Branch extends ReplyShare {
  reply: string | null // the learner's reply SAN; null when the line ends without one
  children: ReplyShare[] // that child's own children's opponent moves, in order (max 5)
}

export interface OpeningBandStats {
  opening: Opening | null // the band root's opening (eco + name), for the gallery title
  reach: number // trunk-position total games / start-position total games (0..1)
  games: number // total(rootPos), the trunk position (before your first move, if any)
  white: number // trunk-position W/D/L as fractions summing to 1
  draws: number
  black: number
  evalAtRoot: Evaluation // from evals[positionKey(root.fen)]
  lines: number // leaf count of the band tree
  maxDepth: number // max node depth
  nodes: number
  opponentMoves: number // count of non-root nodes (each = one opponent move)
  punishable: number // non-root nodes whose opponent move swings the eval ≥ +100cp for you
  punishRate: number // punishable / opponentMoves (0 when opponentMoves is 0)
  topReplies: ReplyShare[] // root.children's opponent moves, in order (max 5)
  branches: Branch[] // one per root child (max 5), children order at both levels
  rootLearnerUci?: string // your first move after the trunk at this level (the root's learnerMove); omitted when none
  rootLearnerSan?: string
}

export interface OpeningsStatsFile {
  generatedAt: string
  openings: Partial<Record<OpeningId, Record<string, OpeningBandStats>>> // per opening, one key: 'all' (read it with `openingStats`)
}

/**
 * An opening's stats: its `all` entry, or until ticket 05 rebuilds the data the three-level data's 1400–1800
 * entry; undefined when the file has none. Nothing else reads the key.
 */
export function openingStats(file: OpeningsStatsFile, id: OpeningId): OpeningBandStats | undefined {
  const entry = file.openings[id]
  if (!entry) return undefined
  return Object.hasOwn(entry, ONE_TREE) ? entry[ONE_TREE] : Object.hasOwn(entry, FALLBACK) ? entry[FALLBACK] : undefined
}

/** A swing of at least this many centipawns for you makes an opponent move punishable. */
export const PUNISH_CP = 100
const MAX_REPLIES = 5

const total = (p: ExplorerPosition) => p.white + p.draws + p.black

function replyShare(node: TreeNode): ReplyShare {
  if (!node.opponentMove) throw new Error(`Node ${node.id} has no opponent move`)
  return { san: node.opponentMove.san, share: node.opponentMove.share }
}

/** True iff the opponent move into `node` hands `side` ≥ PUNISH_CP (before = parent fen, after = + that move). */
function isPunishable(node: TreeNode, parent: TreeNode, evals: EvalTable, side: Side): boolean {
  if (!node.opponentMove) return false
  const chess = new Chess(parent.fen)
  playUci(chess, node.opponentMove.uci)
  const before = evals.evals[positionKey(parent.fen)]
  const after = evals.evals[positionKey(chess.fen())]
  if (!before || !after) return false
  return povScore(after, side) - povScore(before, side) >= PUNISH_CP
}

/**
 * Gallery numbers for one band: popularity and results from the explorer, shape and punish rate from the tree.
 * `side` is yours (default White): the punish rate counts the opponent moves you can punish. `rootPos` is the
 * trunk position, so reach, games and W/D/L match the other side's opening; the root eval is the root's position.
 */
export function computeOpeningStats(input: {
  tree: BandTree
  evals: EvalTable
  startPos: ExplorerPosition
  rootPos: ExplorerPosition
  side?: Side
}): OpeningBandStats {
  const { tree, evals, startPos, rootPos, side = 'white' } = input
  const root = tree.nodes[tree.rootId]
  const evalAtRoot = evals.evals[positionKey(root.fen)]
  if (!evalAtRoot) throw new Error(`No eval for the root position ${positionKey(root.fen)}`)

  const all = Object.values(tree.nodes)
  const nonRoot = all.filter((n) => n.parentId !== null)
  const punishable = nonRoot.filter((n) => isPunishable(n, tree.nodes[n.parentId as string], evals, side)).length
  const games = total(rootPos)
  const childrenOf = (n: TreeNode) => n.children.slice(0, MAX_REPLIES).map((id) => tree.nodes[id])

  const firstMove = root.learnerMove ? { rootLearnerUci: root.learnerMove.uci, rootLearnerSan: root.learnerMove.san } : {}

  return {
    opening: root.opening,
    reach: games / total(startPos),
    games,
    white: rootPos.white / games,
    draws: rootPos.draws / games,
    black: rootPos.black / games,
    evalAtRoot,
    lines: all.filter((n) => n.children.length === 0).length,
    maxDepth: Math.max(...all.map((n) => n.depth)),
    nodes: all.length,
    opponentMoves: nonRoot.length,
    punishable,
    punishRate: nonRoot.length === 0 ? 0 : punishable / nonRoot.length,
    topReplies: childrenOf(root).map(replyShare),
    branches: childrenOf(root).map((child) => ({
      ...replyShare(child),
      reply: child.learnerMove?.san ?? null,
      children: childrenOf(child).map(replyShare),
    })),
    ...firstMove,
  }
}
