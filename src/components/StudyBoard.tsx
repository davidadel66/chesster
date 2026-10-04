import { Chessboard } from 'react-chessboard'
import type { ChessboardOptions } from 'react-chessboard'
import type { Evaluation } from '../tree/types'
import { EvalBar } from './EvalBar'
import { MaterialColumn } from './MaterialColumn'

interface StudyBoardProps {
  fen: string
  evaluation: Evaluation | undefined
  options: Omit<ChessboardOptions, 'position'>
  size?: 'study' | 'demo' // 'demo' sizes the board from --demo-board-size (landing page)
}

/** The eval bar plus the big board; the only place a `Chessboard` is rendered. */
export function StudyBoard({ fen, evaluation, options, size = 'study' }: StudyBoardProps) {
  return (
    <div className={size === 'demo' ? 'board-area board-area--demo' : 'board-area'}>
      <EvalBar evaluation={evaluation} />
      <div className="board-wrapper">
        <Chessboard options={{ ...options, position: fen }} />
      </div>
      <MaterialColumn fen={fen} />
    </div>
  )
}
