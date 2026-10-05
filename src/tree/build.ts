import { Chess } from 'chess.js'
import type { BandConfig, OpeningConfig, TreeParams } from '../openings'
import { evalScore } from './annotations'
import { formatLine, sanLine } from './format'
import type {
  BandTree,
  ExplorerClient,
  ExplorerMove,
  ExplorerPosition,
  OpeningTree,
  PositionEvaluator,
  TreeNode,
} from './types'

const total = (p: ExplorerPosition) => p.white + p.draws + p.black
const games = (m: ExplorerMove) => m.white + m.draws + m.black
const learnerScore = (m: ExplorerMove) => (m.white + m.draws / 2) / games(m)

/** Replays standard-UCI moves from the initial position. */
function replayUci(moves: string[]): { sans: string[]; fen: string } {
  const chess = new Chess()
  const sans = moves.map((uci) => chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san)
  return { sans, fen: chess.fen() }
}

/**
 * Plays a SAN on `fen` and returns its standard UCI (never Lichess's king-takes-rook castling uci).
 * chess.js throws on an illegal SAN; that error is deliberately not caught.
 */
function playSan(fen: string, san: string): { san: string; uci: string; fen: string } {
  const chess = new Chess(fen)
  const m = chess.move(san)
  return { san: m.san, uci: m.from + m.to + (m.promotion ?? ''), fen: chess.fen() }
}

/** What the builder needs from an opening (tests build castle-test fixtures that aren't real OPENINGS). */
export type BuildOpening = Pick<OpeningConfig, 'name' | 'learner' | 'trunk'> & { id: string }

/**
 * Your move (ADR 0001): the most-played move among those played in at least minLearnerShare of the position's
 * games that score at least minLearnerScore for White; falls back to the most-played overall. Ties go to the first.
 */
function pickLearnerMove(pos: ExplorerPosition, params: TreeParams): ExplorerMove {
  const posTotal = total(pos)
  const qualified = pos.moves.filter(
    (m) => games(m) / posTotal >= params.minLearnerShare && learnerScore(m) >= params.minLearnerScore,
  )
  const pool = qualified.length > 0 ? qualified : pos.moves
  return pool.reduce((best, m) => (games(m) > games(best) ? m : best))
}

export async function buildBandTree(
  opening: BuildOpening,
  band: BandConfig,
  client: ExplorerClient,
  params: TreeParams,
  log?: (msg: string) => void,
  evaluator?: PositionEvaluator,
): Promise<BandTree> {
  const nodes: Record<string, TreeNode> = {}

  /**
   * The usual pick; with an evaluator, replaced by the best commonly played reply (share >= minCandidateShare)
   * when that scores at least maxLearnerLoss better. `line` = standard UCIs up to the opponent's move.
   */
  async function chooseLearnerMove(replyPos: ExplorerPosition, fen: string, line: string[]): Promise<ExplorerMove> {
    const popular = pickLearnerMove(replyPos, params)
    if (!evaluator) return popular

    const replyTotal = total(replyPos)
    const candidates = replyPos.moves.filter((m) => games(m) / replyTotal >= params.minCandidateShare)
    if (!candidates.includes(popular)) candidates.push(popular)
    const played = candidates.map((c) => playSan(fen, c.san))
    const scores = (await evaluator.evaluateMany(played.map((p) => p.fen))).map(evalScore)

    // Max score; ties go to more games, then to the earlier candidate (explorer order).
    let best = 0
    for (let i = 1; i < candidates.length; i++) {
      const better = scores[i] > scores[best] || (scores[i] === scores[best] && games(candidates[i]) > games(candidates[best]))
      if (better) best = i
    }
    const usual = candidates.indexOf(popular)
    const gain = scores[best] - scores[usual]
    if (!(gain >= params.maxLearnerLoss)) return popular // written so a NaN score never vetoes

    log?.(`[veto] ${band.label} ${formatLine(sanLine(line))}: ${played[usual].san} → ${played[best].san}`)
    return candidates[best]
  }

  async function expand(node: TreeNode, nodePath: string[], pos: ExplorerPosition): Promise<void> {
    const posTotal = total(pos)
    if (node.depth >= params.maxDepth || posTotal < params.minGames) return

    const kept = pos.moves
      .toSorted((a, b) => games(b) - games(a)) // stable: ties keep explorer order
      .map((m) => ({ m, share: games(m) / posTotal }))
      .filter((c) => c.share >= params.minShare)
      .slice(0, params.maxChildren)
    const prefix = node.id === 'root' ? '' : node.id + '.'

    for (const { m, share } of kept) {
      const opp = playSan(node.fen, m.san)
      const replyPos = await client.position([...nodePath, opp.uci], band.ratings)
      const opponentMove = { san: opp.san, uci: opp.uci, share, games: games(m) }
      const pathShare = node.pathShare * share
      const depth = node.depth + 1

      if (total(replyPos) < params.minGames || replyPos.moves.length === 0) {
        const child: TreeNode = {
          id: prefix + opp.uci,
          parentId: node.id,
          depth,
          ply: node.ply + 1,
          fen: opp.fen,
          opponentMove,
          learnerMove: null,
          pathShare,
          games: games(m),
          opening: replyPos.opening ?? node.opening,
          children: [],
        }
        nodes[child.id] = child
        node.children.push(child.id)
        continue
      }

      const r = await chooseLearnerMove(replyPos, opp.fen, [...nodePath, opp.uci])
      const learn = playSan(opp.fen, r.san)
      const child: TreeNode = {
        id: prefix + opp.uci + '.' + learn.uci,
        parentId: node.id,
        depth,
        ply: node.ply + 2,
        fen: learn.fen,
        opponentMove,
        learnerMove: { san: learn.san, uci: learn.uci, games: games(r) },
        pathShare,
        games: games(m),
        opening: replyPos.opening ?? node.opening,
        children: [],
      }
      nodes[child.id] = child
      node.children.push(child.id)

      if (child.pathShare >= params.minPathShare && child.depth < params.maxDepth) {
        const childPath = [...nodePath, opp.uci, learn.uci]
        const nextPos = await client.position(childPath, band.ratings)
        child.opening = nextPos.opening ?? replyPos.opening ?? node.opening
        await expand(child, childPath, nextPos)
      }
    }
  }

  const { fen } = replayUci(opening.trunk)
  const rootPos = await client.position(opening.trunk, band.ratings)
  const root: TreeNode = {
    id: 'root',
    parentId: null,
    depth: 0,
    ply: opening.trunk.length,
    fen,
    opponentMove: null,
    learnerMove: null,
    pathShare: 1,
    games: total(rootPos),
    opening: rootPos.opening,
    children: [],
  }
  nodes.root = root
  await expand(root, opening.trunk, rootPos)

  return { bandId: band.id, label: band.label, ratings: band.ratings, rootId: 'root', nodes }
}

export async function buildOpeningTree(
  opening: BuildOpening,
  bands: BandConfig[],
  client: ExplorerClient,
  params: TreeParams,
  speeds: string[],
  log?: (msg: string) => void,
  evaluator?: PositionEvaluator,
): Promise<OpeningTree> {
  const { sans: trunkSan } = replayUci(opening.trunk)
  const built: BandTree[] = []
  for (const band of bands) {
    log?.(`Building band ${band.label}…`)
    const tree = await buildBandTree(opening, band, client, params, log, evaluator)
    const all = Object.values(tree.nodes)
    const leaves = all.filter((n) => n.children.length === 0).length
    const maxDepth = Math.max(...all.map((n) => n.depth))
    log?.(`${band.label}: ${all.length} nodes, ${leaves} leaves, max depth ${maxDepth}`)
    built.push(tree)
  }
  return {
    openingId: opening.id,
    name: opening.name,
    learner: opening.learner,
    trunk: opening.trunk,
    trunkSan,
    speeds,
    params,
    generatedAt: new Date().toISOString(),
    bands: built,
  }
}
