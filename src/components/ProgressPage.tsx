import { useRef, useState } from 'react'
import { BANDS, OPENINGS } from '../openings'
import type { BandConfig, BandId, OpeningConfig, Side } from '../openings'
import {
  GOALS,
  dayExtras,
  dueTotal,
  hasPractised,
  isFullDay,
  isStarted,
  mastery,
  punishMastery,
  stateCounts,
  streak,
  todayTally,
} from '../progress/progress'
import type { Goal, Progress } from '../progress/progress'
import { readiness, readinessParts } from '../progress/readiness'
import { learnHash } from '../route'
import { SiteHeader } from './SiteHeader'

interface ProgressPageProps {
  progress: Progress
  /** False when progress can't be saved in this browser (it lives in memory until the tab closes). */
  persisted: boolean
  /** Your level: listed first among each opening's started levels. */
  level: BandId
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
 * then each opening you've practised, grouped by side, with its mastery at each level you started there (your
 * level first), due count and a Practise link (no level: it opens at yours); Reset progress at the end. Until
 * you've practised anything, only the empty state.
 */
export function ProgressPage({ progress, persisted, level, onGoalChange, onReset }: ProgressPageProps) {
  const [now] = useState(Date.now) // fixed per visit: the page remounts on every route change
  const confirmRef = useRef<HTMLDialogElement>(null)
  const groups = SIDES.map(({ side, label }) => ({
    side,
    label,
    openings: OPENINGS.filter((o) => o.learner === side && BANDS.some((b) => isStarted(progress, o.id, b.id))),
  })).filter((g) => g.openings.length > 0)

  return (
    <div className="simple-page" data-testid="progress-page">
      <SiteHeader current="progress" />
      <main className="simple-page-body progress-body">
        <h1>Progress</h1>
        {!persisted && (
          <p className="progress-notice" role="status" data-testid="progress-storage-notice">
            Progress can’t be saved in this browser (a private window or blocked site data), so it only lasts until
            you close this tab.
          </p>
        )}
        <div className="progress-dashboard progress-dashboard--one">
          <div className="progress-col">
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
                        <OpeningProgress key={opening.id} opening={opening} progress={progress} level={level} now={now} />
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
          </div>
        </div>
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
      className="progress-today progress-card"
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
        <li data-testid="today-full" data-done={full} className="progress-extra-full">
          {full ? 'Full day' : 'Goal, a punish and a game make a full day'}
        </li>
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
  level: BandId
  now: number
}

/** The levels you started an opening at, `level` first, then the rest lowest first. */
function startedLevels(progress: Progress, openingId: string, level: BandId): BandConfig[] {
  const started = BANDS.filter((b) => isStarted(progress, openingId, b.id))
  return [...started.filter((b) => b.id === level), ...started.filter((b) => b.id !== level)]
}

/** One practised opening: mastery at each level started as a small bar (Known, then Learning), its due count, Practise. */
function OpeningProgress({ opening, progress, level, now }: OpeningProgressProps) {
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
        <a href={learnHash(opening.id, undefined, 'practice')} className="btn-secondary progress-practice" data-testid="progress-practice">
          Practise
        </a>
      </div>
      <ul className="progress-levels">
        {startedLevels(progress, opening.id, level).map((band) => {
          const { known, total } = mastery(progress, opening.id, band.id)
          const { learning } = stateCounts(progress, opening.id, band.id)
          const punish = punishMastery(progress, opening.id, band.id)
          const parts = readinessParts(progress, opening.id, band.id)
          const ready = readiness(progress, opening.id, band.id)
          const share = (n: number) => (total === 0 ? 0 : (100 * n) / total)
          return (
            <li
              key={band.id}
              className="progress-level"
              data-testid="progress-level"
              data-opening={opening.id}
              data-band={band.id}
            >
              <span className="progress-level-band" data-testid="progress-band">
                {band.label}
              </span>
              <span className="progress-level-bars">
                <span className="progress-level-bar" aria-hidden="true" title="Known moves">
                  <span className="progress-level-known" style={{ width: `${share(known)}%` }} />
                  <span className="progress-level-learning" style={{ width: `${share(learning)}%` }} />
                </span>
                {parts?.punish != null && (
                  <span className="progress-level-bar progress-level-bar--sub" aria-hidden="true" title="Punishes Known">
                    <span className="progress-level-punish" style={{ width: `${100 * parts.punish}%` }} />
                  </span>
                )}
                {parts?.games != null && (
                  <span className="progress-level-bar progress-level-bar--sub" aria-hidden="true" title="Out-of-book accuracy">
                    <span className="progress-level-games" style={{ width: `${100 * parts.games}%` }} />
                  </span>
                )}
              </span>
              <span className="progress-level-stats">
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
            </li>
          )
        })}
      </ul>
    </li>
  )
}
