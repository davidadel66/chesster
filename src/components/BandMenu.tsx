import { useEffect, useRef, useState } from 'react'
import type { BandId } from '../openings'

interface BandMenuProps {
  bands: { bandId: BandId; label: string }[]
  active: BandId
  onChange: (bandId: BandId) => void
}

/**
 * The study header's band chip ("1400–1800 ▾") and its menu. Items exist only while it's open; picking
 * one, Escape or a click outside closes it. No arrow-key navigation (design-v2 §8.14): items are buttons,
 * so Tab reaches them.
 */
export function BandMenu({ bands, active, onChange }: BandMenuProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const chipRef = useRef<HTMLButtonElement>(null)
  const current = bands.find((b) => b.bandId === active)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      chipRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div className="band-menu" ref={rootRef}>
      <button
        ref={chipRef}
        type="button"
        className="band-chip"
        data-testid="band-menu"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Rating band: ${current?.label ?? active}`}
        onClick={() => setOpen((o) => !o)}
      >
        {current?.label ?? active} <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="band-menu-list" role="menu" aria-label="Rating band">
          {bands.map((b) => (
            <button
              key={b.bandId}
              type="button"
              role="menuitemradio"
              aria-checked={b.bandId === active}
              data-testid={`band-${b.bandId}`}
              onClick={() => {
                setOpen(false)
                onChange(b.bandId)
              }}
            >
              {b.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
