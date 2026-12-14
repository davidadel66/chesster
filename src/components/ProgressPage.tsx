import { useRef, useState } from 'react'
import { AVAILABLE, OPENINGS } from '../openings'
import type { OpeningConfig, Side } from '../openings'
import {
  GOALS,
  dayExtras,
  dueTotal,
  hasPractised,
  isFullDay,
  isStarted,
  mastery,
  punishMastery,
  reviewTarget,
  stateCounts,
  streak,
  todayTally,
} from '../progress/progress'
import type { Goal, Progress } from '../progress/progress'
import { readiness, readinessParts } from '../progress/readiness'
import { learnHash, startHash } from '../route'
import { SideMark } from './SideMark'
import { SiteHeader } from './SiteHeader'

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
 * then each opening you've practised, grouped by side, with its mastery, due count and a Practise
 * link; Reset progress at the end. Until you've practised anything, only the empty state.
 */
export function ProgressPage({ progress, persisted, onGoalChange, onReset }: ProgressPageProps) {
  const [now] = useState(Date.now) // fixed per visit: the page remounts on every route change
  const confirmRef = useRef<HTMLDialogElement>(null)
  const groups = SIDES.map(({ side, label }) => ({
    side,
    label,
    openings: OPENINGS.filter((o) => o.learner === side && isStarted(progress, o.id)),
  })).filter((g) => g.openings.length > 0)

  return (
    <div className="simple-page" data-testid="progress-page">
      <SiteHeader current="progress" />
      <main className="simple-page-body progress-body">
        <h1>Progress</h1>
        {!persisted && (
          <p className="progress-notice" role="status" data-testid="progress-storage-notice">
            Progress can’t be saved in this browser, so it lasts until you close this tab.
          </p>
        )}
        {!hasPractised(progress) ? (
          <section className="progress-empty" data-testid="progress-empty" aria-labelledby="progress-empty-title">
            <h2 id="progress-empty-title">Practise any opening to start your streak.</h2>
            <a href={startHash()} className="btn-primary" data-testid="progress-openings">
              Start learning
            </a>
          </section>
        ) : (
          <>
            <div className="progress-summary" data-testid="progress-summary">
              <Today progress={progress} now={now} onGoalChange={onGoalChange} />
              <DueTotal due={dueTotal(progress, now)} target={reviewTarget(progress, now, AVAILABLE)?.openingId ?? null} />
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
                  <SideMark side={side} />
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
                className="progress-reset-button"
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
                This forgets every move you’ve practised, your daily tallies and your streak, and sets your daily
                goal back to 20. It can’t be undone.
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
  const extras = dayExtras(progress, now)
  const full = isFullDay(progress, now)
  return (
    <section
      className="progress-today"
      data-testid="progress-today"
      data-met={met}
      data-full={full}
      aria-label="Today"
    >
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
      <ul className="progress-extras" aria-label="Today’s extras">
        <li data-testid="today-punish" data-done={extras.punishes >= 1}>
          <span className="progress-extra-mark" aria-hidden="true">
            {extras.punishes >= 1 ? '✓' : '○'}
          </span>
          {extras.punishes >= 1 ? `${extras.punishes} punish ${extras.punishes === 1 ? 'drill' : 'drills'}` : 'A punish drill'}
        </li>
        <li data-testid="today-game" data-done={extras.games >= 1}>
          <span className="progress-extra-mark" aria-hidden="true">
            {extras.games >= 1 ? '✓' : '○'}
          </span>
          {extras.games >= 1 ? `${extras.games} ${extras.games === 1 ? 'game' : 'games'} played` : 'A bot game'}
        </li>
        {full && (
          <li data-testid="today-full" data-done="true" className="progress-extra-full">
            Full day
          </li>
        )}
      </ul>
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

/**
 * Your moves due now, across every opening (a move shared by several counts once). With some due, the count is
 * the link to them (ui-ux 4.1): Practice on `target`, the opening with the most due.
 */
function DueTotal({ due, target }: { due: number; target: string | null }) {
  const words = `${due === 1 ? 'move' : 'moves'} due`
  const count = (
    <>
      <span className="progress-due-count">{due}</span> <span className="progress-due-words">{words}</span>
    </>
  )
  return (
    <section className="progress-summary-due" aria-label="Due" data-due={due > 0 ? 'some' : 'none'}>
      <p className="progress-due-total" data-testid="progress-due-total">
        {target === null ? (
          count
        ) : (
          <a href={learnHash(target, undefined, 'practice')} className="progress-due-link" data-testid="progress-due-link" aria-label={`Review ${due} ${words}`}>
            {count}
          </a>
        )}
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

/** One practised opening: its mastery as a small bar (Known, then Learning), its due count, Practise. */
function OpeningProgress({ opening, progress, now }: OpeningProgressProps) {
  const due = dueTotal(progress, now, opening.id)
  const { known, total } = mastery(progress, opening.id)
  const { learning } = stateCounts(progress, opening.id)
  const punish = punishMastery(progress, opening.id)
  const parts = readinessParts(progress, opening.id)
  const ready = readiness(progress, opening.id)
  const share = (n: number) => (total === 0 ? 0 : (100 * n) / total)
  return (
    <li className="progress-opening" data-testid="progress-opening" data-opening={opening.id}>
      <div className="progress-opening-head">
        <span className="progress-opening-name" data-testid="progress-opening-name">
          {opening.name}
        </span>
        <span className="progress-due" data-testid="progress-opening-due" data-due={due > 0 ? 'some' : 'none'}>
          {due} due
        </span>
        <a href={learnHash(opening.id, undefined, 'practice')} className="progress-practice" data-testid="progress-practice">
          Practise
        </a>
      </div>
      <div className="progress-mastery" data-testid="progress-mastery">
        <span className="progress-mastery-bars">
          <span className="progress-mastery-bar" aria-hidden="true" title="Known moves">
            <span className="progress-mastery-known" style={{ width: `${share(known)}%` }} />
            <span className="progress-mastery-learning" style={{ width: `${share(learning)}%` }} />
          </span>
          {parts?.punish != null && (
            <span className="progress-mastery-bar progress-mastery-bar--sub" aria-hidden="true" title="Punishes Known">
              <span className="progress-mastery-punish" style={{ width: `${100 * parts.punish}%` }} />
            </span>
          )}
          {parts?.games != null && (
            <span className="progress-mastery-bar progress-mastery-bar--sub" aria-hidden="true" title="Out-of-book accuracy">
              <span className="progress-mastery-games" style={{ width: `${100 * parts.games}%` }} />
            </span>
          )}
        </span>
        <span className="progress-mastery-stats">
          {ready !== null && (
            <span className="progress-ready" data-testid="progress-ready">
              Ready {ready}
            </span>
          )}
          <span className="progress-known" data-testid="progress-known">
            Known {known} of {total}
          </span>
          <span data-testid="progress-learning">Learning {learning}</span>
          {punish.total > 0 && (
            <span data-testid="progress-punish">
              Punish {punish.known} of {punish.total}
            </span>
          )}
          {parts?.games != null && <span data-testid="progress-games-accuracy">Games {Math.round(100 * parts.games)}%</span>}
        </span>
      </div>
    </li>
  )
}
