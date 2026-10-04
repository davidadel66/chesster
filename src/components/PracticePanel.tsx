import { useEffect, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import type { Square } from 'chess.js'
import type { Arrow, PieceDropHandlerArgs, SquareHandlerArgs } from 'react-chessboard'
import { useOpeningData } from '../data/registry'
import { expectedMove, playOpponentMove, startDrill, submitMove } from '../drill'
import type { DrillState, Rng } from '../drill'
import { moveKey, positionKey } from '../tree/annotations'
import { formatLine, moveLabel, replayUcis, uciToSan } from '../tree/format'
import { MaterialRow } from './MaterialRow'
import { MoveNote } from './MoveNote'
import { MoveRows } from './MoveRows'
import { StudyBoard } from './StudyBoard'

const SELECTED: CSSProperties = { background: 'rgba(20,85,30,0.5)' }
const HINT_COLOR = 'rgba(37,99,235,0.8)'

interface PracticePanelProps {
  drill: DrillState
  setDrill: (drill: DrillState) => void
  rng: Rng
}

/** The learner's last attempt was rejected ("Not the line" / "Illegal move"). */
const isWrong = (drill: DrillState) =>
  drill.status === 'your-move' && (drill.lastResult === 'wrong' || drill.lastResult === 'illegal')

function statusText(drill: DrillState): string {
  if (drill.status === 'complete') return 'Line complete!'
  if (drill.status === 'opponent-to-move') return 'Opponent is thinking…'
  if (drill.lastResult === 'wrong') return 'Not the line — try again'
  if (drill.lastResult === 'illegal') return 'Illegal move'
  return 'Your move'
}

export function PracticePanel({ drill, setDrill, rng }: PracticePanelProps) {
  const { tree, evals, notes } = useOpeningData()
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
    setDrill(startDrill(tree, drill.band))
    setSelected(null)
  }

  const expected = expectedMove(drill)
  const showHint = drill.wrongAttempts >= 2 && expected !== null
  const arrows: Arrow[] =
    showHint && expected
      ? [{ startSquare: expected.slice(0, 2), endSquare: expected.slice(2, 4), color: HINT_COLOR }]
      : []
  const squareStyles: Record<string, CSSProperties> = selected ? { [selected]: SELECTED } : {}

  // The note explains the last move played (either side's).
  const line = useMemo(() => replayUcis(drill.moves), [drill.moves])
  const sans = line.map((m) => m.san)
  const lastMove = line.at(-1)
  const fenBefore = line.at(-2)?.fen ?? DEFAULT_POSITION

  return (
    <>
      <StudyBoard
        fen={drill.fen}
        evaluation={evals.evals[positionKey(drill.fen)]}
        options={{ id: 'practice', allowDragging: true, onPieceDrop, onSquareClick, squareStyles, arrows }}
      />

      <aside className="moves-panel">
        <MaterialRow fen={drill.fen} side="black" />

        <div className="drill-header">
          <p
            data-testid="drill-status"
            className={`drill-status drill-status-${drill.status}${isWrong(drill) ? ' drill-status-wrong' : ''}`}
          >
            {statusText(drill)}
          </p>
          <button type="button" data-testid="drill-restart" className="btn-primary" onClick={restart}>
            ↺ Restart
          </button>
          <button type="button" data-testid="drill-next" disabled={drill.status !== 'complete'} onClick={restart}>
            Next line
          </button>
        </div>

        {showHint && expected && (
          <p data-testid="drill-hint" className="drill-hint">
            Hint: {uciToSan(drill.fen, expected)}
          </p>
        )}

        <ol data-testid="drill-line" className="move-rows" data-line={formatLine(sans)}>
          <MoveRows
            sans={sans}
            renderMove={(_, san) => <span className="move-cell" data-testid="drill-move">{san}</span>}
          />
        </ol>

        <MaterialRow fen={drill.fen} side="white" />
      </aside>

      <MoveNote
        className="note-below"
        label={lastMove ? moveLabel(line.length - 1, lastMove.san) : null}
        note={lastMove ? notes.notes[moveKey(fenBefore, lastMove.uci)] : undefined}
      />
    </>
  )
}
