import type { Cue } from '../practice/cue'

/** One move of the line as the panels show it. */
export interface LineCell {
  san: string
  /** Your move, as against the opponent's reply. */
  mine: boolean
  /** It played itself in the replay (or led to a punish's position): shown muted. */
  replayed: boolean
  /** The fork reply, or the mistake of a punish. */
  accent: boolean
  /** Your move, played by hand with a slip. */
  slipped: boolean
  /** Its idea cue, once you played it by hand. */
  cue: Cue | null
}

function Cell({ cell, current }: { cell: LineCell | undefined; current: boolean }) {
  if (cell === undefined) return <span />
  return (
    <span
      className="line-move"
      data-testid="drill-move"
      data-mine={cell.mine || undefined}
      data-replayed={cell.replayed || undefined}
      data-accent={cell.accent || undefined}
      data-slip={cell.slipped || undefined}
      aria-current={current ? 'step' : undefined}
    >
      {cell.san}
      {cell.slipped && <span className="visually-hidden"> (slipped)</span>}
    </span>
  )
}

/**
 * This line (practice-fork spec §8; the left panel): numbered rows of White's and Black's move, filling in as
 * they are played. Your moves are strong, replayed ones muted, the fork reply accented, a slipped move marked;
 * under each move you played by hand, its cue.
 */
export function LinePanel({ cells }: { cells: LineCell[] }) {
  const rows = Array.from({ length: Math.ceil(cells.length / 2) }, (_, k) => k)
  return (
    <aside className="practice-rail practice-rail--line" data-testid="practice-this-line" aria-labelledby="practice-this-line-h">
      <h3 id="practice-this-line-h">This line</h3>
      <ol className="line-rows">
        {rows.map((k) => {
          const cue = cells[2 * k].cue ?? cells[2 * k + 1]?.cue ?? null
          return (
            <li key={k} className="line-row">
              <span className="line-no">{k + 1}</span>
              <Cell cell={cells[2 * k]} current={2 * k === cells.length - 1} />
              <Cell cell={cells[2 * k + 1]} current={2 * k + 1 === cells.length - 1} />
              {cue && (
                <span className="line-cue" data-testid="line-cue">
                  {cue.text}
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </aside>
  )
}

/** The line so far as one row of moves: under the board when there are no side panels and nothing else to say. */
export function LineStrip({ cells }: { cells: LineCell[] }) {
  return (
    <div className="line-strip" data-testid="line-strip">
      {cells.map((cell, i) => (
        <span
          key={i}
          data-mine={cell.mine || undefined}
          data-replayed={cell.replayed || undefined}
          data-accent={cell.accent || undefined}
          data-slip={cell.slipped || undefined}
        >
          {i % 2 === 0 ? `${i / 2 + 1}.` : ''}
          {cell.san}
        </span>
      ))}
    </div>
  )
}
