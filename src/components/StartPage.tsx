import type { CSSProperties } from 'react'
import { sideOpenings } from '../openings'
import type { Side } from '../openings'
import { learnHash, startHash } from '../route'
import { replayUcis } from '../tree/format'
import { MiniBoard } from './MiniBoard'
import { SiteHeader } from './SiteHeader'

// The first run (ui-ux 18; decisions #11): no rating question, no copy beyond titles. The side, then one of its
// openings, then straight into Practice. Each step is its own hash, so Back goes back a step.

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

const SIDES: { side: Side; label: string }[] = [
  { side: 'white', label: 'White' },
  { side: 'black', label: 'Black' },
]

/** Step 1, "Play as": the start position from White's side and from Black's, each a link to its openings. */
function SideStep() {
  return (
    <>
      <h1>Play as</h1>
      <ul className="start-sides" data-testid="start-sides">
        {SIDES.map(({ side, label }) => (
          <li key={side}>
            <a href={startHash(side)} className="start-pick" data-testid={`start-side-${side}`}>
              <span className="start-board">
                <MiniBoard fen={START_FEN} orientation={side} />
              </span>
              <span className="start-name">{label}</span>
            </a>
          </li>
        ))}
      </ul>
    </>
  )
}

/** Step 2: the side's openings as boards of their trunk's end position, facing you, each into Practice. */
function OpeningStep({ side }: { side: Side }) {
  const openings = sideOpenings(side)
  // Whole rows: up to five in one row, more in two rows as even as they go (seven: four, then three).
  const perRow = openings.length <= 5 ? openings.length : Math.ceil(openings.length / 2)
  return (
    <>
      <h1>{side === 'white' ? 'White' : 'Black'} openings</h1>
      <ul className="start-openings" data-testid="start-openings" data-side={side} style={{ '--per-row': perRow } as CSSProperties}>
        {openings.map((o) => {
          const line = replayUcis(o.trunk)
          const last = o.trunk[o.trunk.length - 1]
          return (
            <li key={o.id}>
              <a href={learnHash(o.id, undefined, 'practice')} className="start-pick" data-testid="start-opening" data-opening={o.id}>
                <span className="start-board">
                  <MiniBoard fen={line[line.length - 1].fen} orientation={o.learner} lastMove={[last.slice(0, 2), last.slice(2, 4)]} />
                </span>
                <span className="start-name">{o.name}</span>
              </a>
            </li>
          )
        })}
      </ul>
    </>
  )
}

/**
 * `#/start` (the side) and `#/start?side=…` (its openings): the first run, where "Start learning" goes while
 * nothing is practised. The header's links are the way out; there is no skip.
 */
export function StartPage({ side }: { side?: Side }) {
  return (
    <div className="simple-page" data-testid="start-page">
      <SiteHeader current={null} />
      <main className="simple-page-body start-body" data-step={side === undefined ? 'side' : 'opening'}>
        {side === undefined ? <SideStep /> : <OpeningStep side={side} />}
      </main>
    </div>
  )
}
