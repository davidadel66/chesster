import { Chess } from 'chess.js'
import type { OpeningConfig, Side, TreeParams } from '../openings'
import { povScore } from './annotations'
import { formatLine, sanLine } from './format'
import type {
  Analysis,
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

/** The first of the most played moves (explorer order breaks equal games). */
const mostPlayed = (moves: ExplorerMove[]): ExplorerMove => moves.reduce((best, m) => (games(m) > games(best) ? m : best))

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

/** The one pooled tree's entry in the tree file's `bands` (ADR 0008). */
const POOL = { bandId: 'all', label: 'All ratings' } as const

/**
 * The candidates for your move (ADR 0009), in explorer order: the moves played in at least minLearnerShare of the
 * position's games. Where the line `continues` after your move, those with at least minGames games when there are
 * any, so the line has games to grow from. No move at the share: the most played move alone.
 */
function yourMoveCandidates(pos: ExplorerPosition, params: TreeParams, continues: boolean): ExplorerMove[] {
  const posTotal = total(pos)
  const common = pos.moves.filter((m) => games(m) / posTotal >= params.minLearnerShare)
  if (common.length === 0) return [mostPlayed(pos.moves)]
  const grown = continues ? common.filter((m) => games(m) >= params.minGames) : []
  return grown.length > 0 ? grown : common
}

/**
 * Your move among `candidates` (ADR 0009), given each one's score from your side (`povScore`; a missing or
 * non-finite score never wins): the most played of those within pickMargin (inclusive) of the best score, equal
 * games to explorer order. No usable score at all: the most played candidate.
 */
function pickYourMove(candidates: ExplorerMove[], scores: Array<number | undefined>, params: TreeParams): ExplorerMove {
  const usable = (s: number | undefined): s is number => typeof s === 'number' && Number.isFinite(s)
  const valid = scores.filter(usable)
  if (valid.length === 0) return mostPlayed(candidates)
  const best = Math.max(...valid)
  const near = candidates.filter((_, i) => {
    const s = scores[i]
    return usable(s) && s >= best - params.pickMargin
  })
  return mostPlayed(near)
}

/**
 * The opponent's mistakes at `fen` (gamification spec "Deviation drills"), from `pos`, the explorer's position there
 * at the mistakes' ratings: moves played in at least minMistakeShare of its games (and minGames games) that aren't
 * `replies` (the tree's, by SAN), kept (most played first, at most maxMistakes) when the engine's best answer leaves
 * you (`learner`) at least minMistakeGain better than before the move. The punishing move is that best answer.
 * `line` = standard UCIs up to `fen`, for the log.
 */
async function mistakesAt(
  learner: Side,
  fen: string,
  line: string[],
  pos: ExplorerPosition,
  replies: string[],
  params: TreeParams,
  analyse: (fens: string[]) => Promise<Analysis[]>,
  log?: (msg: string) => void,
): Promise<Mistake[]> {
  const posTotal = total(pos)
  const candidates = pos.moves
    .toSorted((a, b) => games(b) - games(a))
    .filter((m) => !replies.includes(m.san) && games(m) >= params.minGames && games(m) / posTotal >= params.minMistakeShare)
  if (candidates.length === 0) return []
  const played = candidates.map((c) => playSan(fen, c.san))
  const [before, ...after] = await analyse([fen, ...played.map((p) => p.fen)])
  const base = povScore(before.ev, learner)
  const mistakes: Mistake[] = []
  for (let i = 0; i < candidates.length && mistakes.length < params.maxMistakes; i++) {
    const a = after[i]
    if (a.best === null) continue // game over: nothing to punish
    const gain = Math.min(1000, povScore(a.ev, learner) - base)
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
    log?.(`[mistake] ${formatLine(sanLine(line))}: ${played[i].san}? ${punish.san}! (+${gain})`)
  }
  return mistakes
}

/** The opponent's moves the tree keeps as replies at `pos`: at least minShare, the maxChildren most played. */
function keptReplies(pos: ExplorerPosition, params: TreeParams): Array<{ m: ExplorerMove; share: number }> {
  const posTotal = total(pos)
  return pos.moves
    .toSorted((a, b) => games(b) - games(a)) // stable: ties keep explorer order
    .map((m) => ({ m, share: games(m) / posTotal }))
    .filter((c) => c.share >= params.minShare)
    .slice(0, params.maxChildren)
}

/**
 * Sets the mistakes (`mistakesAt`) of every node of `band` where the opponent is to move, from the explorer's games
 * at `mistakeRatings` there (one-tree 07). The replies they must not be are the node's children, or at a leaf the
 * moves the tree would keep there (`keptReplies` of the tree's own ratings). A leaf after a move with fewer than
 * minGames games is skipped: no move there can have minGames games. `position(id, line, ratings)` answers the
 * explorer for the node `id` at `line`.
 */
async function findTreeMistakes(
  band: BandTree,
  opening: Pick<BuildOpening, 'learner' | 'trunk'>,
  params: TreeParams,
  mistakeRatings: number[],
  position: (id: string, line: string[], ratings: number[]) => Promise<ExplorerPosition>,
  analyse: (fens: string[]) => Promise<Analysis[]>,
  log?: (msg: string) => void,
): Promise<void> {
  const root = band.nodes[band.rootId]
  const rootLine = root.learnerMove ? [...opening.trunk, root.learnerMove.uci] : opening.trunk
  const learnerTurn = opening.learner === 'white' ? 'w' : 'b'
  const samePool = mistakeRatings.join(',') === band.ratings.join(',')
  for (const node of Object.values(band.nodes)) {
    delete node.mistakes
    if (node.fen.split(' ')[1] === learnerTurn) continue // your move: nothing for the opponent to get wrong
    const line = node.id === band.rootId ? rootLine : [...rootLine, ...node.id.split('.')]
    let replies: string[]
    let pooled: ExplorerPosition | undefined
    if (node.children.length > 0) {
      replies = node.children.map((id) => {
        const reply = band.nodes[id].opponentMove
        if (!reply) throw new Error(`${id}: a child without the opponent's move`)
        return reply.san
      })
    } else {
      const size = node.id === band.rootId ? node.games : (node.learnerMove?.games ?? 0)
      if (size < params.minGames) continue
      pooled = await position(node.id, line, band.ratings)
      replies = keptReplies(pooled, params).map((k) => k.m.san)
    }
    const low = samePool && pooled ? pooled : await position(node.id, line, mistakeRatings)
    const mistakes = await mistakesAt(opening.learner, node.fen, line, low, replies, params, analyse, log)
    if (mistakes.length > 0) node.mistakes = mistakes
  }
}

/**
 * Builds the one tree of `opening` from the explorer's games at `ratings` (pooled). With an evaluator your move is
 * the engine's pick (ADR 0009) and the tree carries the opponent's mistakes (with `analyseMany`), found in the games
 * at `mistakeRatings` (default `ratings`; the data build passes MISTAKE_RATINGS, the games under 1400) wherever
 * the opponent is to move (`findTreeMistakes`); without one, your move is the most played candidate.
 */
export async function buildTree(
  opening: BuildOpening,
  ratings: number[],
  client: ExplorerClient,
  params: TreeParams,
  log?: (msg: string) => void,
  evaluator?: PositionEvaluator,
  mistakeRatings: number[] = ratings,
): Promise<BandTree> {
  const nodes: Record<string, TreeNode> = {}
  const known = new Map<string, ExplorerPosition>() // node id → the pooled position there, as fetched

  /**
   * Your move at `fen` (ADR 0009): one evaluateMany over the candidates' resulting positions. `line` = standard
   * UCIs up to `fen`; `continues` = the line will be expanded after your move. Logs `[pick]` when the taught move
   * isn't the position's most played.
   */
  async function chooseYourMove(pos: ExplorerPosition, fen: string, line: string[], continues: boolean): Promise<ExplorerMove> {
    const candidates = yourMoveCandidates(pos, params, continues)
    let scores: Array<number | undefined> = []
    if (evaluator) {
      const evals = await evaluator.evaluateMany(candidates.map((c) => playSan(fen, c.san).fen))
      scores = candidates.map((_, i) => (evals[i] ? povScore(evals[i], opening.learner) : undefined))
    }
    const taught = pickYourMove(candidates, scores, params)
    const popular = mostPlayed(pos.moves)
    if (taught !== popular) {
      log?.(`[pick] ${formatLine(sanLine(line))}: ${popular.san} → ${taught.san}`)
    }
    return taught
  }

  async function expand(node: TreeNode, nodePath: string[], pos: ExplorerPosition): Promise<void> {
    const posTotal = total(pos)
    if (node.depth >= params.maxDepth || posTotal < params.minGames) return

    const kept = keptReplies(pos, params)
    const prefix = node.id === 'root' ? '' : node.id + '.'

    for (const { m, share } of kept) {
      const opp = playSan(node.fen, m.san)
      const replyPos = await client.position([...nodePath, opp.uci], ratings)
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

      const continues = pathShare >= params.minPathShare && depth < params.maxDepth
      const r = await chooseYourMove(replyPos, opp.fen, [...nodePath, opp.uci], continues)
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

      if (continues) {
        const childPath = [...nodePath, opp.uci, learn.uci]
        const nextPos = await client.position(childPath, ratings)
        known.set(child.id, nextPos)
        child.opening = nextPos.opening ?? replyPos.opening ?? node.opening
        await expand(child, childPath, nextPos)
      }
    }
  }

  const trunkEnd = replayUci(opening.trunk)
  const trunkPos = await client.position(opening.trunk, ratings)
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
    known.set('root', trunkPos)
    await expand(root, opening.trunk, trunkPos)
  } else if (total(trunkPos) >= params.minGames && trunkPos.moves.length > 0) {
    // You're to move after the trunk: the root carries your first move and branches on the replies to it.
    const r = await chooseYourMove(trunkPos, trunkEnd.fen, opening.trunk, true) // the line always continues from the root
    const first = playSan(trunkEnd.fen, r.san)
    const line = [...opening.trunk, first.uci]
    const pos = await client.position(line, ratings)
    root.ply = line.length
    root.fen = first.fen
    root.learnerMove = { san: first.san, uci: first.uci, games: games(r), share: games(r) / total(trunkPos) }
    root.games = total(pos)
    root.opening = pos.opening ?? trunkPos.opening
    known.set('root', pos)
    await expand(root, line, pos)
  }

  const band: BandTree = { ...POOL, ratings, rootId: 'root', nodes }
  const analyse = evaluator?.analyseMany
  if (analyse) {
    const positionAt = (id: string, line: string[], at: number[]): Promise<ExplorerPosition> => {
      const pos = known.get(id)
      return pos && at.join(',') === ratings.join(',') ? Promise.resolve(pos) : client.position(line, at)
    }
    await findTreeMistakes(band, opening, params, mistakeRatings, positionAt, (fens) => analyse.call(evaluator, fens), log)
  }
  return band
}

/** The opening's tree file: one tree from the explorer's games at `ratings` pooled (`TREE_RATINGS`), as `bands`' one entry. */
export async function buildOpeningTree(
  opening: BuildOpening,
  ratings: number[],
  client: ExplorerClient,
  params: TreeParams,
  speeds: string[],
  log?: (msg: string) => void,
  evaluator?: PositionEvaluator,
  mistakeRatings: number[] = ratings,
): Promise<OpeningTree> {
  const { sans: trunkSan } = replayUci(opening.trunk)
  const tree = await buildTree(opening, ratings, client, params, log, evaluator, mistakeRatings)
  const all = Object.values(tree.nodes)
  const leaves = all.filter((n) => n.children.length === 0).length
  const maxDepth = Math.max(...all.map((n) => n.depth))
  const first = tree.nodes[tree.rootId].learnerMove
  if (first) log?.(`First move ${first.san}`)
  log?.(`${all.length} nodes, ${leaves} leaves, max depth ${maxDepth}`)
  return {
    openingId: opening.id,
    name: opening.name,
    learner: opening.learner,
    trunk: opening.trunk,
    trunkSan,
    speeds,
    params,
    generatedAt: new Date().toISOString(),
    bands: [tree],
  }
}

/**
 * `tree` with its mistakes found again in the games at `mistakeRatings` (`findTreeMistakes`, with the tree's own
 * params), everything else unchanged (`generatedAt` too): the mistakes a fresh build would give. The input is left
 * alone.
 */
export async function addMistakes(
  tree: OpeningTree,
  client: ExplorerClient,
  mistakeRatings: number[],
  evaluator: Required<PositionEvaluator>,
  log?: (msg: string) => void,
): Promise<OpeningTree> {
  const out = structuredClone(tree)
  for (const band of out.bands) {
    await findTreeMistakes(band, tree, tree.params, mistakeRatings, (_, line, ratings) => client.position(line, ratings), (fens) => evaluator.analyseMany(fens), log)
  }
  return out
}
