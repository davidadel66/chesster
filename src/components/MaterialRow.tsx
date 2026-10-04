import { memo } from 'react'
import { defaultPieces } from 'react-chessboard'
import { materialDiff } from '../tree/material'

/** Keeps dark pieces visible on the dark surface. */
const ICON_STYLE = { filter: 'drop-shadow(0 0 1px var(--muted))' }

/**
 * One side's captures and lead in a single row: `side="black"` shows the White pieces Black has captured
 * (and Black's `+N`), `side="white"` the Black pieces White has captured. Rendered even when level.
 */
export const MaterialRow = memo(function MaterialRow({ fen, side }: { fen: string; side: 'white' | 'black' }) {
  const { white, black, score } = materialDiff(fen)
  const captures = side === 'white' ? white : black
  const color = side === 'white' ? 'b' : 'w' // the captured pieces' colour
  const lead = side === 'white' ? score : -score
  return (
    <div className="material-row" data-testid={`material-${side}`} data-score={Math.max(lead, 0)}>
      {captures.flatMap(({ type, count }) =>
        Array.from({ length: count }, (_, i) => (
          <span key={`${type}${i}`} className="material-icon" data-testid="material-icon">
            {defaultPieces[color + type.toUpperCase()]({ svgStyle: ICON_STYLE })}
          </span>
        )),
      )}
      {lead > 0 && <span className="material-score">+{lead}</span>}
    </div>
  )
})
