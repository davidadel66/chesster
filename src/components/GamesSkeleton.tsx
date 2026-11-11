import { STAGES } from '../analysis/stages'

/** The page's shape while nothing is analysed yet: the headline, the strip and the panel as shimmering placeholders. */
export function GamesSkeleton() {
  return (
    <div className="games-skeleton" data-testid="games-skeleton" aria-hidden="true">
      <div className="games-skeleton-headline">
        {[0, 1, 2].map((i) => (
          <div key={i} className="games-skeleton-kpi">
            <span className="skeleton skeleton-label" />
            <span className="skeleton skeleton-number" />
          </div>
        ))}
        <span className="skeleton skeleton-insight" />
      </div>
      <div className="games-skeleton-strip">
        {STAGES.map((s) => (
          <div key={s} className="games-skeleton-seg" data-stage={s}>
            <span className="skeleton skeleton-label" />
            <span className="skeleton skeleton-value" />
          </div>
        ))}
      </div>
      <span className="skeleton skeleton-panel" />
    </div>
  )
}
