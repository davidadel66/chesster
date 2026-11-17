import { Chess, DEFAULT_POSITION } from 'chess.js'
import type { Side } from './openings'
import { bandLine, playUci } from './tree/format'
import { oneTree } from './tree/types'
import type { BandTree, OpeningTree, TreeNode } from './tree/types'

export type Rng = () => number // [0,1)

/** Standard 32-bit mulberry32. */
export function mulberry32(seed: number): Rng {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type DrillStatus = 'your-move' | 'opponent-to-move' | 'complete'
export interface DrillState {
  trunk: string[] // the band line (`bandLine`): the trunk, plus your first move when the root carries one
  side?: Side // the side you play; White when absent
  band: BandTree
  fen: string
  moves: string[] // standard UCI moves played so far from the initial position
  nodeId: string | null // null while inside the band line; 'root' once it is complete; then the current node
  status: DrillStatus
  wrongAttempts: number // wrong legal attempts at the current expected move
  lastResult: 'correct' | 'wrong' | 'illegal' | null
  targetLeafId?: string // set: the opponent always plays toward this leaf (no rng); absent: weighted by share
}

/** FEN after playing a standard-UCI move on `fen`; chess.js throws if it's illegal. */
function fenAfter(fen: string, uci: string): string {
  const chess = new Chess(fen)
  playUci(chess, uci)
  return chess.fen()
}

const inTrunk = (state: DrillState) => state.moves.length < state.trunk.length

/** Who is to move after `moves` plies from the initial position (White moves first). */
const sideToMove = (moves: string[]): Side => (moves.length % 2 === 0 ? 'white' : 'black')

/**
 * The status once the band-line move that made `moves` is on the board, whoever played it: the root once
 * the band line is complete (the opponent's replies come next, or none: complete), else the next mover's turn.
 */
function afterBandLineMove(state: DrillState, moves: string[]): Pick<DrillState, 'nodeId' | 'status'> {
  if (moves.length === state.trunk.length) {
    return { nodeId: 'root', status: state.band.nodes.root.children.length ? 'opponent-to-move' : 'complete' }
  }
  return { nodeId: null, status: sideToMove(moves) === (state.side ?? 'white') ? 'your-move' : 'opponent-to-move' }
}

/**
 * A drill from the initial position. With `targetLeafId` (a childless node of the opening's tree; 'root' only when the
 * root has no children) the opponent plays the line to that leaf; otherwise it picks replies by share.
 */
export function startDrill(tree: OpeningTree, targetLeafId?: string): DrillState {
  const band = oneTree(tree)
  if (targetLeafId !== undefined) {
    if (!Object.hasOwn(band.nodes, targetLeafId)) throw new Error(`Unknown target node id: ${targetLeafId}`)
    if (band.nodes[targetLeafId].children.length > 0) throw new Error(`Target ${targetLeafId} is not a leaf`)
  }
  const side = tree.learner
  return {
    trunk: bandLine(tree, band),
    side,
    band,
    fen: DEFAULT_POSITION,
    moves: [],
    nodeId: null,
    status: side === 'white' ? 'your-move' : 'opponent-to-move', // White moves first
    wrongAttempts: 0,
    lastResult: null,
    targetLeafId,
  }
}

/** The child of `parentId` on the path to `targetId`. */
function childToward(band: BandTree, parentId: string, targetId: string): string {
  for (let id: string | null = targetId; id !== null; id = band.nodes[id].parentId) {
    if (band.nodes[id].parentId === parentId) return id
  }
  throw new Error(`Target ${targetId} is not below ${parentId}`)
}

export function expectedMove(state: DrillState): string | null {
  if (state.status !== 'your-move') return null
  if (inTrunk(state)) return state.trunk[state.moves.length]
  if (state.nodeId === null) return null
  return state.band.nodes[state.nodeId]?.learnerMove?.uci ?? null
}

export function submitMove(state: DrillState, uci: string): DrillState {
  if (state.status !== 'your-move') return state

  let fen: string
  try {
    fen = fenAfter(state.fen, uci)
  } catch {
    return { ...state, lastResult: 'illegal' }
  }
  if (uci !== expectedMove(state)) {
    return { ...state, wrongAttempts: state.wrongAttempts + 1, lastResult: 'wrong' }
  }

  const moves = [...state.moves, uci]
  const next: DrillState = { ...state, fen, moves, wrongAttempts: 0, lastResult: 'correct' }
  if (inTrunk(state) || state.nodeId === null) return { ...next, ...afterBandLineMove(state, moves) }
  const node = state.band.nodes[state.nodeId]
  return { ...next, status: node.children.length ? 'opponent-to-move' : 'complete' }
}

export function playOpponentMove(state: DrillState, rng: Rng): DrillState {
  if (state.status !== 'opponent-to-move') return state

  if (inTrunk(state) || state.nodeId === null) {
    const uci = state.trunk[state.moves.length]
    const moves = [...state.moves, uci]
    return { ...state, fen: fenAfter(state.fen, uci), moves, ...afterBandLineMove(state, moves) }
  }

  if (state.targetLeafId !== undefined) {
    return playChild(state, state.band.nodes[childToward(state.band, state.nodeId, state.targetLeafId)])
  }

  const children = state.band.nodes[state.nodeId].children.map((id) => state.band.nodes[id])
  const total = children.reduce((sum, c) => sum + (c.opponentMove?.share ?? 0), 0)
  const r = rng() * total
  let cumulative = 0
  // Float rounding can leave no child with cumulative > r; fall back to the last child.
  let child = children[children.length - 1]
  for (const c of children) {
    cumulative += c.opponentMove?.share ?? 0
    if (cumulative > r) {
      child = c
      break
    }
  }

  return playChild(state, child)
}

/** The opponent plays `child`'s move. */
function playChild(state: DrillState, child: TreeNode): DrillState {
  if (!child.opponentMove) throw new Error(`Tree node ${child.id} has no opponentMove`)
  const uci = child.opponentMove.uci
  return {
    ...state,
    fen: fenAfter(state.fen, uci),
    moves: [...state.moves, uci],
    nodeId: child.id,
    wrongAttempts: 0,
    status: child.learnerMove ? 'your-move' : 'complete',
  }
}
