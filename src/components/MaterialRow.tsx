import { memo } from 'react'
import { usePieces } from '../pieces/pieceSets'
import { materialDiff } from '../tree/material'

/**
 * One side's material, lichess-style ("+2 ♞"): its `+N` lead, then the pieces it has captured (net of trades);
 * empty when level. `side="black"` shows the White pieces Black has captured (and Black's `+N`), `side="white"`
 * the Black pieces White has captured. Always rendered, so the row keeps its place; the board's orientation
 * says whose row is whose (the opponent's on top).
 */
export const MaterialRow = memo(function MaterialRow({ fen, side }: { fen: string; side: 'white' | 'black' }) {
  const pieces = usePieces() // the chosen set (ui-ux 26)
  const { white, black, score } = materialDiff(fen)
  const captures = side === 'white' ? white : black
  const color = side === 'white' ? 'b' : 'w' // the captured pieces' colour
  const lead = side === 'white' ? score : -score
  const icons = captures.flatMap(({ type, count }) =>
    Array.from({ length: count }, (_, i) => (
      <span key={`${type}${i}`} className="material-icon" data-side={color === 'w' ? 'white' : 'black'} data-testid="material-icon">
        {pieces[color + type.toUpperCase()]()}
      </span>
    )),
  )
  return (
    <div className="material-row" data-testid={`material-${side}`} data-score={Math.max(lead, 0)}>
      {lead > 0 && <span className="material-score">+{lead}</span>}
      {icons}
    </div>
  )
})
