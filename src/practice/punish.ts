import { DEFAULT_POSITION } from 'chess.js'
import type { DrillState, Rng } from '../drill'
import { isDue, moveState } from '../progress/progress'
import type { Progress } from '../progress/progress'
import { punishKey } from '../tree/annotations'
import { lineMoves } from '../tree/format'
import { mistakesOf, oneTree } from '../tree/types'
import type { BandTree, Mistake, OpeningTree, TreeNode } from '../tree/types'
import { chooseLine, completeLine, skipLine } from './session'
import type { PlanEntry, PracticeSession, Stop } from './session'

/**
 * Punish mode (gamification spec "Deviation drills"): the opponent leaves the book with one of the tree's
 * mistakes and you must find the punishing move. Each punish is one of your moves with its own key, so it is
 * New, Learning or Known like any other and the session machinery (allowance, retry queue, counters) is
 * reused unchanged: a punish's id stands where a line's leaf id would. Every function is pure.
 */
export interface Punish {
  id: string // `${nodeId}#${mistake.uci}`
  nodeId: string
  mistake: Mistake
  key: string // the punishing move's key
  weight: number // the node's path share times the mistake's share
}

/** Every punish of the tree, in node order then mistake order. */
export function punishesOf(band: BandTree): Punish[] {
  const out: Punish[] = []
  for (const node of Object.values(band.nodes)) {
    for (const mistake of mistakesOf(node)) {
      out.push({
        id: `${node.id}#${mistake.uci}`,
        nodeId: node.id,
        mistake,
        key: punishKey(node, mistake),
        weight: node.pathShare * mistake.share,
      })
    }
  }
  return out
}

/** The punish with the greatest weight among `candidates`; an exact tie takes one `rng()` call. */
function heaviest(candidates: Punish[], skipped: string[], rng: Rng): Punish | null {
  if (candidates.length === 0) return null
  const skipRank = (p: Punish) => skipped.indexOf(p.id)
  const cmp = (a: Punish, b: Punish) => skipRank(a) - skipRank(b) || b.weight - a.weight
  const top = candidates.reduce((a, b) => (cmp(b, a) < 0 ? b : a))
  const tied = candidates.filter((p) => cmp(p, top) === 0)
  if (tied.length === 1) return tied[0]
  return tied[Math.min(tied.length - 1, Math.floor(rng() * tied.length))]
}

/** One weighted pick (one `rng()` call). */
function weighted(punishes: Punish[], rng: Rng): Punish {
  const total = punishes.reduce((sum, p) => sum + p.weight, 0)
  const r = rng() * total
  let cumulative = 0
  for (const p of punishes) {
    cumulative += p.weight
    if (cumulative > r) return p
  }
  return punishes[punishes.length - 1]
}

/**
 * The next punish, by your progress at `now`, in the spirit of `pickLine`: a queued retry once two others
 * have started; else a due punish (the heaviest); else, within the session's New allowance, a New one; else,
 * after "Review anyway", one by weight; else a waiting retry early; else none, `stop` saying why ('cap' while
 * New punishes remain, else 'caught-up'; an opening without mistakes is caught up at once).
 */
export function pickPunish(
  s: PracticeSession,
  tree: OpeningTree,
  progress: Progress,
  now: number,
  rng: Rng,
): { session: PracticeSession; punish: Punish | null } {
  const all = punishesOf(oneTree(tree))
  const byId = new Map(all.map((p) => [p.id, p]))
  let picked: Punish | null = null
  let newLeft = false
  if (s.retry.length > 0 && s.sinceRetry >= 2 && byId.has(s.retry[0])) {
    picked = byId.get(s.retry[0]) ?? null
  } else {
    const open = all.filter((p) => !s.retry.includes(p.id))
    picked = heaviest(
      open.filter((p) => isDue(progress, p.key, now)),
      s.skipped,
      rng,
    )
    const news = open.filter((p) => moveState(progress, p.key) === 'new' && !s.introduced.includes(p.key))
    newLeft = news.length > 0
    if (picked === null && s.newAllowance - s.introduced.length > 0) picked = heaviest(news, s.skipped, rng)
    if (picked === null && s.reviewAnyway && all.length > 0) picked = weighted(all, rng)
    if (picked === null && s.retry.length > 0) picked = byId.get(s.retry[0]) ?? null
  }
  if (picked === null) {
    const stop: Stop = newLeft ? 'cap' : 'caught-up'
    return { session: { ...s, stop, current: null }, punish: null }
  }
  return { session: chooseLine(s, picked.id), punish: picked }
}

/**
 * The session's list in Punish (practice-fork spec §8): punishes are not planned ahead, so the plan holds the
 * ones done and the one in hand, each joining as it is picked. One that comes back after a slip is one more
 * entry, `retryOf` the slipped entry it repeats (one picked again after a skip or a clean go is not a retry).
 */
export function startPunish(
  s: PracticeSession,
  tree: OpeningTree,
  progress: Progress,
  now: number,
  rng: Rng,
): { session: PracticeSession; punish: Punish | null } {
  const { session, punish } = pickPunish(s, tree, progress, now, rng)
  if (punish === null) return { session, punish }
  const earlier = session.plan.findLastIndex((e) => e.leafId === punish.id)
  const retryOf = earlier !== -1 && session.plan[earlier].state === 'slipped' ? earlier : null
  const entry: PlanEntry = { leafId: punish.id, state: 'now', retryOf }
  return { session: { ...session, plan: [...session.plan, entry] }, punish }
}

const markNow = (plan: PlanEntry[], state: PlanEntry['state']): PlanEntry[] =>
  plan.map((e) => (e.state === 'now' ? { ...e, state } : e))

/** The punish in hand is done (`completeLine`): its entry becomes clean or slipped. The same state when there is none. */
export function completePunish(s: PracticeSession): PracticeSession {
  if (s.current === null) return s
  return { ...completeLine(s), plan: markNow(s.plan, s.current.slips > 0 ? 'slipped' : 'clean') }
}

/** Skip: the punish in hand goes to the back of the line-up (`skipLine`) and its entry becomes skipped. */
export function skipPunish(s: PracticeSession): PracticeSession {
  if (s.current === null) return s
  return { ...skipLine(s), plan: markNow(s.plan, 'skipped') }
}

/** The punish with this id in the opening's tree, or null for an id the tree doesn't have. */
export function punishById(tree: OpeningTree, id: string): Punish | null {
  return punishesOf(oneTree(tree)).find((p) => p.id === id) ?? null
}

/**
 * A drill for one punish: a two-node tree (the node's position as root; the mistake as the one reply, answered
 * by the punish), already at the node's position with the line so far on the board, the opponent to move.
 * The panel's usual flow then plays the mistake, takes your attempt (the hint ladder included) and completes.
 */
export function punishDrill(tree: OpeningTree, punish: Punish): DrillState {
  const band = oneTree(tree)
  const node = band.nodes[punish.nodeId]
  const line = lineMoves(tree, band, punish.nodeId)
  const moves = line.map((m) => m.uci)
  const afterPunish = line.length > 0 ? line[line.length - 1].fen : DEFAULT_POSITION
  const root: TreeNode = {
    ...node,
    id: 'root',
    parentId: null,
    depth: 0,
    opponentMove: null,
    learnerMove: null,
    children: ['m'],
    mistakes: [],
  }
  const reply: TreeNode = {
    id: 'm',
    parentId: 'root',
    depth: 1,
    ply: node.ply + 2,
    fen: afterPunish, // replaced below once both moves are played
    opponentMove: { san: punish.mistake.san, uci: punish.mistake.uci, share: punish.mistake.share, games: punish.mistake.games },
    learnerMove: { san: punish.mistake.punish.san, uci: punish.mistake.punish.uci, games: punish.mistake.games },
    pathShare: punish.weight,
    games: punish.mistake.games,
    opening: node.opening,
    children: [],
    mistakes: [],
  }
  const drillBand: BandTree = { ...band, nodes: { root, m: reply } }
  return {
    trunk: moves,
    side: tree.learner,
    band: drillBand,
    fen: node.fen,
    moves,
    nodeId: 'root',
    status: 'opponent-to-move',
    wrongAttempts: 0,
    lastResult: null,
    targetLeafId: 'm',
  }
}
