import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import { BOARDS } from '../prefs/prefs'
import type { BoardPreset, Prefs } from '../prefs/prefs'

/** A cog of eight teeth on a 20-unit box (the app's own drawing). */
const COG =
  'M8.45 3.79L8.8 1.48L11.2 1.48L11.55 3.79A6.4 6.4 0 0 1 13.3 4.51L15.18 3.13L16.87 4.82L15.49 6.7A6.4 6.4 0 0 1 16.21 8.45' +
  'L18.52 8.8L18.52 11.2L16.21 11.55A6.4 6.4 0 0 1 15.49 13.3L16.87 15.18L15.18 16.87L13.3 15.49A6.4 6.4 0 0 1 11.55 16.21' +
  'L11.2 18.52L8.8 18.52L8.45 16.21A6.4 6.4 0 0 1 6.7 15.49L4.82 16.87L3.13 15.18L4.51 13.3A6.4 6.4 0 0 1 3.79 11.55' +
  'L1.48 11.2L1.48 8.8L3.79 8.45A6.4 6.4 0 0 1 4.51 6.7L3.13 4.82L4.82 3.13L6.7 4.51A6.4 6.4 0 0 1 8.45 3.79Z'

const BOARD_NAMES: Record<BoardPreset, string> = { wood: 'Wood', green: 'Green', blue: 'Blue', grey: 'Grey' }

/** Where M means a letter typed, not the sound: a field, or with a modifier (the browser's and the system's keys). */
function typing(e: KeyboardEvent): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return true
  return e.target instanceof Element && e.target.closest('input, select, textarea, [contenteditable]:not([contenteditable="false"])') !== null
}

interface SettingsGearProps {
  prefs: Prefs
  onChange: (next: Prefs) => void
}

/**
 * The study pages' settings (ui-ux 14, decisions #6): an icon-only gear in the header's end slot that opens a small
 * popover with two rows and no other text: Sound (a switch) and Board (four two-square swatches). Escape closes it
 * and gives focus back to the gear; a click outside closes it. M turns the sound on and off wherever the gear is
 * (Explore, Practice and the bot game), and a screen reader hears which.
 */
export function SettingsGear({ prefs, onChange }: SettingsGearProps) {
  const [open, setOpen] = useState(false)
  // What M last did, for the visually hidden status ("Sound off"); empty until M is pressed.
  const [said, setSaid] = useState('')
  const wrap = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  const id = useId()
  const soundOn = prefs.sound === 'on'
  const setSound = (on: boolean) => onChange({ ...prefs, sound: on ? 'on' : 'off' })

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if ((e.key !== 'm' && e.key !== 'M') || typing(e)) return
    e.preventDefault()
    setSound(!soundOn)
    setSaid(soundOn ? 'Sound off' : 'Sound on')
  })
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  useEffect(() => {
    if (!open) return
    pop.current?.querySelector<HTMLElement>('[role="switch"]')?.focus()
    const outside = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    document.addEventListener('mousedown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('mousedown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  return (
    <div className="settings-gear" ref={wrap}>
      <button
        ref={button}
        type="button"
        className="icon-button settings-toggle"
        data-testid="settings-gear"
        aria-label="Settings"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? `${id}-pop` : undefined}
        onClick={() => setOpen(!open)}
      >
        <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
          <path d={COG} />
          <circle cx="10" cy="10" r="2.6" />
        </svg>
      </button>
      {open && (
        <div ref={pop} id={`${id}-pop`} className="settings-pop" role="dialog" aria-label="Settings" data-testid="settings-pop">
          <button type="button" role="switch" aria-checked={soundOn} className="settings-row settings-sound" onClick={() => setSound(!soundOn)}>
            <span className="settings-label">Sound</span>
            <span className="switch" aria-hidden="true" />
          </button>
          <div className="settings-row" role="group" aria-labelledby={`${id}-board`}>
            <span className="settings-label" id={`${id}-board`}>
              Board
            </span>
            <span className="board-swatches">
              {BOARDS.map((b) => (
                <button
                  key={b}
                  type="button"
                  className="board-swatch"
                  data-preset={b}
                  aria-label={BOARD_NAMES[b]}
                  aria-pressed={prefs.board === b}
                  onClick={() => onChange({ ...prefs, board: b })}
                />
              ))}
            </span>
          </div>
        </div>
      )}
      <span className="visually-hidden" role="status" data-testid="sound-said">
        {said}
      </span>
    </div>
  )
}
