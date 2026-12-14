import { Chess } from 'chess.js'
import type { Move } from 'chess.js'
import type { BandTree, OpeningTree, TreeNode } from './types'

/** Plays a standard-UCI move on `chess`; chess.js throws if it's illegal. */
export function playUci(chess: Chess, uci: string) {
  return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
}

/** A chess.js move as standard UCI (castling is the king's two squares: `e1g1`). */
export function uciOf(move: Pick<Move, 'from' | 'to' | 'promotion'>): string {
  return move.from + move.to + (move.promotion ?? '')
}

/** Whether the standard-UCI move is legal on `fen`. */
export function isLegalUci(fen: string, uci: string): boolean {
  try {
    playUci(new Chess(fen), uci)
    return true
  } catch {
    return false
  }
}

/** FEN after playing a standard-UCI move on `fen`; chess.js throws if it's illegal. */
export function fenAfter(fen: string, uci: string): string {
  const chess = new Chess(fen)
  playUci(chess, uci)
  return chess.fen()
}

/** `plyBefore` = half-moves already played: even → `3.Bc4`, odd → `3…Nf6` (U+2026). */
export function moveLabel(plyBefore: number, san: string): string {
  return plyBefore % 2 === 0 ? `${plyBefore / 2 + 1}.${san}` : `${(plyBefore + 1) / 2}…${san}`
}

/** Numbers White moves, plus the first move if it's Black's. */
export function formatLine(sans: string[], startPly = 0): string {
  return sans
    .map((san, i) => {
      const ply = startPly + i
      return ply % 2 === 0 || i === 0 ? moveLabel(ply, san) : san
    })
    .join(' ')
}

export function formatPercent(share: number): string {
  const pct = Math.round(share * 100)
  return pct === 0 ? '<1%' : `${pct}%`
}

/** SAN of a UCI move on `fen`; throws on an illegal move. */
export function uciToSan(fen: string, uci: string): string {
  return playUci(new Chess(fen), uci).san
}

/** SANs of standard-UCI moves replayed from the initial position. */
export function sanLine(uciMoves: string[]): string[] {
  const chess = new Chess()
  return uciMoves.map((uci) => playUci(chess, uci).san)
}

/**
 * The band line: the moves before the branches. The trunk, plus the root's `learnerMove` (your first move)
 * when you're to move after the trunk (standard UCI). Node ids are paths after it.
 */
export function bandLine(tree: OpeningTree, band: BandTree): string[] {
  const first = band.nodes[band.rootId].learnerMove
  return first ? [...tree.trunk, first.uci] : [...tree.trunk]
}

/** `bandLine` in SAN. */
export function bandLineSan(tree: OpeningTree, band: BandTree): string[] {
  const first = band.nodes[band.rootId].learnerMove
  return first ? [...tree.trunkSan, first.san] : [...tree.trunkSan]
}

/** Full line from the initial position to `nodeId`: the band line, then each node's opponent (+ learner) move. */
export function lineMoves(
  tree: OpeningTree,
  band: BandTree,
  nodeId: string,
): { san: string; uci: string; fen: string }[] {
  if (!Object.hasOwn(band.nodes, nodeId)) throw new Error(`Unknown node id: ${nodeId}`)

  const path: TreeNode[] = []
  for (let n: TreeNode | undefined = band.nodes[nodeId]; n && n.parentId !== null; n = band.nodes[n.parentId]) {
    path.unshift(n)
  }
  const ucis = bandLine(tree, band)
  for (const n of path) {
    if (n.opponentMove) ucis.push(n.opponentMove.uci)
    if (n.learnerMove) ucis.push(n.learnerMove.uci)
  }

  return replayUcis(ucis)
}

/** `{ san, uci, fen }` after each standard-UCI move, replayed from the initial position; throws on an illegal move. */
export function replayUcis(uciMoves: string[]): { san: string; uci: string; fen: string }[] {
  const chess = new Chess()
  return uciMoves.map((uci) => ({ san: playUci(chess, uci).san, uci, fen: chess.fen() }))
}

/** Where a trunk ends, for an opening's mini board: the position after it and its last move's squares. */
export function trunkEnd(trunk: string[]): { fen: string; lastMove: [string, string] } {
  const line = replayUcis(trunk)
  const last = trunk[trunk.length - 1]
  return { fen: line[line.length - 1].fen, lastMove: [last.slice(0, 2), last.slice(2, 4)] }
}

/** The leaf reached from root by always taking the first child (the main line); 'root' if root has no children. */
export function mainLineLeaf(band: BandTree): string {
  let id = 'root'
  while (band.nodes[id].children.length > 0) id = band.nodes[id].children[0]
  return id
}
