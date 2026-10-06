import { useRef, useState } from 'react'
import { BANDS, OPENINGS } from '../openings'
import type { OpeningConfig, Side } from '../openings'
import {
  GOALS,
  dueTotal,
  hasPractised,
  isStarted,
  mastery,
  stateCounts,
  streak,
  todayTally,
} from '../progress/progress'
import type { Goal, Progress } from '../progress/progress'

interface ProgressPageProps {
  progress: Progress
  /** False when progress can't be saved in this browser (it lives in memory until the tab closes). */
  persisted: boolean
  /** The goal picker: a new daily goal, saved in the record. */
  onGoalChange: (goal: Goal) => void
  /** Reset progress, once confirmed: the record is cleared and saved. */
  onReset: () => void
}

const SIDES: { side: Side; label: string }[] = [
  { side: 'white', label: 'White' },
  { side: 'black', label: 'Black' },
]

/**
 * `#/progress`: today (your reviews against your daily goal, the goal picker and your streak), the moves due,
 * then each opening you've practised, grouped by side, with its mastery per level, due count and a Practise
 * link; Reset progress at the end. Until you've practised anything, only the empty state.
 */
export function ProgressPage({ progress, persisted, onGoalChange, onReset }: ProgressPageProps) {
  const [now] = useState(Date.now) // fixed per visit: the page remounts on every route change
  const confirmRef = useRef<HTMLDialogElement>(null)
  const groups = SIDES.map(({ side, label }) => ({
    side,
    label,
    openings: OPENINGS.filter((o) => o.learner === side && BANDS.some((b) => isStarted(progress, o.id, b.id))),
  })).filter((g) => g.openings.length > 0)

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
        {!hasPractised(progress) ? (
          <div className="progress-empty" data-testid="progress-empty">
            <p className="progress-empty-title">Practise any opening to start your streak.</p>
            <p>Every move you play in Practice is remembered here, with what you know and what’s due.</p>
            <a href="#/openings" className="btn-primary" data-testid="progress-openings">
              Browse openings
            </a>
          </div>
        ) : (
          <>
            <div className="progress-summary">
              <Today progress={progress} now={now} onGoalChange={onGoalChange} />
              <DueTotal due={dueTotal(progress, now)} />
            </div>
            {groups.map(({ side, label, openings }) => (
              <section
                key={side}
                className="progress-group"
                data-testid="progress-group"
                data-side={side}
                aria-labelledby={`progress-group-${side}`}
              >
                <h2 id={`progress-group-${side}`} className="progress-group-title">
                  <span className="side-swatch" data-side={side} aria-hidden="true" />
                  As {label}
                </h2>
                <ul className="progress-openings">
                  {openings.map((opening) => (
                    <OpeningProgress key={opening.id} opening={opening} progress={progress} now={now} />
                  ))}
                </ul>
              </section>
            ))}
            <div className="progress-reset">
              <button
                type="button"
                className="btn-secondary"
                data-testid="progress-reset"
                onClick={() => confirmRef.current?.showModal()}
              >
                Reset progress
              </button>
            </div>
            <dialog
              ref={confirmRef}
              className="progress-dialog"
              data-testid="progress-reset-dialog"
              aria-labelledby="progress-reset-title"
              aria-describedby="progress-reset-text"
            >
              <h2 id="progress-reset-title">Reset progress?</h2>
              <p id="progress-reset-text">
                This forgets every move you’ve practised, your daily tallies and your streak, and sets your daily goal
                back to 20. It can’t be undone.
              </p>
              <div className="progress-dialog-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  data-testid="progress-reset-cancel"
                  autoFocus
                  onClick={() => confirmRef.current?.close()}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-danger"
                  data-testid="progress-reset-confirm"
                  onClick={() => {
                    confirmRef.current?.close()
                    onReset()
                  }}
                >
                  Reset progress
                </button>
              </div>
            </dialog>
          </>
        )}
      </main>
    </div>
  )
}

interface TodayProps {
  progress: Progress
  now: number
  onGoalChange: (goal: Goal) => void
}

/** Today's reviews against the daily goal, the streak and the goal picker. */
function Today({ progress, now, onGoalChange }: TodayProps) {
  const { reviews, goal, met } = todayTally(progress, now)
  const streakDays = streak(progress, now)
  return (
    <section className="progress-today progress-card" data-testid="progress-today" data-met={met} aria-label="Today">
      <div className="progress-today-head">
        <p className="progress-tally" data-testid="progress-tally">
          <span className="progress-tally-count">
            {reviews} of {goal}
          </span>{' '}
          reviews today{met && ' · goal met'}
        </p>
        <span className="progress-streak" data-testid="progress-streak" data-streak={streakDays}>
          {streakDays >= 1 ? `${streakDays}-day streak` : 'No streak yet'}
        </span>
      </div>
      <div className="progress-goal-bar" aria-hidden="true">
        <span style={{ width: `${Math.min(100, (100 * reviews) / goal)}%` }} />
      </div>
      <div className="progress-goal">
        <span id="progress-goal-label">Daily goal</span>
        <div className="button-group" role="group" aria-labelledby="progress-goal-label">
          {GOALS.map((g) => (
            <button
              key={g}
              type="button"
              data-testid={`goal-${g}`}
              aria-pressed={g === goal}
              onClick={() => {
                if (g !== goal) onGoalChange(g)
              }}
            >
              {g}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}

/** Your moves due now, across every opening and level (a move shared by several counts once). */
function DueTotal({ due }: { due: number }) {
  return (
    <section className="progress-due-card progress-card" aria-label="Due" data-due={due > 0 ? 'some' : 'none'}>
      <p className="progress-due-total" data-testid="progress-due-total">
        <span className="progress-due-count">{due}</span> {due === 1 ? 'move' : 'moves'} due
      </p>
      <p className="progress-due-caption">{due > 0 ? 'across your openings' : 'You’re all caught up'}</p>
    </section>
  )
}

interface OpeningProgressProps {
  opening: OpeningConfig
  progress: Progress
  now: number
}

/** One practised opening: mastery at each level as a small bar (Known, then Learning), its due count, Practise. */
function OpeningProgress({ opening, progress, now }: OpeningProgressProps) {
  const due = dueTotal(progress, now, opening.id)
  return (
    <li className="progress-opening progress-card" data-testid="progress-opening" data-opening={opening.id}>
      <div className="progress-opening-head">
        <span className="progress-opening-name" data-testid="progress-opening-name">
          {opening.name}
        </span>
        <span className="progress-due" data-testid="progress-opening-due" data-due={due > 0 ? 'some' : 'none'}>
          {due} due
        </span>
        <a href={`#/learn/${opening.id}`} className="btn-secondary progress-practice" data-testid="progress-practice">
          Practise
        </a>
      </div>
      <ul className="progress-levels">
        {BANDS.map((band) => {
          const started = isStarted(progress, opening.id, band.id)
          const { known, total } = mastery(progress, opening.id, band.id)
          const { learning } = stateCounts(progress, opening.id, band.id)
          const share = (n: number) => (total === 0 ? 0 : (100 * n) / total)
          return (
            <li
              key={band.id}
              className="progress-level"
              data-testid="progress-level"
              data-opening={opening.id}
              data-band={band.id}
              data-started={started}
            >
              <span className="progress-level-band" data-testid="progress-band">
                {band.label}
              </span>
              <span className="progress-level-bar" aria-hidden="true">
                <span className="progress-level-known" style={{ width: `${share(known)}%` }} />
                <span className="progress-level-learning" style={{ width: `${share(learning)}%` }} />
              </span>
              <span className="progress-level-stats">
                <span className="progress-known" data-testid="progress-known">
                  {started ? `Known ${known} of ${total}` : 'Not started'}
                </span>
                {started && <span data-testid="progress-learning">Learning {learning}</span>}
              </span>
            </li>
          )
        })}
      </ul>
    </li>
  )
}
