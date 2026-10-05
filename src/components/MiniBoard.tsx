import { memo } from 'react'
import { defaultPieces } from 'react-chessboard'
import type { Side } from '../openings'
import { boardCells } from './boardCells'

/** The wood square colours: the `--square-light` / `--square-dark` tokens (also used by AnimatedBoard). */
export const LIGHT = 'var(--square-light)'
export const DARK = 'var(--square-dark)'

/** `--last-move` tinted over the square colour (App.css token). */
const LAST_MOVE_TINT = 'linear-gradient(var(--last-move), var(--last-move))'

interface MiniBoardProps {
  fen: string
  size: number
  lastMove?: readonly [from: string, to: string] // squares to tint, e.g. ['f8', 'c5']
  orientation?: Side // the side at the bottom; White by default
}

/** Static board from the FEN's board field only (no chess.js); `orientation` at the bottom. */
export const MiniBoard = memo(function MiniBoard({ fen, size, lastMove, orientation = 'white' }: MiniBoardProps) {
  const cell = size / 8
  return (
    <div
      className="mini-board"
      style={{ display: 'grid', gridTemplateColumns: `repeat(8, ${cell}px)`, width: size, height: size }}
    >
      {boardCells(fen, orientation).map(({ square, piece, light }) => {
        const tinted = lastMove !== undefined && (square === lastMove[0] || square === lastMove[1])
        return (
          <div
            key={square}
            data-last-move={tinted || undefined}
            style={{
              width: cell,
              height: cell,
              backgroundColor: light ? LIGHT : DARK,
              backgroundImage: tinted ? LAST_MOVE_TINT : undefined,
            }}
          >
            {piece && defaultPieces[(piece === piece.toUpperCase() ? 'w' : 'b') + piece.toUpperCase()]()}
          </div>
        )
      })}
    </div>
  )
})
