import type { CSSProperties } from 'react'
import { Chessboard } from 'react-chessboard'
import type { ChessboardOptions } from 'react-chessboard'
import type { Evaluation } from '../tree/types'
import { EvalBar } from './EvalBar'

interface StudyBoardProps {
  fen: string
  evaluation: Evaluation | undefined
  options: Omit<ChessboardOptions, 'position'>
  size?: 'study' | 'demo' // 'demo' sizes the board from --demo-board-size (landing page)
}

// Coordinates per design-v2 inventory §1.8: 600 11px, 3–4px insets (react-chessboard merges these over its defaults).
const ALPHA_NOTATION: CSSProperties = { fontSize: 11, fontWeight: 600, bottom: 3, right: 4, pointerEvents: 'none' }
const NUMERIC_NOTATION: CSSProperties = { fontSize: 11, fontWeight: 600, top: 3, left: 4, pointerEvents: 'none' }

/** The eval bar plus the big board; the only place a `Chessboard` is rendered. */
export function StudyBoard({ fen, evaluation, options, size = 'study' }: StudyBoardProps) {
  return (
    <div className={size === 'demo' ? 'board-area board-area--demo' : 'board-area'}>
      <EvalBar evaluation={evaluation} />
      <div className="board-wrapper">
        <Chessboard
          options={{ alphaNotationStyle: ALPHA_NOTATION, numericNotationStyle: NUMERIC_NOTATION, ...options, position: fen }}
        />
      </div>
    </div>
  )
}
