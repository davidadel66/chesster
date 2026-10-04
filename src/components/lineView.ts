import type { CSSProperties } from 'react'
import { DEFAULT_POSITION } from 'chess.js'
import { moveKey, positionKey } from '../tree/annotations'
import { moveLabel } from '../tree/format'
import type { EvalTable, Evaluation, NoteTable } from '../tree/types'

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
