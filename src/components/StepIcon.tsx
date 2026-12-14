/** The moves panel's 14px step icons (design-v2 inventory §5.4); they draw in `currentColor`. */
export function StepIcon({ kind }: { kind: 'first' | 'prev' | 'next' | 'last' | 'replay' | 'flip' | 'analyse' }) {
  if (kind === 'replay' || kind === 'flip' || kind === 'analyse') {
    // Replay: a circling arrow. Flip: one arrow up, one down (the board turned round, ui-ux 4.4). Analyse: a
    // magnifying glass (the position on Lichess's analysis board, ui-ux 8.3).
    const d = {
      replay: 'M13 8a5 5 0 1 1-1.5-3.5M13 2.5v3h-3',
      flip: 'M5 13V3M2.5 5.5L5 3l2.5 2.5M11 3v10M8.5 10.5L11 13l2.5-2.5',
      analyse: 'M7 11.5a4.5 4.5 0 1 0 0-9a4.5 4.5 0 0 0 0 9zM10.3 10.3L14 14',
    }[kind]
    return (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={d} />
      </svg>
    )
  }
  const d = {
    first: 'M2 2v10M12 2L5 7l7 5z',
    prev: 'M10 2L4 7l6 5z',
    next: 'M4 2l6 5-6 5z',
    last: 'M12 2v10M2 2l7 5-7 5z',
  }[kind]
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}
