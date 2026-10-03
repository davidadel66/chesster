import type { BandId } from '../openings'
import type { BandTree } from '../tree/types'

interface BandSwitcherProps {
  bands: BandTree[]
  active: BandId
  onChange: (bandId: BandId) => void
}

export function BandSwitcher({ bands, active, onChange }: BandSwitcherProps) {
  return (
    <div className="button-group" role="group" aria-label="Rating band">
      {bands.map((b) => (
        <button
          key={b.bandId}
          type="button"
          data-testid={`band-${b.bandId}`}
          aria-pressed={b.bandId === active}
          onClick={() => onChange(b.bandId)}
        >
          {b.label}
        </button>
      ))}
    </div>
  )
}
