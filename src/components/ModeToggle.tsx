import type { ReactNode } from 'react'

export type Mode = 'explore' | 'practice'

interface ModeToggleProps {
  mode: Mode
  onChange: (mode: Mode) => void
  /** Icons in place of the words, each a 44px target named by its label (Practice's short header on a phone). */
  icons?: boolean
  /**
   * Drawn as it will be, for a loading shell: no clicks, no focus, out of the accessibility tree, and without its
   * test ids, so nothing waiting for the study app's toggle finds this one.
   */
  inert?: boolean
}

/** Explore: a root and its two replies, as the tree draws them. */
const EXPLORE_ICON = (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
    <circle cx="10" cy="4.5" r="2.25" />
    <circle cx="4.75" cy="15.5" r="2.25" />
    <circle cx="15.25" cy="15.5" r="2.25" />
    <path d="M10 6.75v3.25M4.75 13.25V10h10.5v3.25" strokeLinejoin="round" />
  </svg>
)

/** Practice: a target. */
const PRACTICE_ICON = (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <circle cx="10" cy="10" r="7.25" />
    <circle cx="10" cy="10" r="3.75" />
    <circle cx="10" cy="10" r="0.75" fill="currentColor" />
  </svg>
)

const LABELS: Record<Mode, string> = { explore: 'Explore', practice: 'Practice' }
const ICONS: Record<Mode, ReactNode> = { explore: EXPLORE_ICON, practice: PRACTICE_ICON }

export function ModeToggle({ mode, onChange, icons = false, inert = false }: ModeToggleProps) {
  const option = (value: Mode) => (
    <button
      type="button"
      data-testid={inert ? undefined : `mode-${value}`}
      aria-pressed={mode === value}
      aria-label={icons ? LABELS[value] : undefined}
      title={icons ? LABELS[value] : undefined}
      onClick={() => onChange(value)}
    >
      {icons ? <span className="mode-icon">{ICONS[value]}</span> : LABELS[value]}
    </button>
  )
  return (
    <div className={icons ? 'button-group button-group--mode button-group--icons' : 'button-group button-group--mode'} role="group" aria-label="Mode" inert={inert}>
      {option('explore')}
      {option('practice')}
    </div>
  )
}
