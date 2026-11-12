import { MiniBoard } from '../components/MiniBoard'
import { AVAILABLE, LANDING_BAND, OPENINGS } from '../openings'
import stats from '../data/openings.stats.json'
import { formatLine, formatPercent, replayUcis, sanLine } from '../tree/format'

const CARD_BOARD_PX = 200
const LIST = OPENINGS.filter((o) => o.learner === 'white' && AVAILABLE.includes(o.id)) // the landing is White-only

/** The openings strip (inventory §2.5): one card per available White opening, into its study. */
export function OpeningsStrip() {
  return (
    <div className="opening-cards">
      {LIST.map((o) => {
        const line = replayUcis(o.trunk)
        const last = o.trunk[o.trunk.length - 1]
        const reach = stats.openings[o.id]?.[LANDING_BAND]?.reach
        return (
          <a key={o.id} className="opening-card" data-testid="opening-card" href={`#/learn/${o.id}`}>
            <MiniBoard fen={line[line.length - 1].fen} size={CARD_BOARD_PX} lastMove={[last.slice(0, 2), last.slice(2, 4)]} />
            <div className="opening-card-text">
              <div className="opening-card-name">{o.name}</div>
              <div className="opening-card-moves">{formatLine(sanLine(o.trunk))}</div>
              {reach !== undefined && <div className="opening-card-reach">{formatPercent(reach)} of games</div>}
            </div>
          </a>
        )
      })}
    </div>
  )
}
