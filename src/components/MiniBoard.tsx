import { memo } from 'react'
import type { Side } from '../openings'
import { usePieces } from '../pieces/pieceSets'
import { boardCells } from './boardCells'

/** The square colours: the `--square-light` / `--square-dark` tokens, a board preset's or wood (also used by AnimatedBoard). */
export const LIGHT = 'var(--square-light)'
export const DARK = 'var(--square-dark)'

/** `--last-move` tinted over the square colour (App.css token). */
const LAST_MOVE_TINT = 'linear-gradient(var(--last-move), var(--last-move))'

interface MiniBoardProps {
  fen: string
  size?: number // in px; without one the board fills its container's width
  lastMove?: readonly [from: string, to: string] // squares to tint, e.g. ['f8', 'c5']
  orientation?: Side // the side at the bottom; White by default
}

/** Static board from the FEN's board field only (no chess.js); `orientation` at the bottom. Without a `size` it fills its container's width. */
export const MiniBoard = memo(function MiniBoard({ fen, size, lastMove, orientation = 'white' }: MiniBoardProps) {
  const pieces = usePieces() // the chosen set (ui-ux 26)
  const cell = size === undefined ? undefined : size / 8
  // Fluid: eight equal columns of square cells, as wide as the container.
  const fluid = cell === undefined ? ({ aspectRatio: '1' } as const) : undefined
  return (
    <div
      className="mini-board"
      style={{ display: 'grid', gridTemplateColumns: `repeat(8, ${cell === undefined ? 'minmax(0, 1fr)' : `${cell}px`})`, width: size ?? '100%', height: size }}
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
              ...fluid,
              backgroundColor: light ? LIGHT : DARK,
              backgroundImage: tinted ? LAST_MOVE_TINT : undefined,
            }}
          >
            {piece && pieces[(piece === piece.toUpperCase() ? 'w' : 'b') + piece.toUpperCase()]()}
          </div>
        )
      })}
    </div>
  )
})
