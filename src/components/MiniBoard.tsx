import { memo } from 'react'
import { defaultPieces } from 'react-chessboard'

/** The app's wood square colours (also the gallery's AnimatedBoard). */
export const LIGHT = '#f0d9b5'
export const DARK = '#b58863'

/** Static board from the FEN's board field only (no chess.js); White at the bottom. */
export const MiniBoard = memo(function MiniBoard({ fen, size }: { fen: string; size: number }) {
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
      {squares.map(({ piece, row, col }) => (
        <div
          key={`${row}-${col}`}
          style={{ width: cell, height: cell, background: (row + col) % 2 === 0 ? LIGHT : DARK }}
        >
          {piece && defaultPieces[(piece === piece.toUpperCase() ? 'w' : 'b') + piece.toUpperCase()]()}
        </div>
      ))}
    </div>
  )
})
