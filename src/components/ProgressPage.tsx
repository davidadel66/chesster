import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { loadOpening } from '../data/registry'
import { ChesscomError, chesscomErrorText } from '../games/chesscom'
import { importFrom } from '../games/import'
import { LichessError, lichessErrorText } from '../games/lichess'
import { gamesWithIds, openingReport } from '../games/report'
import type { Hotspot, OpeningReport } from '../games/report'
import { GameReview } from './GameReview'
import { BANDS, OPENINGS } from '../openings'
import type { OpeningConfig, Side } from '../openings'
import {
  GOALS,
  dayExtras,
  dueTotal,
  hasPractised,
  isFullDay,
  isStarted,
  mastery,
  newestImportedAt,
  punishMastery,
  stateCounts,
  streak,
  todayTally,
} from '../progress/progress'
import type { GameSummary, Goal, ImportSource, Progress } from '../progress/progress'
import { readiness, readinessParts } from '../progress/readiness'
import { moveLabel } from '../tree/format'
import { learnHash } from '../route'

interface ProgressPageProps {
  progress: Progress
  /** False when progress can't be saved in this browser (it lives in memory until the tab closes). */
  persisted: boolean
  /** The goal picker: a new daily goal, saved in the record. */
  onGoalChange: (goal: Goal) => void
  /** Reset progress, once confirmed: the record is cleared and saved. */
  onReset: () => void
  /** Games imported from an account for `username`, matched against your openings (gamification 02, 06). */
  onGamesImported: (source: ImportSource, username: string, games: Record<string, GameSummary>) => void
  /** "Forget my … games": that account and every game imported from it go. */
  onForgetAccount: (source: ImportSource) => void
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
export function ProgressPage({
  progress,
  persisted,
  onGoalChange,
  onReset,
  onGamesImported,
  onForgetAccount,
}: ProgressPageProps) {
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
        <div className="progress-dashboard">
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
          <div className="progress-col">
            <YourGames progress={progress} onGamesImported={onGamesImported} onForgetAccount={onForgetAccount} />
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
              data-started={started}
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
                  {started ? `Known ${known} of ${total}` : 'Not started'}
                </span>
                {started && <span data-testid="progress-learning">Learning {learning}</span>}
                {started && punish.total > 0 && (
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

interface YourGamesProps {
  progress: Progress
  onGamesImported: (source: ImportSource, username: string, games: Record<string, GameSummary>) => void
  onForgetAccount: (source: ImportSource) => void
}

type ImportStatus =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'done'; fetched: number; matched: number }
  | { kind: 'error'; text: string }

const SOURCES: { source: ImportSource; label: string }[] = [
  { source: 'lichess', label: 'Lichess' },
  { source: 'chesscom', label: 'Chess.com' },
]
const sourceLabel = (source: ImportSource) => SOURCES.find((s) => s.source === source)?.label ?? source

/**
 * Your games (gamification spec "Your games", ticket 06): a Lichess / Chess.com switch and a username,
 * Import games and Forget my games per account, then one report per opening with games: results,
 * book-adherence, depth, your hotspots (with a link into the study app on that line) and the moves your
 * games needed that you haven't practised.
 */
function YourGames({ progress, onGamesImported, onForgetAccount }: YourGamesProps) {
  const [review, setReview] = useState<{ opening: OpeningConfig; hotspot: Hotspot } | null>(null)
  const [source, setSource] = useState<ImportSource>(() => (progress.lichess === null && progress.chesscom !== null ? 'chesscom' : 'lichess'))
  const [names, setNames] = useState<Record<ImportSource, string>>({
    lichess: progress.lichess?.username ?? '',
    chesscom: progress.chesscom?.username ?? '',
  })
  const [status, setStatus] = useState<ImportStatus>({ kind: 'idle' })
  const username = names[source]
  const name = username.trim()
  const account = progress[source]
  const reports = OPENINGS.map((opening) => ({ opening, report: openingReport(progress, opening.id, opening.learner) })).filter(
    ({ report }) => report.games > 0,
  )

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (name === '' || status.kind === 'loading') return
    setStatus({ kind: 'loading' })
    // Lichess: the same account imports only what's newer than its newest game; a new account imports afresh.
    // Chess.com: the newest months, skipping the games already stored.
    const sameAccount = account?.username.toLowerCase() === name.toLowerCase()
    const known = new Set(Object.keys(progress.games))
    try {
      const result = await importFrom(
        source,
        name,
        { lichessSince: sameAccount ? newestImportedAt(progress) : null, knownIds: known },
        (id) => loadOpening(id).then((d) => d.tree),
      )
      onGamesImported(source, name, result.games)
      setStatus({ kind: 'done', fetched: result.fetched, matched: result.matched })
    } catch (err) {
      let text = `${sourceLabel(source)} didn’t answer, try again in a minute`
      if (err instanceof LichessError) text = lichessErrorText(err.kind, name)
      else if (err instanceof ChesscomError) text = chesscomErrorText(err.kind, name)
      setStatus({ kind: 'error', text })
    }
  }

  let statusText = ''
  if (status.kind === 'loading') statusText = 'Importing…'
  else if (status.kind === 'error') statusText = status.text
  else if (status.kind === 'done') {
    statusText =
      status.fetched === 0
        ? 'No new games since your last import'
        : `Imported ${status.fetched} ${status.fetched === 1 ? 'game' : 'games'}, ${status.matched} in your openings`
  }

  return (
    <section className="progress-games" data-testid="progress-games" aria-labelledby="progress-games-title">
      <h2 id="progress-games-title" className="progress-group-title">
        Your games
      </h2>
      <p className="progress-games-intro">
        Give the app your Lichess or Chess.com username and it reads your recent rated games to show where you leave
        book, what your opponents play, and how you score from each opening. Nothing leaves your browser.
      </p>
      <div className="button-group progress-games-source" role="group" aria-label="Where your games are">
        {SOURCES.map((s) => (
          <button
            key={s.source}
            type="button"
            data-testid={`games-source-${s.source}`}
            aria-pressed={s.source === source}
            onClick={() => {
              if (s.source !== source) {
                setSource(s.source)
                setStatus({ kind: 'idle' })
              }
            }}
          >
            {s.label}
          </button>
        ))}
      </div>
      <form className="progress-games-form" onSubmit={submit}>
        <label className="visually-hidden" htmlFor="lichess-username">
          {sourceLabel(source)} username
        </label>
        <input
          id="lichess-username"
          data-testid="lichess-username"
          type="text"
          autoComplete="off"
          spellCheck={false}
          placeholder={`${sourceLabel(source)} username`}
          value={username}
          onChange={(e) => setNames((n) => ({ ...n, [source]: e.target.value }))}
        />
        <button type="submit" className="btn-primary" data-testid="lichess-import" disabled={name === '' || status.kind === 'loading'}>
          Import games
        </button>
        {account !== null && (
          <button
            type="button"
            className="btn-secondary"
            data-testid="lichess-forget"
            onClick={() => {
              onForgetAccount(source)
              setStatus({ kind: 'idle' })
            }}
          >
            Forget my {sourceLabel(source)} games
          </button>
        )}
      </form>
      <p className="progress-games-status" role="status" data-testid="lichess-status" data-kind={status.kind}>
        {statusText}
      </p>
      {reports.length > 0 && (
        <ul className="progress-games-list">
          {reports.map(({ opening, report }) => (
            <GamesReport key={opening.id} opening={opening} report={report} onReview={(hotspot) => setReview({ opening, hotspot })} />
          ))}
        </ul>
      )}
      {review && (
        <GameReview
          key={`${review.opening.id}:${review.hotspot.key}`}
          opening={review.opening}
          hotspot={review.hotspot}
          games={gamesWithIds(progress, review.opening.id, review.opening.learner).filter((g) => review.hotspot.gameIds.includes(g.id))}
          onClose={() => setReview(null)}
        />
      )}
    </section>
  )
}

const pct = (x: number) => `${Math.round(100 * x)}%`
const SIDE_LABEL: Record<Side, string> = { white: 'White', black: 'Black' }

/** One opening's report: the four numbers, the hotspots and the unpractised moves. */
function GamesReport({ opening, report, onReview }: { opening: OpeningConfig; report: OpeningReport; onReview: (h: Hotspot) => void }) {
  const moves = report.avgDepth / 2
  return (
    <li className="progress-card progress-games-report" data-testid="games-report" data-opening={opening.id}>
      <div className="progress-opening-head">
        <span className="progress-opening-name">
          {opening.name} as {SIDE_LABEL[opening.learner]}
        </span>
        <span className="progress-games-count" data-testid="games-count">
          {report.games} {report.games === 1 ? 'game' : 'games'}
        </span>
      </div>
      <dl className="progress-games-stats">
        <div>
          <dt>Score</dt>
          <dd data-testid="games-score">{pct(report.score)}</dd>
        </div>
        <div>
          <dt>Stayed in book</dt>
          <dd data-testid="games-adherence">{pct(report.adherence)}</dd>
        </div>
        <div>
          <dt>Book depth</dt>
          <dd data-testid="games-depth">{moves.toFixed(1)} moves</dd>
        </div>
        <div>
          <dt>Opponents off-tree</dt>
          <dd data-testid="games-off-tree">{pct(report.offTree)}</dd>
        </div>
      </dl>
      {report.hotspots.length > 0 && (
        <div className="progress-games-block">
          <h3>Where you leave book</h3>
          <ul className="progress-hotspots">
            {report.hotspots.map((h) => (
              <HotspotRow key={h.key} opening={opening} hotspot={h} onReview={() => onReview(h)} />
            ))}
          </ul>
        </div>
      )}
      {report.unpractised.length > 0 && (
        <div className="progress-games-block">
          <h3>Moves these games needed that you haven’t practised</h3>
          <p className="progress-unpractised" data-testid="games-unpractised">
            {report.unpractised.map((u) => `${u.label} (${u.count})`).join(' · ')}
          </p>
        </div>
      )}
    </li>
  )
}

function HotspotRow({ opening, hotspot, onReview }: { opening: OpeningConfig; hotspot: Hotspot; onReview: () => void }) {
  const at = hotspot.nodeId === null ? undefined : { node: hotspot.nodeId, band: hotspot.bandId }
  return (
    <li className="progress-hotspot" data-testid="games-hotspot" data-count={hotspot.count}>
      <span>
        Instead of <strong>{moveLabel(hotspot.atPly, hotspot.taughtSan)}</strong> you played {hotspot.playedSans.join(', ')} ·{' '}
        {hotspot.count} {hotspot.count === 1 ? 'game' : 'games'}
      </span>
      <span className="progress-hotspot-actions">
        <button type="button" className="btn-secondary progress-practice" data-testid="hotspot-review" onClick={onReview}>
          Show game
        </button>
        <a href={learnHash(opening.id, at)} className="btn-secondary progress-practice" data-testid="hotspot-practise">
          Practise
        </a>
      </span>
    </li>
  )
}
