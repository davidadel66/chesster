import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../account/api'
import { PLATFORM_LABEL, useConnections } from '../account/connections'
import type { Connection } from '../account/connections'
import { loadAccountGames } from '../account/games'
import { useSession } from '../account/session'
import type { GameEntry } from '../games/dashboard'
import type { ReviewFocus } from '../games/review'
import { needsRefresh } from '../games/sync'
import type { OpeningConfig } from '../openings'
import type { GameSummary, Progress } from '../progress/progress'
import { AccountChip } from './AccountChip'
import { GameReview } from './GameReview'
import { GamesDashboard } from './GamesDashboard'

interface GamesPageProps {
  /** The browser's record: its bot games show even signed out; signed in they join the account's games. */
  progress: Progress
}

/** When a connection was last synced, in words. */
function syncedText(c: Connection): string {
  if (c.last_error) return `last sync failed: ${c.last_error}`
  if (!c.last_synced_at) return 'not synced yet'
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(c.last_synced_at)) / 60_000))
  return mins < 1 ? 'synced just now' : mins < 60 ? `synced ${mins} min ago` : `synced ${Math.round(mins / 60)} h ago`
}

/**
 * `#/games` (profiles spec, ticket 03): the connection status row with Refresh, then the report over your
 * games (the account's, synced by the server, plus this browser's bot games). Signed out: the prompt, and
 * the report over the browser's bot games if there are any.
 */
export function GamesPage({ progress }: GamesPageProps) {
  const session = useSession()
  const userId = session.status === 'in' ? session.user.id : null
  const { connections, loading: loadingConnections, reload: reloadConnections } = useConnections(userId)
  const [accountGames, setAccountGames] = useState<Record<string, GameSummary>>({})
  const [refreshing, setRefreshing] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [review, setReview] = useState<{ opening: OpeningConfig; focus: ReviewFocus; games: GameEntry[] } | null>(null)

  const loadGames = useCallback(() => {
    if (userId === null) return
    void loadAccountGames(userId).then(setAccountGames)
  }, [userId])
  useEffect(() => {
    loadGames()
  }, [loadGames])

  const refresh = useCallback(async () => {
    if (userId === null || refreshing) return
    setRefreshing(true)
    setNotice(null)
    try {
      const result = await api<{ added: number; skipped: boolean }>('/api/sync')
      setNotice(result.skipped ? 'Synced less than a minute ago.' : result.added === 0 ? 'No new games.' : `${result.added} new ${result.added === 1 ? 'game' : 'games'}.`)
      reloadConnections()
      loadGames()
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'The sync failed.')
    }
    setRefreshing(false)
  }, [userId, refreshing, reloadConnections, loadGames])

  // On open: a refresh when the last sync is older than ten minutes (once per visit).
  const autoRefreshed = useRef(false)
  useEffect(() => {
    if (userId === null || loadingConnections || autoRefreshed.current) return
    if (!needsRefresh(connections, Date.now())) return
    autoRefreshed.current = true
    const timer = setTimeout(() => void refresh(), 0)
    return () => clearTimeout(timer)
  }, [userId, loadingConnections, connections, refresh])

  const games = { ...progress.games, ...accountGames }
  const view: Progress = { ...progress, games }
  const hasGames = Object.keys(games).length > 0

  return (
    <div className="simple-page" data-testid="games-page">
      <header className="simple-page-top progress-top">
        <a href="#/" className="brand" data-testid="brand-link">
          Chess <em>Tree</em>
        </a>
        <a href="#/openings" className="nav-link" data-testid="nav-openings">
          Openings
        </a>
        <a href="#/progress" className="nav-link" data-testid="nav-progress">
          Progress
        </a>
        <span className="header-end">
          <AccountChip />
        </span>
      </header>
      <main className="simple-page-body progress-body">
        <h1>Games</h1>
        {session.status !== 'in' && session.status !== 'loading' && (
          <section className="progress-card games-prompt" data-testid="games-signed-out">
            <p className="progress-empty-title">Connect Lichess or Chess.com to see your games here.</p>
            <p>
              {session.status === 'off'
                ? 'Accounts aren’t set up on this deployment. Bot games you play here still show below.'
                : 'That needs an account: your games are synced to it every hour and whenever you open this page.'}
            </p>
            {session.status === 'out' && (
              <a href="#/profile" className="btn-primary" data-testid="games-signin">
                Sign in
              </a>
            )}
          </section>
        )}
        {userId !== null && (
          <section className="progress-card games-status" data-testid="games-status" aria-label="Connected sites">
            {connections.length === 0 && !loadingConnections ? (
              <p className="games-status-empty">
                No site connected yet.{' '}
                <a href="#/profile" data-testid="games-connect">
                  Connect Lichess or Chess.com
                </a>{' '}
                on your profile.
              </p>
            ) : (
              <ul className="games-status-list">
                {connections.map((c) => (
                  <li key={c.platform} data-testid={`status-${c.platform}`} data-error={c.last_error !== null}>
                    <span className="games-status-name">{PLATFORM_LABEL[c.platform]}</span>
                    <span className="games-status-user">{c.username}</span>
                    <span className="games-status-when">{syncedText(c)}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="games-status-actions">
              <button type="button" className="btn-secondary" data-testid="games-refresh" disabled={refreshing || connections.length === 0} onClick={() => void refresh()}>
                {refreshing ? 'Syncing…' : 'Refresh'}
              </button>
              {notice && (
                <span className="games-status-notice" role="status" data-testid="games-notice">
                  {notice}
                </span>
              )}
            </div>
          </section>
        )}
        {hasGames ? (
          <GamesDashboard progress={view} onReview={(opening, focus, entries) => setReview({ opening, focus, games: entries })} />
        ) : (
          userId !== null && (
            <p className="games-empty" data-testid="games-empty">
              No games yet. Once a site is connected and synced, your rated blitz, rapid and classical games in your openings show here.
            </p>
          )
        )}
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
