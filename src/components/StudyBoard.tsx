import type { CSSProperties, ReactNode } from 'react'
import { Chessboard } from 'react-chessboard'
import type { ChessboardOptions } from 'react-chessboard'
import type { Side } from '../openings'
import type { Evaluation } from '../tree/types'
import { EvalBar } from './EvalBar'

type BoardOptions = Omit<ChessboardOptions, 'position'>

interface StudyBoardProps {
  fen: string
  evaluation: Evaluation | undefined
  orientation: Side // the side at the bottom of the board and the eval bar
  options: Omit<BoardOptions, 'boardOrientation'>
}

// Coordinates per design-v2 inventory §1.8: 600 11px, 3–4px insets (react-chessboard merges these over its defaults).
const ALPHA_NOTATION: CSSProperties = { fontSize: 11, fontWeight: 600, bottom: 3, right: 4, pointerEvents: 'none' }
const NUMERIC_NOTATION: CSSProperties = { fontSize: 11, fontWeight: 600, top: 3, left: 4, pointerEvents: 'none' }

/** The big board on its own (Practice has no eval bar); the only place a `Chessboard` is rendered. */
export function Board({ fen, options, children }: { fen: string; options: BoardOptions; children?: ReactNode }) {
  return (
    <div className="board-wrapper">
      <Chessboard
        options={{ alphaNotationStyle: ALPHA_NOTATION, numericNotationStyle: NUMERIC_NOTATION, ...options, position: fen }}
      />
      {children}
    </div>
  )
}

/** The eval bar plus the big board, both with `orientation` at the bottom (coordinates follow the board). */
export function StudyBoard({ fen, evaluation, orientation, options }: StudyBoardProps) {
  return (
    <div className="board-area">
      <EvalBar evaluation={evaluation} orientation={orientation} />
      <Board fen={fen} options={{ ...options, boardOrientation: orientation }} />
    </div>
  )
}
