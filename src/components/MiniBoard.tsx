import { memo } from 'react'
import { defaultPieces } from 'react-chessboard'

/** The wood square colours: the `--square-light` / `--square-dark` tokens (also used by AnimatedBoard). */
export const LIGHT = 'var(--square-light)'
export const DARK = 'var(--square-dark)'

const FILES = 'abcdefgh'

/** `--last-move` tinted over the square colour (App.css token). */
const LAST_MOVE_TINT = 'linear-gradient(var(--last-move), var(--last-move))'

interface MiniBoardProps {
  fen: string
  size: number
  lastMove?: readonly [from: string, to: string] // squares to tint, e.g. ['f8', 'c5']
}

/** Static board from the FEN's board field only (no chess.js); White at the bottom. */
export const MiniBoard = memo(function MiniBoard({ fen, size, lastMove }: MiniBoardProps) {
  const cell = size / 8
  const ranks = fen.split(' ')[0].split('/')
  const squares = ranks.flatMap((rank, row) => {
    const cells: (string | null)[] = []
    for (const ch of rank) {
      if (/\d/.test(ch)) cells.push(...Array<null>(Number(ch)).fill(null))
      else cells.push(ch)
    }
    return cells.map((piece, col) => ({ piece, row, col }))
  })

  return (
    <div
      className="mini-board"
      style={{ display: 'grid', gridTemplateColumns: `repeat(8, ${cell}px)`, width: size, height: size }}
    >
      {squares.map(({ piece, row, col }) => {
        const square = `${FILES[col]}${8 - row}`
        const tinted = lastMove !== undefined && (square === lastMove[0] || square === lastMove[1])
        return (
          <div
            key={square}
            data-last-move={tinted || undefined}
            style={{
              width: cell,
              height: cell,
              backgroundColor: (row + col) % 2 === 0 ? LIGHT : DARK,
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
