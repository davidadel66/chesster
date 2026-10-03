import { Chess } from 'chess.js'
import type { BandTree, OpeningTree } from './tree/types'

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
  trunk: string[]
  band: BandTree
  fen: string
  moves: string[] // standard UCI moves played so far from the initial position
  nodeId: string | null // null while inside the trunk; 'root' once the trunk is complete; then the current node
  status: DrillStatus
  wrongAttempts: number // wrong legal attempts at the current expected move
  lastResult: 'correct' | 'wrong' | 'illegal' | null
}

/** FEN after playing a standard-UCI move on `fen`; chess.js throws if it's illegal. */
function fenAfter(fen: string, uci: string): string {
  const chess = new Chess(fen)
  chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  return chess.fen()
}

const inTrunk = (state: DrillState) => state.moves.length < state.trunk.length

export function startDrill(tree: OpeningTree, band: BandTree): DrillState {
  return {
    trunk: tree.trunk,
    band,
    fen: new Chess().fen(),
    moves: [],
    nodeId: null,
    status: 'your-move',
    wrongAttempts: 0,
    lastResult: null,
  }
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
  if (moves.length === state.trunk.length) {
    return { ...next, nodeId: 'root', status: state.band.nodes.root.children.length ? 'opponent-to-move' : 'complete' }
  }
  if (moves.length < state.trunk.length || state.nodeId === null) {
    return { ...next, status: 'opponent-to-move' }
  }
  const node = state.band.nodes[state.nodeId]
  return { ...next, status: node.children.length ? 'opponent-to-move' : 'complete' }
}

export function playOpponentMove(state: DrillState, rng: Rng): DrillState {
  if (state.status !== 'opponent-to-move') return state

  if (inTrunk(state) || state.nodeId === null) {
    const uci = state.trunk[state.moves.length]
    return { ...state, fen: fenAfter(state.fen, uci), moves: [...state.moves, uci], status: 'your-move' }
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
