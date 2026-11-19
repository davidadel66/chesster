import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { FOLD_WAIT_MS, foldDue, newerRows } from '../analysis/aggregate'
import { workList } from '../analysis/queue'
import type { AnalysisRow } from '../analysis/queue'
import { loadAnalysisRows } from '../account/analysis'
import type { AnalysisQueue } from '../account/analysisQueue'
import { PLATFORM_LABEL, syncNow, useConnections } from '../account/connections'
import type { Connection } from '../account/connections'
import { loadAccountGames } from '../account/games'
import { useSession } from '../account/session'
import type { Session } from '../account/session'
import { syncedText, visitFailure } from '../account/synced'
import type { VisitSync } from '../account/visitSync'
import { gamesView } from '../games/view'
import type { GameSummary } from '../progress/progress'
import { GamesAnalysis } from './GamesAnalysis'
import { SiteHeader } from './SiteHeader'

interface GamesPageProps {
  /** The filters' query from the hash (`#/games?range=1y…`). */
  query: string
  /** The sync on visit (Root): "Syncing…" while it runs; the page reads again when it finishes. */
  visitSync: VisitSync
  /** The analysis queue (Root): its new rows fold into the page; its progress shows while games wait. */
  analysis: AnalysisQueue
}

/**
 * `#/games` (profiles spec, ticket 03; game-analysis 04): one state block (accounts off, signed out, loading, a
 * failed load, no site connected, no games yet, or the connection status with Refresh), then the stage-first
 * analysis of the account's games (synced by the server; bot games aren't on the page). Keyed by the account, so
 * signing out (or in as someone else) starts the page over and the last account's games leave the screen.
 */
export function GamesPage({ query, visitSync, analysis }: GamesPageProps) {
  const session = useSession()
  const userId = session.status === 'in' ? session.user.id : null
  return <GamesPageBody key={userId ?? session.status} session={session.status} userId={userId} query={query} visitSync={visitSync} analysis={analysis} />
}

type Games = Record<string, GameSummary>
type Rows = Record<string, AnalysisRow>
type AccountGames = { status: 'loading' | 'done'; games: Games; rows: Rows } | { status: 'error'; message: string; games: Games; rows: Rows }

function GamesPageBody({
  session,
  userId,
  query,
  visitSync,
  analysis,
}: {
  session: Session['status']
  userId: string | null
  query: string
  visitSync: VisitSync
  analysis: AnalysisQueue
}) {
  const { load: connectionsLoad, connections, loading: loadingConnections, reload: reloadConnections } = useConnections(userId, visitSync.version)
  const [account, setAccount] = useState<AccountGames>({ status: userId === null ? 'done' : 'loading', games: {}, rows: {} })
  const [refreshing, setRefreshing] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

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
    // A failed read of the analyses doesn't fail the games: the page keeps the rows it had (and the queue's).
    Promise.all([loadAccountGames(userId), loadAnalysisRows(userId).catch(() => null)]).then(
      ([games, rows]) => {
        if (latest.current === ticket) setAccount((a) => ({ status: 'done', games, rows: rows ?? a.rows }))
      },
      (e: unknown) => {
        if (latest.current !== ticket) return
        const message = e instanceof Error ? e.message : String(e)
        setAccount((a) => (a.status === 'done' ? a : { status: 'error', message, games: a.games, rows: a.rows }))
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
    setAccount((a) => ({ status: 'loading', games: a.games, rows: a.rows }))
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

  // The page's rows: the ones it read and the queue's, the newer of each, the queue's folded in a few at a time;
  // the count is live.
  const folded = useFoldedRows(analysis, Object.keys(account.rows).length)
  const rows = useMemo(() => newerRows(account.rows, folded), [account.rows, folded])
  const count = useMemo(() => workList(account.games, newerRows(account.rows, analysis.rows)), [account.games, account.rows, analysis.rows])
  const { state, analysis: withAnalysis } = gamesView({
    session,
    connections: connectionsLoad.status === 'error' ? 'error' : loadingConnections ? 'loading' : connections.length,
    accountGames: account.status,
    games: Object.values(account.games).filter((g) => g.source !== 'bot').length,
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
        <h1>My Games</h1>
        {state === 'off' && (
          <StateBlock testId="games-accounts-off" title="Connect Lichess or Chess.com to see your games here.">
            <p>Accounts aren’t set up on this deployment.</p>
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
          </section>
        )}
        {withAnalysis && (
          <GamesAnalysis games={account.games} rows={rows} progress={{ status: analysis.status, pace: analysis.pace, done: count.done, total: count.total, onRetry: analysis.retry }} query={query} />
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

/**
 * The queue's rows as the page shows them (game-analysis spec "A few games at a time"): the first ones at once,
 * then each new batch once 3 rows wait, the first has waited 10 s, or the queue has stopped, so charts don't jitter.
 */
function useFoldedRows(queue: AnalysisQueue, read: number): Rows {
  const [shown, setShown] = useState<Rows>(queue.rows)
  const waitingSince = useRef<number | null>(null)
  const live = queue.rows
  const running = queue.status === 'running'
  // Not a state reset (CLAUDE.md's "keys, never syncing in useEffect"): a deliberate delay buffer, the shown rows
  // lagging the queue's on a timer, which only an effect can hold.
  useEffect(() => {
    const waiting = Object.keys(live).filter((id) => live[id] !== shown[id]).length
    if (waiting === 0) {
      waitingSince.current = null
      return
    }
    waitingSince.current ??= Date.now()
    const waitedMs = Date.now() - waitingSince.current
    if (foldDue({ waiting, shown: read + Object.keys(shown).length, running, waitedMs })) {
      waitingSince.current = null
      setShown(live)
      return
    }
    const timer = setTimeout(() => {
      waitingSince.current = null
      setShown(live)
    }, FOLD_WAIT_MS - waitedMs)
    return () => clearTimeout(timer)
  }, [live, shown, running, read])
  return shown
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
