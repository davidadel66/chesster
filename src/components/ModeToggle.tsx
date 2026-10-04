export type Mode = 'explore' | 'practice'

interface ModeToggleProps {
  mode: Mode
  onChange: (mode: Mode) => void
}

export function ModeToggle({ mode, onChange }: ModeToggleProps) {
  return (
    <div className="button-group button-group--mode" role="group" aria-label="Mode">
      <button type="button" data-testid="mode-explore" aria-pressed={mode === 'explore'} onClick={() => onChange('explore')}>
        Explore
      </button>
      <button
        type="button"
        data-testid="mode-practice"
        aria-pressed={mode === 'practice'}
        onClick={() => onChange('practice')}
      >
        Practice
      </button>
    </div>
  )
}
