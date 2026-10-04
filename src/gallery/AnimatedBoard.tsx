import { useEffect, useMemo, useState } from 'react'
import { defaultPieces } from 'react-chessboard'
import { DARK, LIGHT } from '../components/MiniBoard'
import type { PlacedPiece } from './pieceTracking'
import { trackPieces } from './pieceTracking'
import { MOVE_MS } from './timeline'

const SQUARES = Array.from({ length: 64 }, (_, i) => ({ row: Math.floor(i / 8), col: i % 8 }))

/**
 * Board whose pieces glide between frames: each piece keeps its React key (its stable id) and moves by transform.
 * A piece captured by the latest move stays on its square for MOVE_MS (fading once the capturer lands), then drops.
 */
export function AnimatedBoard({ moves, played, size }: { moves: string[]; played: number; size: number }) {
  const frames = useMemo(() => trackPieces(moves), [moves])
  // The `played` whose captured pieces have been dropped; it starts at the mount value, so a board mounted
  // mid-game (reduced motion) never shows a capture.
  const [settled, setSettled] = useState(played)
  useEffect(() => {
    if (settled === played) return
    const id = window.setTimeout(() => setSettled(played), MOVE_MS)
    return () => window.clearTimeout(id)
  }, [played, settled])

  // While a capture is fading, render the previous frame's pieces (initial order, so no DOM node moves).
  const current = frames[played]
  let pieces: (PlacedPiece & { captured: boolean })[] = current.map((p) => ({ ...p, captured: false }))
  if (settled !== played && played > 0) {
    const now = new Map(current.map((p) => [p.id, p]))
    pieces = frames[played - 1].map((p) => {
      const next = now.get(p.id)
      return next ? { ...next, captured: false } : { ...p, captured: true }
    })
  }

  const s = size / 8
  return (
    <div className="animated-board" data-testid="animated-board" data-played={played} style={{ width: size, height: size }}>
      <div className="ab-squares" style={{ gridTemplateColumns: `repeat(8, ${s}px)` }}>
        {SQUARES.map(({ row, col }) => (
          <div key={`${row}-${col}`} style={{ width: s, height: s, background: (row + col) % 2 === 0 ? LIGHT : DARK }} />
        ))}
      </div>
      {pieces.map((p) => {
        const col = p.square.charCodeAt(0) - 97 // 'a'
        const row = 8 - Number(p.square[1])
        return (
          <div
            key={p.id}
            className={p.captured ? 'ab-piece ab-piece--captured' : 'ab-piece'}
            data-piece-id={p.id}
            style={{
              width: s,
              height: s,
              transform: `translate(${col * s}px, ${row * s}px)`,
              transition: `transform ${MOVE_MS}ms cubic-bezier(.2,.8,.2,1)`,
              animationDuration: p.captured ? `${MOVE_MS}ms` : undefined,
            }}
          >
            {defaultPieces[p.piece]()}
          </div>
        )
      })}
    </div>
  )
}
