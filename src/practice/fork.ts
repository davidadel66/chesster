import { DEFAULT_POSITION } from 'chess.js'
import type { Side } from '../openings'
import { lineMoves, moveLabel, uciToSan } from '../tree/format'
import { oneTree } from '../tree/types'
import type { OpeningTree } from '../tree/types'

/**
 * The fork (CONTEXT.md; practice-fork spec "3. The fork"): where a line leaves the most similar line already
 * completed this session. Every function is pure.
 */
export interface Fork {
  of: number // index, in `completed`, of the line compared with
  ply: number // the plies the two lines share: the fork reply is the move at this ply
  reply: string // this line's move there (standard UCI)
  earlier: string // the other line's
}

/**
 * `completed`: the move lists (standard UCI from the start position) of the lines completed this session,
 * oldest first; skipped lines are not among them. The longest common prefix by moves wins, the most recently
 * completed on a tie. Null with nothing completed, and when the most similar line is this same line.
 */
export function forkOf(completed: string[][], next: string[]): Fork | null {
  let of = -1
  let ply = -1
  completed.forEach((line, i) => {
    let shared = 0
    while (shared < line.length && shared < next.length && line[shared] === next[shared]) shared++
    if (shared >= ply) [of, ply] = [i, shared]
  })
  if (of === -1 || ply >= next.length || ply >= completed[of].length) return null
  return { of, ply, reply: next[ply], earlier: completed[of][ply] }
}

/** One reply of a fork as drawn: its move and its label ("4…d5"). */
export interface ForkMove {
  uci: string
  label: string
}

/** A line's fork, ready for the board. */
export interface LineFork {
  ply: number
  now: ForkMove
  earlier: ForkMove
}

/** The fork of the line to `leafId` against the lines to `played` (leaf ids completed this session, oldest first). */
export function lineFork(tree: OpeningTree, played: string[], leafId: string): LineFork | null {
  const band = oneTree(tree)
  if (!Object.hasOwn(band.nodes, leafId)) return null
  const ucis = (id: string) => lineMoves(tree, band, id).map((m) => m.uci)
  const next = lineMoves(tree, band, leafId)
  const fork = forkOf(
    played.filter((id) => Object.hasOwn(band.nodes, id)).map(ucis),
    next.map((m) => m.uci),
  )
  if (fork === null) return null
  const fen = fork.ply === 0 ? DEFAULT_POSITION : next[fork.ply - 1].fen
  const move = (uci: string): ForkMove => ({ uci, label: moveLabel(fork.ply, uciToSan(fen, uci)) })
  return { ply: fork.ply, now: move(fork.reply), earlier: move(fork.earlier) }
}

/** A square's column and row on the board as seen from `orientation` (0, 0 is the top left). */
export function cellOf(square: string, orientation: Side): { col: number; row: number } {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1])
  return orientation === 'white' ? { col: file, row: 8 - rank } : { col: 7 - file, row: rank - 1 }
}

/** The square the earlier reply's label sits on: its destination, or its origin when the new reply ends there too. */
export function earlierLabelSquare(earlier: string, reply: string): string {
  return earlier.slice(2, 4) === reply.slice(2, 4) ? earlier.slice(0, 2) : earlier.slice(2, 4)
}
