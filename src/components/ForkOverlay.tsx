import type { CSSProperties } from 'react'
import type { Side } from '../openings'
import { cellOf, earlierLabelSquare } from '../practice/fork'
import type { LineFork } from '../practice/fork'

/** Arrow geometry in board units (a square is 1): the head's length and half-width. */
const HEAD = 0.42
const HALF = 0.24

interface ArrowProps {
  uci: string
  orientation: Side
  tone: 'now' | 'earlier'
  testId?: string
}

/** A straight arrow from the centre of the move's origin square to the centre of its destination. */
function Arrow({ uci, orientation, tone, testId = `fork-arrow-${tone}` }: ArrowProps) {
  const from = cellOf(uci.slice(0, 2), orientation)
  const to = cellOf(uci.slice(2, 4), orientation)
  const [x1, y1, x2, y2] = [from.col + 0.5, from.row + 0.5, to.col + 0.5, to.row + 0.5]
  const length = Math.hypot(x2 - x1, y2 - y1) || 1
  const [ux, uy] = [(x2 - x1) / length, (y2 - y1) / length]
  const [bx, by] = [x2 - ux * HEAD, y2 - uy * HEAD] // the head's base
  const head = `${x2},${y2} ${bx - uy * HALF},${by + ux * HALF} ${bx + uy * HALF},${by - ux * HALF}`
  return (
    <g className="fork-arrow" data-tone={tone} data-testid={testId} data-from={uci.slice(0, 2)} data-to={uci.slice(2, 4)}>
      <line x1={x1} y1={y1} x2={bx} y2={by} />
      <polygon points={head} />
    </g>
  )
}

/** Where a label sits: over `square` at `down` of its height, kept inside the board on the edge files. */
function place(square: string, orientation: Side, down: number): { style: CSSProperties; align: 'start' | 'center' | 'end' } {
  const { col, row } = cellOf(square, orientation)
  return {
    style: { left: `${(col + 0.5) * 12.5}%`, top: `${(row + down) * 12.5}%` },
    align: col === 0 ? 'start' : col === 7 ? 'end' : 'center',
  }
}

interface ForkOverlayProps {
  fork: LineFork
  orientation: Side
  /** The fork reply has been played: its arrow and "Now · …" join the earlier reply's. */
  now: boolean
}

/**
 * The fork on the board (practice-fork spec "4. Replay timing"): the earlier line's reply as a faded arrow and
 * a struck-through label, and this line's as an accented arrow and "Now · {label}". The app's own overlay, a
 * child of `Board`, placed by square and orientation.
 */
export function ForkOverlay({ fork, orientation, now }: ForkOverlayProps) {
  const reply = fork.now.uci.slice(2, 4)
  const at = cellOf(reply, orientation)
  const earlierSquare = earlierLabelSquare(fork.earlier.uci, fork.now.uci)
  const above = cellOf(earlierSquare, orientation)
  // The earlier label sits low on its square; right above the new reply's square it moves up, clear of "Now".
  const earlier = place(earlierSquare, orientation, above.col === at.col && above.row === at.row - 1 ? 0.3 : 0.72)
  // "Now" sits on its square's top edge; on the top row it moves down into the square.
  const current = place(reply, orientation, at.row === 0 ? 0.2 : 0)
  return (
    <div className="fork-overlay" data-testid="fork-overlay">
      <svg viewBox="0 0 8 8" aria-hidden="true">
        <Arrow uci={fork.earlier.uci} orientation={orientation} tone="earlier" />
        {now && <Arrow uci={fork.now.uci} orientation={orientation} tone="now" />}
      </svg>
      <s className="fork-label" data-tone="earlier" data-align={earlier.align} data-testid="fork-earlier" style={earlier.style}>
        {fork.earlier.label}
      </s>
      {now && (
        <span className="fork-label" data-tone="now" data-align={current.align} data-testid="fork-now" style={current.style}>
          Now · {fork.now.label}
        </span>
      )}
    </div>
  )
}

/** One move as the fork's accented arrow, over the board (Masters: the master's move after a wrong guess; ui-ux 25). */
export function MoveArrow({ uci, orientation, testId }: { uci: string; orientation: Side; testId: string }) {
  return (
    <div className="fork-overlay">
      <svg viewBox="0 0 8 8" aria-hidden="true">
        <Arrow uci={uci} orientation={orientation} tone="now" testId={testId} />
      </svg>
    </div>
  )
}
