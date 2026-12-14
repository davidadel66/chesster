import type { CSSProperties } from 'react'
import { DEFAULT_POSITION } from 'chess.js'
import { moveKey, positionKey } from '../tree/annotations'
import { bandLine, formatPercent, moveLabel } from '../tree/format'
import type { BandTree, EvalTable, Evaluation, NoteTable, OpeningTree, TreeNode } from '../tree/types'
import { LAST_MOVE, checkLayers, paintSquares } from './boardMarks'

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
  return {
    fen,
    evaluation: evals.evals[positionKey(fen)],
    // The last move's two squares, and the glow under a king it put in check.
    squareStyles: current ? paintSquares([[current.uci.slice(0, 2), LAST_MOVE], [current.uci.slice(2, 4), LAST_MOVE], ...checkLayers(fen)]) : {},
    label: current ? moveLabel(cursor, current.san) : null,
    note: noteFor(notes, moves, cursor),
  }
}

/**
 * The why-note of move `i` of a line (each move's UCI and the position after it, as `replayUcis` lists them),
 * read from the position it is played in: Explore's note card and Practice's Why. Undefined when the opening's
 * notes have none, or the line has no move `i`.
 */
export function noteFor(notes: NoteTable, line: readonly { uci: string; fen: string }[], i: number): string | undefined {
  if (i < 0 || i >= line.length) return undefined
  const key = moveKey(i === 0 ? DEFAULT_POSITION : line[i - 1].fen, line[i].uci)
  return Object.hasOwn(notes.notes, key) ? notes.notes[key] : undefined
}

/**
 * The tree node reached at line index `i` of `nodeId`'s line (as `lineMoves` lists it): root for band-line
 * plies (the trunk and any first move of yours), else the path node whose opponent or learner move is move `i`.
 * Null at the initial position.
 */
export function nodeAtPly(tree: OpeningTree, band: BandTree, nodeId: string, i: number): TreeNode | null {
  if (i < 0) return null
  const path: TreeNode[] = []
  for (let n = band.nodes[nodeId]; n.parentId !== null; n = band.nodes[n.parentId]) path.unshift(n)
  let ply = bandLine(tree, band).length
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

export interface NodeCard {
  move: string // `3.Bc4`, `3…Nf6`
  aside: string // the opponent move's share, or 'Start' on the root
  reply: string // `→ {your move}`, or '' when the node has none
  lastUci: string // the highlighted last move: the end of the card's line
}

/**
 * A study-tree card's text. The root shows the trunk's last move as `Start`; any other node its opponent move
 * and share. Your move at the node (on the root, your first move after the trunk) is the reply and the last move.
 */
export function nodeCard(tree: OpeningTree, n: TreeNode): NodeCard {
  const { opponentMove, learnerMove } = n
  const reply = learnerMove ? `→ ${moveLabel(n.ply - 1, learnerMove.san)}` : ''
  if (!opponentMove) {
    const last = tree.trunk.length - 1
    const move = moveLabel(last, tree.trunkSan[last])
    return { move, aside: 'Start', reply, lastUci: learnerMove?.uci ?? tree.trunk[last] }
  }
  // Half-moves played before the opponent's move (see decisions: §4.9's formula is off by one).
  const plyBefore = n.ply - (learnerMove ? 2 : 1)
  return {
    move: moveLabel(plyBefore, opponentMove.san),
    aside: formatPercent(opponentMove.share),
    reply,
    lastUci: (learnerMove ?? opponentMove).uci,
  }
}
