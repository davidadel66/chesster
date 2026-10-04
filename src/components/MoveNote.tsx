/**
 * The note card for the move just shown; `label` is null at the initial position. With `name` the title
 * is `{label} — {name}` (study Explore), otherwise `Why {label}`; `mainLine` adds the "Main line" badge.
 */
export function MoveNote({
  label,
  note,
  name,
  mainLine = false,
  className,
}: {
  label: string | null
  note: string | undefined
  name?: string
  mainLine?: boolean
  className?: string // extra class, e.g. `note-below` under the study board
}) {
  let title: string
  if (label === null) title = 'Starting position'
  else title = name === undefined ? `Why ${label}` : `${label} — ${name}`
  return (
    <div data-testid="move-note" className={className ? `move-note ${className}` : 'move-note'}>
      <div className="move-note-head">
        <h3 data-testid="move-note-title">{title}</h3>
        {label !== null && mainLine && (
          <span className="main-line-badge" data-testid="main-line-badge">
            Main line
          </span>
        )}
      </div>
      <p data-testid="move-note-text">
        {label === null ? 'Step forward to see why each move is played.' : (note ?? 'No note yet.')}
      </p>
    </div>
  )
}
