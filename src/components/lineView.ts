import type { CSSProperties } from 'react'
import { DEFAULT_POSITION } from 'chess.js'
import { moveKey, positionKey } from '../tree/annotations'
import { moveLabel } from '../tree/format'
import type { BandTree, EvalTable, Evaluation, NoteTable, OpeningTree, TreeNode } from '../tree/types'

/** The last move's from/to squares (`--last-move` in App.css). */
const HIGHLIGHT: CSSProperties = { background: 'var(--last-move)' }

export interface LineView {
  fen: string
  evaluation: Evaluation | undefined
  squareStyles: Record<string, CSSProperties>
  label: string | null // MoveNote label; null at the initial position
  note: string | undefined
}

/** What the board, eval bar and why-note show for a line at `cursor` (−1 = the initial position). */
export function lineView(
  moves: { san: string; uci: string; fen: string }[],
  cursor: number,
  evals: EvalTable,
  notes: NoteTable,
): LineView {
  const current = cursor === -1 ? null : moves[cursor]
  const fen = current ? current.fen : DEFAULT_POSITION
  const fenBefore = cursor > 0 ? moves[cursor - 1].fen : DEFAULT_POSITION
  return {
    fen,
    evaluation: evals.evals[positionKey(fen)],
    squareStyles: current ? { [current.uci.slice(0, 2)]: HIGHLIGHT, [current.uci.slice(2, 4)]: HIGHLIGHT } : {},
    label: current ? moveLabel(cursor, current.san) : null,
    note: current ? notes.notes[moveKey(fenBefore, current.uci)] : undefined,
  }
}

/**
 * The tree node reached at line index `i` of `nodeId`'s line (as `lineMoves` lists it): root for trunk
 * plies, else the path node whose opponent or learner move is move `i`. Null at the initial position.
 */
export function nodeAtPly(tree: OpeningTree, band: BandTree, nodeId: string, i: number): TreeNode | null {
  if (i < 0) return null
  const path: TreeNode[] = []
  for (let n = band.nodes[nodeId]; n.parentId !== null; n = band.nodes[n.parentId]) path.unshift(n)
  let ply = tree.trunk.length
  if (i < ply) return band.nodes[band.rootId]
  for (const n of path) {
    ply += (n.opponentMove ? 1 : 0) + (n.learnerMove ? 1 : 0)
    if (i < ply) return n
  }
  return band.nodes[nodeId]
}

/** The most specific opening name at `node`: its own, else its nearest named ancestor's, else `fallback`. */
export function openingNameAt(band: BandTree, node: TreeNode, fallback: string): string {
  for (let n: TreeNode | undefined = node; n; n = n.parentId === null ? undefined : band.nodes[n.parentId]) {
    if (n.opening) return n.opening.name
  }
  return fallback
}

/** Whether `node` is its parent's first (most-played) child: the main line at that step. Root never is. */
export function isMainLine(band: BandTree, node: TreeNode): boolean {
  return node.parentId !== null && band.nodes[node.parentId].children[0] === node.id
}
