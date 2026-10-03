/** "Why" card for the move just shown; `label` is null at the initial position. */
export function MoveNote({ label, note }: { label: string | null; note: string | undefined }) {
  return (
    <div data-testid="move-note" className="move-note">
      <h3 data-testid="move-note-title">{label === null ? 'Starting position' : `Why ${label}`}</h3>
      <p data-testid="move-note-text">
        {label === null ? 'Step forward to see why each move is played.' : (note ?? 'No note yet.')}
      </p>
    </div>
  )
}
