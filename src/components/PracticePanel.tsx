import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { Chess } from 'chess.js'
import type { Square } from 'chess.js'
import { Chessboard } from 'react-chessboard'
import type { Arrow, PieceDropHandlerArgs, SquareHandlerArgs } from 'react-chessboard'
import { TREE } from '../data/tree'
import { expectedMove, playOpponentMove, startDrill, submitMove } from '../drill'
import type { DrillState, Rng } from '../drill'
import { formatLine, sanLine, uciToSan } from '../tree/format'

const SELECTED: CSSProperties = { background: 'rgba(20,85,30,0.5)' }
const HINT_COLOR = 'rgba(37,99,235,0.8)'

interface PracticePanelProps {
  drill: DrillState
  setDrill: (drill: DrillState) => void
  rng: Rng
}

function statusText(drill: DrillState): string {
  if (drill.status === 'complete') return 'Line complete!'
  if (drill.status === 'opponent-to-move') return 'Opponent is thinking…'
  if (drill.lastResult === 'wrong') return 'Not the line — try again'
  if (drill.lastResult === 'illegal') return 'Illegal move'
  return 'Your move'
}

export function PracticePanel({ drill, setDrill, rng }: PracticePanelProps) {
  const [selected, setSelected] = useState<string | null>(null)

  // The opponent replies 400ms after the learner's move; a newer drill state cancels the pending reply.
  useEffect(() => {
    if (drill.status !== 'opponent-to-move') return
    const timer = setTimeout(() => setDrill(playOpponentMove(drill, rng)), 400)
    return () => clearTimeout(timer)
  }, [drill, setDrill, rng])

  const pieceAt = (square: string) => new Chess(drill.fen).get(square as Square)

  /** Submits from→to (auto-queening pawns that reach the last rank) and returns the UCI sent. */
  const submit = (from: string, to: string): string => {
    const promotes = pieceAt(from)?.type === 'p' && (to[1] === '8' || to[1] === '1')
    const uci = from + to + (promotes ? 'q' : '')
    setDrill(submitMove(drill, uci))
    setSelected(null)
    return uci
  }

  const onPieceDrop = ({ sourceSquare, targetSquare }: PieceDropHandlerArgs): boolean => {
    // A drop back on the source square (jittery click / drag-back) is not a move.
    if (!targetSquare || targetSquare === sourceSquare || drill.status !== 'your-move') return false
    return submit(sourceSquare, targetSquare) === expectedMove(drill)
  }

  // Click-to-move. Wired to onSquareClick only: a click on a piece bubbles to its square, so also
  // wiring onPieceClick would run this twice per click (see decisions).
  const onSquareClick = ({ square }: SquareHandlerArgs) => {
    if (drill.status !== 'your-move') return
    const isWhitePiece = pieceAt(square)?.color === 'w'
    if (selected === null) {
      if (isWhitePiece) setSelected(square)
    } else if (square === selected) {
      setSelected(null)
    } else if (isWhitePiece) {
      setSelected(square)
    } else {
      submit(selected, square)
    }
  }

  const restart = () => {
    setDrill(startDrill(TREE, drill.band))
    setSelected(null)
  }

  const expected = expectedMove(drill)
  const showHint = drill.wrongAttempts >= 2 && expected !== null
  const arrows: Arrow[] =
    showHint && expected
      ? [{ startSquare: expected.slice(0, 2), endSquare: expected.slice(2, 4), color: HINT_COLOR }]
      : []
  const squareStyles: Record<string, CSSProperties> = selected ? { [selected]: SELECTED } : {}

  return (
    <div className="practice-panel">
      <p data-testid="drill-status" className={`drill-status drill-status-${drill.status}`}>
        {statusText(drill)}
      </p>

      <div className="board-wrapper">
        <Chessboard
          options={{
            id: 'practice',
            position: drill.fen,
            allowDragging: true,
            onPieceDrop,
            onSquareClick,
            squareStyles,
            arrows,
          }}
        />
      </div>

      {showHint && expected && (
        <p data-testid="drill-hint" className="drill-hint">
          Hint: {uciToSan(drill.fen, expected)}
        </p>
      )}

      <div className="drill-buttons">
        <button type="button" data-testid="drill-next" disabled={drill.status !== 'complete'} onClick={restart}>
          Next line
        </button>
        <button type="button" data-testid="drill-restart" onClick={restart}>
          Restart
        </button>
      </div>

      <p data-testid="drill-line" className="drill-line">
        {formatLine(sanLine(drill.moves))}
      </p>
    </div>
  )
}
