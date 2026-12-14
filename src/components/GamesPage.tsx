import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { FOLD_WAIT_MS, foldDue } from '../analysis/aggregate'
import { workList } from '../analysis/queue'
import type { AnalysisRow } from '../analysis/queue'
import { valueOr } from '../account/accountData'
import type { AccountStore } from '../account/accountData'
import type { AnalysisQueue } from '../account/analysisQueue'
import { PLATFORM_LABEL, syncNow } from '../account/connections'
import type { Connection } from '../account/connections'
import { useNow } from '../account/now'
import { accountProblem } from '../account/problems'
import { useSession } from '../account/session'
import type { Session } from '../account/session'
import { syncedText, visitFailure } from '../account/synced'
import { syncingText } from '../account/syncLoop'
import type { VisitSync } from '../account/visitSync'
import { gamesView } from '../games/view'
import type { GameSummary } from '../progress/progress'
import { GamesAnalysis } from './GamesAnalysis'
import { SiteHeader } from './SiteHeader'

interface GamesPageProps {
  /** The filters' query from the hash (`#/games?range=1y…`). */
  query: string
  /** The account's connections, games and analysis rows (Root's one copy): the page reads nothing itself. */
  account: AccountStore
  /** The sync on visit (Root): "Syncing…" while it runs ("Syncing · Oct 2026" while a first sync's months come). */
  visitSync: VisitSync
  /** The analysis queue (Root): its progress shows while games wait (its rows are the store's). */
  analysis: AnalysisQueue
}

/**
 * `#/games` (profiles spec, ticket 03; game-analysis 04): one state block (accounts off, signed out, loading, a
 * failed load, no site connected, no games yet, or the connection status with Refresh), then the stage-first
 * analysis of the account's games (synced by the server; bot games aren't on the page). The games show as soon as
 * the connections and the games are read; the analysis rows fill in when they land (fast-sync 02). Keyed by the
 * account, so signing out (or in as someone else) starts the page over.
 */
export function GamesPage({ query, account, visitSync, analysis }: GamesPageProps) {
  const session = useSession()
  const userId = session.status === 'in' ? session.user.id : null
  return <GamesPageBody key={userId ?? session.status} session={session.status} userId={userId} query={query} account={account} visitSync={visitSync} analysis={analysis} />
}

type Games = Record<string, GameSummary>
type Rows = Record<string, AnalysisRow>
const NO_SITES: Connection[] = []
const NO_GAMES: Games = {}
const NO_ROWS: Rows = {}

function GamesPageBody({ session, userId, query, account, visitSync, analysis }: GamesPageProps & { session: Session['status']; userId: string | null }) {
  const { connections: connectionsLoad, games: gamesLoad, analysis: rowsLoad, applySync, reload } = account
  const connections = valueOr(connectionsLoad, NO_SITES)
  const games = valueOr(gamesLoad, NO_GAMES)
  // A failed read of the analyses doesn't fail the games: they show without analysis, and the queue reads as failed, with its Retry.
  const liveRows = valueOr(rowsLoad, NO_ROWS)
  const [refreshing, setRefreshing] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const retry = () => {
    setNotice(null)
    if (connectionsLoad.status === 'error') reload('connections')
    if (gamesLoad.status === 'error') reload('games')
    if (rowsLoad.status === 'error') reload('analysis')
  }

  // A failed read says it in short text (ui-ux 04): "Accounts are offline right now" when no answer came, else
  // nothing beyond the title; never the raw error.
  const failedRead = connectionsLoad.status === 'error' ? connectionsLoad.message : gamesLoad.status === 'error' ? gamesLoad.message : null
  const loadProblem = accountProblem('load', failedRead === null ? null : { message: failedRead })

  const syncing = refreshing || visitSync.status === 'syncing'
  const refresh = useCallback(async () => {
    if (userId === null || syncing) return
    setRefreshing(true)
    setNotice(null)
    try {
      const result = await syncNow(applySync)
      setNotice(result.skipped ? null : result.added === 0 ? 'No new games.' : `${result.added} new ${result.added === 1 ? 'game' : 'games'}.`)
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'The sync failed.')
      reload('games') // no answer: the sync may have stored games before it failed
    }
    setRefreshing(false)
  }, [userId, syncing, applySync, reload])
  // A reload that failed after games had landed keeps them on screen and says so; a failed sync on visit shows
  // beside Refresh until a later sync (a Refresh) lands.
  // Its error in short text, as a failed load's.
  const reloadProblem = account.gamesReloadError === null ? undefined : accountProblem('load', { message: account.gamesReloadError })
  const reloadNotice = reloadProblem === undefined ? null : reloadProblem === null ? 'Your games didn’t reload' : `Your games didn’t reload · ${reloadProblem}`
  const shownNotice = reloadNotice ?? notice ?? visitFailure(visitSync, connections.map((c) => c.last_synced_at))

  // The page's rows: the store's (the ones read, then each the queue writes), folded in a few at a time; the count
  // is live. Until the store's rows have landed there are none to show, and no count.
  const rows = useFoldedRows(liveRows, analysis.status === 'running')
  const count = useMemo(() => workList(games, liveRows), [games, liveRows])
  const { state, analysis: withAnalysis } = gamesView({
    session,
    connections: connectionsLoad.status === 'done' ? connections.length : connectionsLoad.status,
    accountGames: gamesLoad.status,
    games: Object.values(games).filter((g) => g.source !== 'bot').length,
  })
  const refreshRow = (
    <div className="games-status-actions">
      <button type="button" className="btn-secondary" data-testid="games-refresh" disabled={syncing} onClick={() => void refresh()}>
        {syncing ? syncingText(connections.find((c) => c.next !== undefined)?.next) : 'Refresh'}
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
            <p>That needs an account: your games are synced to it whenever you visit.</p>
            <a href="#/profile" className="btn-primary" data-testid="games-signin">
              Sign in
            </a>
          </StateBlock>
        )}
        {state === 'loading' && <StateBlock testId="games-loading" title="Loading your games…" busy />}
        {state === 'error' && (
          <StateBlock testId="games-error" title="Your games didn’t load.">
            {loadProblem !== null && (
              <p className="games-state-detail" data-testid="games-error-detail">
                {loadProblem}
              </p>
            )}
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
          <GamesAnalysis
            games={games}
            rows={rowsLoad.status === 'loading' ? null : rows}
            progress={{ status: analysis.status, pace: analysis.pace, done: count.done, total: count.total, onRetry: analysis.retry }}
            query={query}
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

/**
 * The store's rows as the page shows them (game-analysis spec "A few games at a time"): the first ones at once,
 * then each new batch once 3 rows wait, the first has waited 10 s, or the queue has stopped, so charts don't
 * jitter. Rows that left the store (their games went) leave the page at once.
 */
function useFoldedRows(live: Rows, running: boolean): Rows {
  const [shown, setShown] = useState<Rows>(live)
  const waitingSince = useRef<number | null>(null)
  // Not a state reset (CLAUDE.md's "keys, never syncing in useEffect"): a deliberate delay buffer, the shown rows
  // lagging the store's on a timer, which only an effect can hold.
  useEffect(() => {
    const waiting = Object.keys(live).filter((id) => live[id] !== shown[id]).length
    if (waiting === 0) {
      waitingSince.current = null
      return
    }
    waitingSince.current ??= Date.now()
    const waitedMs = Date.now() - waitingSince.current
    if (foldDue({ waiting, shown: Object.keys(shown).filter((id) => id in live).length, running, waitedMs })) {
      waitingSince.current = null
      setShown(live)
      return
    }
    const timer = setTimeout(() => {
      waitingSince.current = null
      setShown(live)
    }, FOLD_WAIT_MS - waitedMs)
    return () => clearTimeout(timer)
  }, [live, shown, running])
  return useMemo(() => (Object.keys(shown).every((id) => id in live) ? shown : Object.fromEntries(Object.entries(shown).filter(([id]) => id in live))), [shown, live])
}

function StatusList({ connections }: { connections: Connection[] }) {
  const now = useNow() // "synced 3 min ago" keeps counting while the page is open
  return (
    <ul className="games-status-list">
      {connections.map((c) => (
        <li key={c.platform} data-testid={`status-${c.platform}`} data-error={c.last_error !== null}>
          <span className="games-status-name">{PLATFORM_LABEL[c.platform]}</span>
          <span className="games-status-user">{c.username}</span>
          <span className="games-status-when">{syncedText(c, now)}</span>
        </li>
      ))}
    </ul>
  )
}
