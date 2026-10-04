import type { OpeningConfig } from '../openings'
import { formatEval } from '../tree/annotations'
import { formatLine, formatPercent, sanLine } from '../tree/format'
import type { OpeningBandStats } from '../tree/stats'

interface GalleryStatsProps {
  config: OpeningConfig
  stats: OpeningBandStats
  index: number
  count: number
}

/** The right column: identity, W/D/L, four numbers and the study CTA. */
export function GalleryStats({ config, stats, index, count }: GalleryStatsProps) {
  const { opening, white, draws, black } = stats
  const cells = [
    { id: 'gallery-reach', value: formatPercent(stats.reach), caption: 'of games at this level' },
    { id: 'gallery-lines', value: String(stats.lines), caption: 'lines to learn' },
    {
      id: 'gallery-punish',
      value: stats.punishRate > 0 ? `1 in ${Math.round(1 / stats.punishRate)}` : '—',
      caption: 'opponent replies you can punish',
    },
    { id: 'gallery-eval', value: formatEval(stats.evalAtRoot), caption: 'engine eval after the opening' },
  ]
  return (
    <aside className="g-stats">
      <div className="g-eco">
        {opening?.eco ? opening.eco + ' · ' : ''}
        {index + 1} / {count}
      </div>
      <h1 data-testid="gallery-title">{config.name}</h1>
      <p className="g-trunk">{formatLine(sanLine(config.trunk))}</p>
      <p className="g-blurb">{config.blurb}</p>
      <div className="g-wdl" data-testid="gallery-wdl">
        <div className="g-wdl-bar">
          <span className="g-wdl-white" style={{ flexGrow: white }} />
          <span className="g-wdl-draw" style={{ flexGrow: draws }} />
          <span className="g-wdl-black" style={{ flexGrow: black }} />
        </div>
        <div className="g-wdl-text">
          White {formatPercent(white)} · Draw {formatPercent(draws)} · Black {formatPercent(black)}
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
      <a className="btn-primary btn-large" data-testid="gallery-cta" href={`#/learn/${config.id}`}>
        Study the {config.name} →
      </a>
    </aside>
  )
}
