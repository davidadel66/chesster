import { MiniBoard } from '../components/MiniBoard'
import { AVAILABLE, OPENINGS } from '../openings'
import type { Side } from '../openings'
import stats from '../data/openings.stats.json'
import { formatLine, formatPercent, replayUcis, sanLine } from '../tree/format'
import { openingStats } from '../tree/stats'

const SIDES: { side: Side; label: string }[] = [
  { side: 'white', label: 'White' },
  { side: 'black', label: 'Black' },
]

/** The available openings of each side, in catalogue order: White's five, Black's seven. */
const BY_SIDE: Record<Side, typeof OPENINGS> = {
  white: OPENINGS.filter((o) => o.learner === 'white' && AVAILABLE.includes(o.id)),
  black: OPENINGS.filter((o) => o.learner === 'black' && AVAILABLE.includes(o.id)),
}

/** The strip's White / Black switch: the one segmented control. */
export function SideToggle({ side, onChange }: { side: Side; onChange: (side: Side) => void }) {
  return (
    <div className="button-group" role="group" aria-label="Side" data-testid="landing-side">
      {SIDES.map((s) => (
        <button key={s.side} type="button" data-testid={`landing-side-${s.side}`} aria-pressed={s.side === side} onClick={() => onChange(s.side)}>
          {s.label}
        </button>
      ))}
    </div>
  )
}

/**
 * The openings strip (ui-ux 06): one side's available openings, each a mini board facing you with its label under
 * it (the name, the trunk, its share of games), into its study. No card: the board and the text are the link.
 */
export function OpeningsStrip({ side }: { side: Side }) {
  return (
    <div className="opening-cards" data-testid="opening-strip" data-side={side}>
      {BY_SIDE[side].map((o) => {
        const line = replayUcis(o.trunk)
        const last = o.trunk[o.trunk.length - 1]
        const reach = openingStats(stats, o.id)?.reach
        return (
          <a key={o.id} className="opening-card" data-testid="opening-card" href={`#/learn/${o.id}`}>
            <MiniBoard fen={line[line.length - 1].fen} orientation={o.learner} lastMove={[last.slice(0, 2), last.slice(2, 4)]} />
            <span className="opening-card-name">{o.name}</span>
            <span className="opening-card-moves">{formatLine(sanLine(o.trunk))}</span>
            {reach !== undefined && <span className="opening-card-reach">{formatPercent(reach)} of games</span>}
          </a>
        )
      })}
    </div>
  )
}
