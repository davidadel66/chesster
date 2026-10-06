import { useState } from 'react'
import { BANDS, OPENINGS } from '../openings'
import { dueCount, isStarted, mastery, stateCounts } from '../progress/progress'
import type { Progress } from '../progress/progress'

interface ProgressPageProps {
  progress: Progress
  /** False when progress can't be saved in this browser (it lives in memory until the tab closes). */
  persisted: boolean
}

/** `#/progress`: each opening and level you've practised, with its side, mastery and due count. */
export function ProgressPage({ progress, persisted }: ProgressPageProps) {
  const [now] = useState(Date.now) // fixed per visit: the page remounts on every route change
  const levels = OPENINGS.flatMap((opening) =>
    BANDS.filter((band) => isStarted(progress, opening.id, band.id)).map((band) => ({ opening, band })),
  )

  return (
    <div className="simple-page" data-testid="progress-page">
      <header className="simple-page-top progress-top">
        <a href="#/" className="brand" data-testid="brand-link">
          Chess <em>Tree</em>
        </a>
        <a href="#/openings" className="nav-link" data-testid="nav-openings">
          Openings
        </a>
      </header>
      <main className="simple-page-body progress-body">
        <h1>Progress</h1>
        {!persisted && (
          <p className="progress-notice" role="status" data-testid="progress-storage-notice">
            Progress can’t be saved in this browser (a private window or blocked site data), so it only lasts until
            you close this tab.
          </p>
        )}
        {levels.length === 0 ? (
          <div className="progress-empty" data-testid="progress-empty">
            <p>Practise any opening to start your streak.</p>
            <a href="#/openings" className="btn-primary" data-testid="progress-openings">
              Browse openings
            </a>
          </div>
        ) : (
          <ul className="progress-levels">
            {levels.map(({ opening, band }) => {
              const { known, total } = mastery(progress, opening.id, band.id)
              const { learning } = stateCounts(progress, opening.id, band.id)
              const due = dueCount(progress, opening.id, band.id, now)
              return (
                <li
                  key={`${opening.id}:${band.id}`}
                  className="progress-level"
                  data-testid="progress-level"
                  data-opening={opening.id}
                  data-band={band.id}
                >
                  <div className="progress-level-head">
                    <span className="progress-level-name">{opening.name}</span>
                    <span className="side-chip" data-testid="progress-side">
                      <span className="side-swatch" data-side={opening.learner} aria-hidden="true" />
                      as {opening.learner === 'white' ? 'White' : 'Black'}
                    </span>
                    <span className="progress-level-band" data-testid="progress-band">
                      {band.label}
                    </span>
                  </div>
                  <div className="progress-level-stats">
                    <span className="progress-known" data-testid="progress-known">
                      Known {known} of {total}
                    </span>
                    <span data-testid="progress-learning">Learning {learning}</span>
                    <span className="progress-due" data-testid="progress-due" data-due={due > 0 ? 'some' : 'none'}>
                      {due} due
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </main>
    </div>
  )
}
