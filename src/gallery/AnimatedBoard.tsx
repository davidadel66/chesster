import { useMemo } from 'react'
import { defaultPieces } from 'react-chessboard'
import { DARK, LIGHT } from '../components/MiniBoard'
import { trackPieces } from './pieceTracking'
import { MOVE_MS } from './timeline'

const SQUARES = Array.from({ length: 64 }, (_, i) => ({ row: Math.floor(i / 8), col: i % 8 }))

/** Board whose pieces glide between frames: each piece keeps its React key (its stable id) and moves by transform. */
export function AnimatedBoard({ moves, played, size }: { moves: string[]; played: number; size: number }) {
  const frames = useMemo(() => trackPieces(moves), [moves])
  const s = size / 8
  return (
    <div className="animated-board" data-testid="animated-board" data-played={played} style={{ width: size, height: size }}>
      <div className="ab-squares" style={{ gridTemplateColumns: `repeat(8, ${s}px)` }}>
        {SQUARES.map(({ row, col }) => (
          <div key={`${row}-${col}`} style={{ width: s, height: s, background: (row + col) % 2 === 0 ? LIGHT : DARK }} />
        ))}
      </div>
      {frames[played].map((p) => {
        const col = p.square.charCodeAt(0) - 97 // 'a'
        const row = 8 - Number(p.square[1])
        return (
          <div
            key={p.id}
            className="ab-piece"
            data-piece-id={p.id}
            style={{
              width: s,
              height: s,
              transform: `translate(${col * s}px, ${row * s}px)`,
              transition: `transform ${MOVE_MS}ms cubic-bezier(.2,.8,.2,1)`,
            }}
          >
            {defaultPieces[p.piece]()}
          </div>
        )
      })}
    </div>
  )
}
