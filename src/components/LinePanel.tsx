import { useEffect, useRef } from 'react'
import type { Cue } from '../practice/cue'
import { Unbroken } from './Unbroken'

/** One move of the line as the panels show it. */
export interface LineCell {
  san: string
  /** Your move, as against the opponent's reply. */
  mine: boolean
  /** It played itself in the replay: shown muted. */
  replayed: boolean
  /** The fork reply. */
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

function Cell({
  cell,
  current,
  ahead,
  onClick,
}: {
  cell: LineCell | undefined
  current: boolean
  ahead: boolean
  onClick?: () => void
}) {
  if (cell === undefined) return <span />
  const props = {
    className: 'line-move',
    'data-testid': 'drill-move',
    'data-mine': cell.mine || undefined,
    'data-replayed': cell.replayed || undefined,
    'data-accent': cell.accent || undefined,
    'data-slip': cell.slipped || undefined,
    'data-ahead': ahead || undefined,
    'aria-current': current ? ('step' as const) : undefined,
  }
  const text = (
    <>
      {cell.san}
      {cell.slipped && <span className="visually-hidden"> (slipped)</span>}
    </>
  )
  if (onClick === undefined) return <span {...props}>{text}</span>
  return (
    <button
      type="button"
      {...props}
      aria-expanded={cell.note !== null ? cell.note === 'open' : undefined}
      onClick={onClick}
    >
      {text}
    </button>
  )
}

/**
 * This line (practice-fork spec §8; the left panel): numbered rows of White's and Black's move, filling in as
 * they are played. Your moves are strong, replayed ones muted, the fork reply accented, a slipped move marked;
 * under each move you played by hand, its cue. Clicking a played move steps the board to that ply (`onJumpPly`),
 * and opens or closes its note in the foot when one is offered (`onNote`, by the move's index in the line;
 * easier-learning 04). Before the first move it shows nothing, not even its heading (ui-ux 6.7); it keeps its
 * column, so the board stays put.
 */
interface LinePanelProps {
  cells: LineCell[]
  /** A move's note opened or closed; none for a panel whose moves have no notes (the bot game's). */
  onNote?: (i: number) => void
  /** The ply currently shown on the board (0 = start position, 1..cells.length = after that move); null/omitted = live. */
  activePly?: number | null
  /** Clicking any played move steps the board directly to that ply (1..cells.length). */
  onJumpPly?: (ply: number) => void
  /** Its heading: "This line"; the bot game's is "Game". */
  title?: string
  /** A whole game: the rows are held to the board's height and kept scrolled to the last move. */
  follow?: boolean
  /** The rail's test id ("practice-this-line"; the bot game's "game-moves"). */
  testId?: string
}

export function LinePanel({
  cells,
  onNote,
  activePly,
  onJumpPly,
  title = 'This line',
  follow = false,
  testId = 'practice-this-line',
}: LinePanelProps) {
  const list = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const el = list.current
    if (follow && el) el.scrollTop = el.scrollHeight
  }, [follow, cells.length])
  if (cells.length === 0) return <aside className="practice-rail practice-rail--line" data-testid={testId} aria-hidden="true" />
  const currentPly = activePly ?? cells.length
  const reviewing = activePly !== undefined && activePly !== null && activePly < cells.length
  const clickFor = (i: number): (() => void) | undefined => {
    const cell = cells[i]
    if (cell === undefined) return undefined
    const canNote = onNote !== undefined && cell.note !== null
    if (!canNote && onJumpPly === undefined) return undefined
    return () => {
      if (canNote) onNote(i)
      if (onJumpPly !== undefined) onJumpPly(i + 1)
    }
  }
  const rows = Array.from({ length: Math.ceil(cells.length / 2) }, (_, k) => k)
  return (
    <aside
      className="practice-rail practice-rail--line"
      data-testid={testId}
      data-follow={follow || undefined}
      data-reviewing={reviewing || undefined}
      aria-labelledby="practice-this-line-h"
    >
      <h3 id="practice-this-line-h">{title}</h3>
      {/* A whole game scrolls: the list takes focus, so the keys scroll it too. */}
      <ol ref={list} className="line-rows" tabIndex={follow ? 0 : undefined} aria-labelledby={follow ? 'practice-this-line-h' : undefined}>
        {rows.map((k) => {
          const cue = cells[2 * k].cue ?? cells[2 * k + 1]?.cue ?? null
          return (
            <li key={k} className="line-row">
              <span className="line-no">{k + 1}</span>
              <Cell
                cell={cells[2 * k]}
                current={2 * k + 1 === currentPly}
                ahead={reviewing && 2 * k + 1 > currentPly}
                onClick={clickFor(2 * k)}
              />
              <Cell
                cell={cells[2 * k + 1]}
                current={2 * k + 2 === currentPly}
                ahead={reviewing && 2 * k + 2 > currentPly}
                onClick={clickFor(2 * k + 1)}
              />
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

interface LineStripProps {
  cells: LineCell[]
  /** A whole game: one row that scrolls sideways, kept at the last move (it takes focus, so the keys scroll it too). */
  follow?: boolean
  testId?: string
}

/** The line so far as one row of moves: under the board when there are no side panels and nothing else to say. */
export function LineStrip({ cells, follow = false, testId = 'line-strip' }: LineStripProps) {
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = row.current
    if (follow && el) el.scrollLeft = el.scrollWidth
  }, [follow, cells.length])
  return (
    <div
      ref={row}
      className="line-strip"
      data-testid={testId}
      data-follow={follow || undefined}
      {...(follow ? { role: 'group', 'aria-label': 'Moves', tabIndex: 0 } : {})}
    >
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
