import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { AnalysisQueue } from '../account/analysisQueue'
import { PLATFORM_LABEL, syncNow, useConnections } from '../account/connections'
import type { Connection } from '../account/connections'
import { loadAccountGames } from '../account/games'
import { useSession } from '../account/session'
import type { Session } from '../account/session'
import { syncedText, visitFailure } from '../account/synced'
import type { VisitSync } from '../account/visitSync'
import type { GameEntry } from '../games/dashboard'
import type { ReviewFocus } from '../games/review'
import { gamesView } from '../games/view'
import type { OpeningConfig } from '../openings'
import type { GameSummary, Progress } from '../progress/progress'
import { GameReview } from './GameReview'
import { GamesDashboard } from './GamesDashboard'
import { SiteHeader } from './SiteHeader'

interface GamesPageProps {
  /** The browser's record: its bot games show even signed out; signed in they join the account's games. */
  progress: Progress
  /** The sync on visit (Root): "Syncing…" while it runs; the page reads again when it finishes. */
  visitSync: VisitSync
  /** The analysis queue (Root): "Analysed N of M" while games wait. */
  analysis: AnalysisQueue
}

/**
 * `#/games` (profiles spec, ticket 03): one state block (accounts off, signed out, loading, a failed load, no
 * site connected, no games yet, or the connection status with Refresh), then the report over your games (the
 * account's, synced by the server, plus this browser's bot games). Keyed by the account, so signing out (or in
 * as someone else) starts the page over and the last account's games leave the screen.
 */
export function GamesPage({ progress, visitSync, analysis }: GamesPageProps) {
  const session = useSession()
  const userId = session.status === 'in' ? session.user.id : null
  return <GamesPageBody key={userId ?? session.status} session={session.status} userId={userId} progress={progress} visitSync={visitSync} analysis={analysis} />
}

type AccountGames = { status: 'loading' | 'done'; games: Record<string, GameSummary> } | { status: 'error'; message: string; games: Record<string, GameSummary> }

function GamesPageBody({
  session,
  userId,
  progress,
  visitSync,
  analysis,
}: {
  session: Session['status']
  userId: string | null
  progress: Progress
  visitSync: VisitSync
  analysis: AnalysisQueue
}) {
  const { load: connectionsLoad, connections, loading: loadingConnections, reload: reloadConnections } = useConnections(userId, visitSync.version)
  const [account, setAccount] = useState<AccountGames>({ status: userId === null ? 'done' : 'loading', games: {} })
  const [refreshing, setRefreshing] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [review, setReview] = useState<{ opening: OpeningConfig; focus: ReviewFocus; games: GameEntry[] } | null>(null)

  // Only the latest load lands (a Retry or a Refresh can overlap the one before); the returned cancel drops
  // whatever load is still open (the page's effect calls it on unmount). A reload that fails after games
  // have landed keeps them on screen and says so; a first load that fails is the error state.
  const latest = useRef(0)
  const loadGames = useCallback((): (() => void) => {
    const ticket = ++latest.current
    const cancel = () => {
      latest.current++
    }
    if (userId === null) return cancel
    loadAccountGames(userId).then(
      (games) => {
        if (latest.current === ticket) setAccount({ status: 'done', games })
      },
      (e: unknown) => {
        if (latest.current !== ticket) return
        const message = e instanceof Error ? e.message : String(e)
        setAccount((a) => (a.status === 'done' ? a : { status: 'error', message, games: a.games }))
        setNotice(`Your games didn’t reload: ${message}`)
      },
    )
    return cancel
  }, [userId])
  // Read on open, and again when the sync on visit has fetched (its version moves).
  useEffect(() => loadGames(), [loadGames, visitSync.version])
  const retry = () => {
    setNotice(null)
    if (connectionsLoad.status === 'error') reloadConnections()
    if (account.status === 'done') return
    setAccount((a) => ({ status: 'loading', games: a.games }))
    loadGames()
  }

  const syncing = refreshing || visitSync.status === 'syncing'
  const refresh = useCallback(async () => {
    if (userId === null || syncing) return
    setRefreshing(true)
    setNotice(null)
    try {
      const result = await syncNow()
      setNotice(result.skipped ? 'Synced less than a minute ago.' : result.added === 0 ? 'No new games.' : `${result.added} new ${result.added === 1 ? 'game' : 'games'}.`)
      reloadConnections()
      loadGames()
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'The sync failed.')
    }
    setRefreshing(false)
  }, [userId, syncing, reloadConnections, loadGames])
  // A failed sync on visit shows beside Refresh until a later sync (a Refresh) lands.
  const shownNotice = notice ?? visitFailure(visitSync, connections.map((c) => c.last_synced_at))

  const games = { ...progress.games, ...account.games }
  const view: Progress = { ...progress, games }
  const { state, dashboard } = gamesView({
    session,
    connections: connectionsLoad.status === 'error' ? 'error' : loadingConnections ? 'loading' : connections.length,
    accountGames: account.status,
    games: Object.keys(games).length,
  })
  const refreshRow = (
    <div className="games-status-actions">
      <button type="button" className="btn-secondary" data-testid="games-refresh" disabled={syncing} onClick={() => void refresh()}>
        {syncing ? 'Syncing…' : 'Refresh'}
      </button>
      {shownNotice && (
        <span className="games-status-notice" role="status" data-testid="games-notice">
          {shownNotice}
        </span>
      )}
    </div>
  )

  return (
    <div className="simple-page" data-testid="games-page">
      <SiteHeader current="games" />
      <main className="simple-page-body games-body">
        <h1>Games</h1>
        {state === 'off' && (
          <StateBlock testId="games-accounts-off" title="Connect Lichess or Chess.com to see your games here.">
            <p>Accounts aren’t set up on this deployment. Bot games you play here still show below.</p>
          </StateBlock>
        )}
        {state === 'out' && (
          <StateBlock testId="games-signed-out" title="Connect Lichess or Chess.com to see your games here.">
            <p>That needs an account: your games are synced to it whenever you visit, and once a day besides.</p>
            <a href="#/profile" className="btn-primary" data-testid="games-signin">
              Sign in
            </a>
          </StateBlock>
        )}
        {state === 'loading' && <StateBlock testId="games-loading" title="Loading your games…" busy />}
        {state === 'error' && (
          <StateBlock testId="games-error" title="Your games didn’t load.">
            <p className="games-state-detail">{connectionsLoad.status === 'error' ? connectionsLoad.message : account.status === 'error' ? account.message : ''}</p>
            <button type="button" className="btn-primary" data-testid="games-retry" onClick={retry}>
              Retry
            </button>
          </StateBlock>
        )}
        {state === 'no-site' && (
          <StateBlock testId="games-no-site" title="No site connected yet.">
            <p>Connect Lichess or Chess.com on your profile, and your rated blitz, rapid and classical games in your openings show here.</p>
            <a href="#/profile" className="btn-primary" data-testid="games-connect">
              Connect a site
            </a>
          </StateBlock>
        )}
        {state === 'empty' && (
          <StateBlock testId="games-empty" title="No games yet.">
            <p>Your rated blitz, rapid and classical games in your openings show here once they’re synced.</p>
            <StatusList connections={connections} />
            {refreshRow}
          </StateBlock>
        )}
        {state === 'populated' && (
          <section className="games-card games-status" data-testid="games-status" data-games-state="" aria-label="Connected sites">
            <StatusList connections={connections} />
            {refreshRow}
            <AnalysisCount analysis={analysis} />
          </section>
        )}
        {dashboard && <GamesDashboard progress={view} onReview={(opening, focus, entries) => setReview({ opening, focus, games: entries })} />}
        {review && (
          <GameReview
            key={`${review.opening.id}:${review.focus.nodeId}:${review.focus.atPly}:${review.games.map((g) => g.id).join(',')}`}
            opening={review.opening}
            hotspot={review.focus}
            games={review.games}
            onClose={() => setReview(null)}
          />
        )}
      </main>
    </div>
  )
}

/** The page's one state: a title, a line or two and its one action. */
function StateBlock({ testId, title, busy, children }: { testId: string; title: string; busy?: boolean; children?: ReactNode }) {
  return (
    <section className="games-card games-state" data-testid={testId} data-games-state="" aria-busy={busy || undefined}>
      <p className="games-state-title" role={busy ? 'status' : undefined}>
        {title}
      </p>
      {children}
    </section>
  )
}

/** "Analysed N of M" while games wait for the engine; nothing once all are; the engine's absence, said once. */
function AnalysisCount({ analysis }: { analysis: AnalysisQueue }) {
  const text =
    analysis.status === 'unavailable'
      ? 'Analysis isn’t available in this browser'
      : analysis.total > analysis.done
        ? `Analysed ${analysis.done} of ${analysis.total}`
        : null
  if (text === null) return null
  return (
    <p className="games-analysis" role="status" data-testid="games-analysis">
      {text}
    </p>
  )
}

function StatusList({ connections }: { connections: Connection[] }) {
  return (
    <ul className="games-status-list">
      {connections.map((c) => (
        <li key={c.platform} data-testid={`status-${c.platform}`} data-error={c.last_error !== null}>
          <span className="games-status-name">{PLATFORM_LABEL[c.platform]}</span>
          <span className="games-status-user">{c.username}</span>
          <span className="games-status-when">{syncedText(c)}</span>
        </li>
      ))}
    </ul>
  )
}
