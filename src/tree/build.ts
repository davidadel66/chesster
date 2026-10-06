import { Chess } from 'chess.js'
import type { BandConfig, OpeningConfig, Side, TreeParams } from '../openings'
import { povScore } from './annotations'
import { formatLine, sanLine } from './format'
import type {
  BandTree,
  ExplorerClient,
  ExplorerMove,
  ExplorerPosition,
  Mistake,
  OpeningTree,
  PositionEvaluator,
  TreeNode,
} from './types'

const total = (p: ExplorerPosition) => p.white + p.draws + p.black
const games = (m: ExplorerMove) => m.white + m.draws + m.black
/** (your wins + draws/2) / games, from `side`'s view. */
const learnerScore = (m: ExplorerMove, side: Side) => ((side === 'white' ? m.white : m.black) + m.draws / 2) / games(m)

/** Replays standard-UCI moves from the initial position; `turn` is the side to move after them. */
function replayUci(moves: string[]): { sans: string[]; fen: string; turn: Side } {
  const chess = new Chess()
  const sans = moves.map((uci) => chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san)
  return { sans, fen: chess.fen(), turn: chess.turn() === 'w' ? 'white' : 'black' }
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
 * games that score at least minLearnerScore for `side`; falls back to the most-played overall. Ties go to the first.
 */
function pickLearnerMove(pos: ExplorerPosition, params: TreeParams, side: Side): ExplorerMove {
  const posTotal = total(pos)
  const qualified = pos.moves.filter(
    (m) => games(m) / posTotal >= params.minLearnerShare && learnerScore(m, side) >= params.minLearnerScore,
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
   * The usual pick; with an evaluator, replaced by the best commonly played move (share >= minCandidateShare)
   * when that scores at least maxLearnerLoss better from your side. `line` = standard UCIs up to `fen`.
   */
  async function chooseLearnerMove(replyPos: ExplorerPosition, fen: string, line: string[]): Promise<ExplorerMove> {
    const popular = pickLearnerMove(replyPos, params, opening.learner)
    if (!evaluator) return popular

    const replyTotal = total(replyPos)
    const candidates = replyPos.moves.filter((m) => games(m) / replyTotal >= params.minCandidateShare)
    if (!candidates.includes(popular)) candidates.push(popular)
    const played = candidates.map((c) => playSan(fen, c.san))
    const scores = (await evaluator.evaluateMany(played.map((p) => p.fen))).map((ev) => povScore(ev, opening.learner))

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

  /**
   * The opponent's mistakes from `node.fen` (gamification spec "Deviation drills"): moves played in at least
   * minMistakeShare of the position's games (and minGames games) that aren't replies, kept (most played first,
   * at most maxMistakes) when the engine's best answer leaves you at least minMistakeGain better than before
   * the move. The punishing move is that best answer. Needs an evaluator with `analyseMany`.
   */
  async function findMistakes(node: TreeNode, pos: ExplorerPosition, replies: ExplorerMove[], line: string[]): Promise<Mistake[]> {
    if (!evaluator?.analyseMany) return []
    const posTotal = total(pos)
    const candidates = pos.moves
      .toSorted((a, b) => games(b) - games(a))
      .filter((m) => !replies.includes(m) && games(m) >= params.minGames && games(m) / posTotal >= params.minMistakeShare)
    if (candidates.length === 0) return []
    const played = candidates.map((c) => playSan(node.fen, c.san))
    const [before, ...after] = await evaluator.analyseMany([node.fen, ...played.map((p) => p.fen)])
    const base = povScore(before.ev, opening.learner)
    const mistakes: Mistake[] = []
    for (let i = 0; i < candidates.length && mistakes.length < params.maxMistakes; i++) {
      const a = after[i]
      if (a.best === null) continue // game over: nothing to punish
      const gain = Math.min(1000, povScore(a.ev, opening.learner) - base)
      if (!(gain >= params.minMistakeGain)) continue
      const punish = playSan(played[i].fen, new Chess(played[i].fen).move({ from: a.best.slice(0, 2), to: a.best.slice(2, 4), promotion: a.best[4] }).san)
      mistakes.push({
        san: played[i].san,
        uci: played[i].uci,
        share: games(candidates[i]) / posTotal,
        games: games(candidates[i]),
        punish: { san: punish.san, uci: punish.uci },
        gain,
      })
      log?.(`[mistake] ${band.label} ${formatLine(sanLine(line))}: ${played[i].san}? ${punish.san}! (+${gain})`)
    }
    return mistakes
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
    const mistakes = await findMistakes(
      node,
      pos,
      kept.map((k) => k.m),
      nodePath,
    )
    if (mistakes.length > 0) node.mistakes = mistakes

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

  const trunkEnd = replayUci(opening.trunk)
  const trunkPos = await client.position(opening.trunk, band.ratings)
  const root: TreeNode = {
    id: 'root',
    parentId: null,
    depth: 0,
    ply: opening.trunk.length,
    fen: trunkEnd.fen,
    opponentMove: null,
    learnerMove: null,
    pathShare: 1,
    games: total(trunkPos),
    opening: trunkPos.opening,
    children: [],
  }
  nodes.root = root

  if (trunkEnd.turn !== opening.learner) {
    await expand(root, opening.trunk, trunkPos)
  } else if (total(trunkPos) >= params.minGames && trunkPos.moves.length > 0) {
    // You're to move after the trunk: the root carries your first move and branches on the replies to it.
    const r = await chooseLearnerMove(trunkPos, trunkEnd.fen, opening.trunk)
    const first = playSan(trunkEnd.fen, r.san)
    const line = [...opening.trunk, first.uci]
    const pos = await client.position(line, band.ratings)
    root.ply = line.length
    root.fen = first.fen
    root.learnerMove = { san: first.san, uci: first.uci, games: games(r), share: games(r) / total(trunkPos) }
    root.games = total(pos)
    root.opening = pos.opening ?? trunkPos.opening
    await expand(root, line, pos)
  }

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
    const first = tree.nodes[tree.rootId].learnerMove
    if (first) log?.(`${band.label}: first move ${first.san}`)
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
