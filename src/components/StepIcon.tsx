/** The moves panel's 14px step icons (design-v2 inventory §5.4); they draw in `currentColor`. */
export function StepIcon({ kind }: { kind: 'first' | 'prev' | 'next' | 'last' | 'replay' | 'flip' }) {
  if (kind === 'replay' || kind === 'flip') {
    // Replay: a circling arrow. Flip: one arrow up, one down (the board turned round, ui-ux 4.4).
    const d = kind === 'replay' ? 'M13 8a5 5 0 1 1-1.5-3.5M13 2.5v3h-3' : 'M5 13V3M2.5 5.5L5 3l2.5 2.5M11 3v10M8.5 10.5L11 13l2.5-2.5'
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
