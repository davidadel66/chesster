import { MiniBoard } from '../components/MiniBoard'
import { SIDES, SIDE_LABEL, sideOpenings } from '../openings'
import type { OpeningConfig, Side } from '../openings'
import stats from '../data/openings.stats.json'
import { formatLine, formatPercent, sanLine, trunkEnd } from '../tree/format'
import { openingStats } from '../tree/stats'

/** The available openings of each side, in catalogue order: White's five, Black's seven. */
const BY_SIDE: Record<Side, OpeningConfig[]> = { white: sideOpenings('white'), black: sideOpenings('black') }

/** The strip's White / Black switch: the one segmented control. */
export function SideToggle({ side, onChange }: { side: Side; onChange: (side: Side) => void }) {
  return (
    <div className="button-group" role="group" aria-label="Side" data-testid="landing-side">
      {SIDES.map((s) => (
        <button key={s} type="button" data-testid={`landing-side-${s}`} aria-pressed={s === side} onClick={() => onChange(s)}>
          {SIDE_LABEL[s]}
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
        const { fen, lastMove } = trunkEnd(o.trunk)
        const reach = openingStats(stats, o.id)?.reach
        return (
          <a key={o.id} className="opening-card" data-testid="opening-card" href={`#/learn/${o.id}`}>
            <MiniBoard fen={fen} orientation={o.learner} lastMove={lastMove} />
            <span className="opening-card-name">{o.name}</span>
            <span className="opening-card-moves">{formatLine(sanLine(o.trunk))}</span>
            {reach !== undefined && <span className="opening-card-reach">{formatPercent(reach)} of games</span>}
          </a>
        )
      })}
    </div>
  )
}
