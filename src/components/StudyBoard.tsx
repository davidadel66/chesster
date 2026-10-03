import { Chessboard } from 'react-chessboard'
import type { ChessboardOptions } from 'react-chessboard'
import type { Evaluation } from '../tree/types'
import { EvalBar } from './EvalBar'

interface StudyBoardProps {
  fen: string
  evaluation: Evaluation | undefined
  options: Omit<ChessboardOptions, 'position'>
}

/** The eval bar plus the big board; the only place a `Chessboard` is rendered. */
export function StudyBoard({ fen, evaluation, options }: StudyBoardProps) {
  return (
    <div className="board-area">
      <EvalBar evaluation={evaluation} />
      <div className="board-wrapper">
        <Chessboard options={{ ...options, position: fen }} />
      </div>
    </div>
  )
}
