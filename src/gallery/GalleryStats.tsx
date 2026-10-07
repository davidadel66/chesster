import type { OpeningConfig } from '../openings'
import { formatEval } from '../tree/annotations'
import { formatLine, formatPercent, sanLine } from '../tree/format'
import type { OpeningBandStats } from '../tree/stats'
import { ctaText, firstMoveLabel, statsBandLine } from './screens'

interface GalleryStatsProps {
  config: OpeningConfig
  stats: OpeningBandStats
  index: number
  count: number
  /** Your mastery at this level, as a whole percentage; null when you've never practised it here. */
  known: number | null
}

/**
 * The right column: identity (with your first move as Black), W/D/L, four numbers, your mastery at this level
 * ("Known N%", or "Not started") and the study CTA.
 */
export function GalleryStats({ config, stats, index, count, known }: GalleryStatsProps) {
  const { opening, white, draws, black } = stats
  const firstMove = firstMoveLabel(config.trunk, stats)
  const cells = [
    { id: 'gallery-reach', value: formatPercent(stats.reach), caption: 'of games at this level' },
    { id: 'gallery-lines', value: String(stats.lines), caption: 'lines to learn' },
    { id: 'gallery-punish', value: String(stats.punishable), caption: 'opponent replies you can punish' },
    { id: 'gallery-eval', value: formatEval(stats.evalAtRoot), caption: 'engine eval' },
  ]
  return (
    <aside className="g-stats">
      <div className="g-identity">
        <div className="g-eco">
          {opening?.eco ? opening.eco + ' · ' : ''}
          {index + 1} / {count}
        </div>
        <h1 data-testid="gallery-title">{config.name}</h1>
        {firstMove && (
          <p className="g-first-move" data-testid="gallery-first-move">
            At this level you play <strong>{firstMove}</strong>
          </p>
        )}
        <p className="g-trunk">{formatLine(sanLine(statsBandLine(config.trunk, stats)))}</p>
        <p className="g-blurb">{config.blurb}</p>
      </div>
      <div className="g-wdl" data-testid="gallery-wdl">
        <div className="g-wdl-bar">
          <span className="g-wdl-white" style={{ width: `${white * 100}%` }} />
          <span className="g-wdl-draw" style={{ width: `${draws * 100}%` }} />
          <span className="g-wdl-black" style={{ width: `${black * 100}%` }} />
        </div>
        <div className="g-wdl-text">
          <span>White {formatPercent(white)}</span>
          <span>Draw {formatPercent(draws)}</span>
          <span>Black {formatPercent(black)}</span>
        </div>
      </div>
      <div className="g-grid">
        {cells.map((c) => (
          <div key={c.id} className="g-cell">
            <div className="g-value" data-testid={c.id}>
              {c.value}
            </div>
            <div className="g-caption">{c.caption}</div>
          </div>
        ))}
      </div>
      <div className="g-mastery" data-started={known !== null}>
        <div className="g-mastery-text">
          <span className="g-mastery-value" data-testid="gallery-mastery">
            {known === null ? 'Not started' : `Ready ${known}`}
          </span>
          <span className="g-mastery-caption">
            {known === null ? 'You haven’t practised it at this level' : 'of 100: your moves, punishes and games at this level'}
          </span>
        </div>
        <div className="g-mastery-bar" aria-hidden="true">
          <span style={{ width: `${known ?? 0}%` }} />
        </div>
      </div>
      <a className="btn-primary btn-large g-cta" data-testid="gallery-cta" href={`#/learn/${config.id}`}>
        {ctaText(config)}
      </a>
    </aside>
  )
}
