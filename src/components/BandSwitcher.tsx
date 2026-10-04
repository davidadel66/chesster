import type { BandId } from '../openings'

interface BandSwitcherProps {
  bands: { bandId: BandId; label: string }[] // the study app passes its BandTrees, the gallery BANDS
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
