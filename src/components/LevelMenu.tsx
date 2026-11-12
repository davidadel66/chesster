import { useEffect, useRef, useState } from 'react'
import { BANDS, bandConfig } from '../openings'
import type { BandId } from '../openings'
import type { PlayerLevel } from '../level/level'

interface LevelMenuProps {
  /** The level on screen when it isn't yours (the study app, at a link's level); else your level. */
  shown?: BandId
  /** Your level: the menu's checked item and its Auto pick. */
  level: PlayerLevel
  /** A level picked (null: Auto). */
  onPick: (bandId: BandId | null) => void
}

const labelOf = (id: BandId) => bandConfig(id).label

/**
 * Your level's chip ("Under 1400 · Auto ▾", auto-level spec "The label and its menu") and its menu: "Auto ·
 * {the level Auto picks}", then the levels. " · Auto" shows when the level on screen is the one Auto picks and
 * you haven't set one. Items exist only while it's open; picking one, Escape or a click outside closes it.
 * No arrow-key navigation (design-v2 §8.14): items are buttons, so Tab reaches them.
 */
export function LevelMenu({ shown: onScreen, level, onPick }: LevelMenuProps) {
  const shown = onScreen ?? level.bandId
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const chipRef = useRef<HTMLButtonElement>(null)
  const isAuto = level.source !== 'set'
  const showsAuto = isAuto && shown === level.auto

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

  const pick = (bandId: BandId | null) => {
    setOpen(false)
    onPick(bandId)
  }

  return (
    <div className="band-menu" ref={rootRef}>
      <button
        ref={chipRef}
        type="button"
        className="band-chip"
        data-testid="band-menu"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Your level: ${labelOf(shown)}${showsAuto ? ', Auto' : ''}`}
        onClick={() => setOpen((o) => !o)}
      >
        {labelOf(shown)}
        {showsAuto ? ' · Auto' : ''} <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="band-menu-list" role="menu" aria-label="Your level">
          <button type="button" role="menuitemradio" aria-checked={isAuto} className="level-auto" data-testid="level-auto" onClick={() => pick(null)}>
            Auto · {labelOf(level.auto)}
          </button>
          {BANDS.map((b) => (
            <button
              key={b.id}
              type="button"
              role="menuitemradio"
              aria-checked={!isAuto && b.id === level.bandId}
              data-testid={`band-${b.id}`}
              onClick={() => pick(b.id)}
            >
              {b.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
