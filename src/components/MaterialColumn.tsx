import { memo } from 'react'
import { defaultPieces } from 'react-chessboard'
import { materialDiff } from '../tree/material'
import type { MaterialDiff } from '../tree/material'

/** Keeps dark pieces visible on the dark surface. */
const ICON_STYLE = { filter: 'drop-shadow(0 0 1px var(--muted))' }

/** One icon per captured piece of `color`, then the side's `+N` lead when it has one. */
function Captured({ captures, color, lead }: { captures: MaterialDiff['white']; color: 'w' | 'b'; lead: number }) {
  return (
    <>
      <div className="material-icons">
        {captures.flatMap(({ type, count }) =>
          Array.from({ length: count }, (_, i) => (
            <span key={`${type}${i}`} className="material-icon" data-testid="material-icon">
              {defaultPieces[color + type.toUpperCase()]({ svgStyle: ICON_STYLE })}
            </span>
          )),
        )}
      </div>
      {lead > 0 && <span className="material-score">+{lead}</span>}
    </>
  )
}

/** Beside the board: Black's captures and lead at the top (Black's side), White's at the bottom. */
export const MaterialColumn = memo(function MaterialColumn({ fen }: { fen: string }) {
  const { white, black, score } = materialDiff(fen)
  return (
    <div className="material-column" data-testid="material">
      <div className="material-group" data-testid="material-black" data-score={score < 0 ? -score : 0}>
        <Captured captures={black} color="w" lead={-score} />
      </div>
      <div className="material-group" data-testid="material-white" data-score={score > 0 ? score : 0}>
        <Captured captures={white} color="b" lead={score} />
      </div>
    </div>
  )
})
