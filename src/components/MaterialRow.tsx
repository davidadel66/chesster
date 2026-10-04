import { memo } from 'react'
import { defaultPieces } from 'react-chessboard'
import { materialDiff } from '../tree/material'

/**
 * One side's row: its swatch and name on the left; on the right the pieces it has captured and its `+N`
 * lead, or "—" when it has neither. `side="black"` shows the White pieces Black has captured (and Black's
 * `+N`), `side="white"` the Black pieces White has captured. Rendered even when level.
 */
export const MaterialRow = memo(function MaterialRow({ fen, side }: { fen: string; side: 'white' | 'black' }) {
  const { white, black, score } = materialDiff(fen)
  const captures = side === 'white' ? white : black
  const color = side === 'white' ? 'b' : 'w' // the captured pieces' colour
  const lead = side === 'white' ? score : -score
  const icons = captures.flatMap(({ type, count }) =>
    Array.from({ length: count }, (_, i) => (
      <span key={`${type}${i}`} className="material-icon" data-testid="material-icon">
        {defaultPieces[color + type.toUpperCase()]()}
      </span>
    )),
  )
  return (
    <div className="material-row" data-testid={`material-${side}`} data-score={Math.max(lead, 0)}>
      <span className="material-side">
        <span className="side-swatch" data-side={side} aria-hidden="true" />
        {side === 'white' ? 'White' : 'Black'}
      </span>
      <span className="material-gain">
        {icons}
        {lead > 0 && <span className="material-score">+{lead}</span>}
        {icons.length === 0 && lead <= 0 && <span className="material-level">—</span>}
      </span>
    </div>
  )
})
