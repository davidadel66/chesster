import type { Cue } from '../practice/cue'
import { Unbroken } from './Unbroken'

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
  /**
   * Its note in the foot, open or closed; null when there is none to open: the move has no note, it is the
   * reply you are to answer, or (at a Learning or Known move) its note names the move you are asked for
   * (`givesAway`): either can give your move away.
   */
  note: 'open' | 'closed' | null
}

function Cell({ cell, current, onNote }: { cell: LineCell | undefined; current: boolean; onNote: () => void }) {
  if (cell === undefined) return <span />
  const props = {
    className: 'line-move',
    'data-testid': 'drill-move',
    'data-mine': cell.mine || undefined,
    'data-replayed': cell.replayed || undefined,
    'data-accent': cell.accent || undefined,
    'data-slip': cell.slipped || undefined,
    'aria-current': current ? ('step' as const) : undefined,
  }
  const text = (
    <>
      {cell.san}
      {cell.slipped && <span className="visually-hidden"> (slipped)</span>}
    </>
  )
  if (cell.note === null) return <span {...props}>{text}</span>
  return (
    <button type="button" {...props} aria-expanded={cell.note === 'open'} onClick={onNote}>
      {text}
    </button>
  )
}

/**
 * This line (practice-fork spec §8; the left panel): numbered rows of White's and Black's move, filling in as
 * they are played. Your moves are strong, replayed ones muted, the fork reply accented, a slipped move marked;
 * under each move you played by hand, its cue. A click on a move with a note opens it in the foot, or closes
 * it (`onNote`, by the move's index in the line; easier-learning 04). Before the first move it shows nothing,
 * not even its heading (ui-ux 6.7); it keeps its column, so the board stays put.
 */
export function LinePanel({ cells, onNote }: { cells: LineCell[]; onNote: (i: number) => void }) {
  if (cells.length === 0) return <aside className="practice-rail practice-rail--line" data-testid="practice-this-line" aria-hidden="true" />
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
              <Cell cell={cells[2 * k]} current={2 * k === cells.length - 1} onNote={() => onNote(2 * k)} />
              <Cell cell={cells[2 * k + 1]} current={2 * k + 1 === cells.length - 1} onNote={() => onNote(2 * k + 1)} />
              {cue && (
                <span className="line-cue" data-testid="line-cue">
                  <Unbroken text={cue.text} />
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
