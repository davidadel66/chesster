import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { FormEvent, ReactNode } from 'react'
import type { AnalysisQueue } from '../account/analysisQueue'
import { ApiError } from '../account/api'
import { PLATFORMS, PLATFORM_LABEL, connectChesscom, connectLichess, disconnect, syncNow, useConnections } from '../account/connections'
import type { Connection, ConnectionsLoad } from '../account/connections'
import { countSiteGames, loadAccountGames } from '../account/games'
import { callbackError, finishLichessConnect, forgetLichessConnect, parseCallback, startLichessConnect } from '../account/lichessOauth'
import {
  DELETE_WORD,
  canConnect,
  chesscomNameProblem,
  connectionRow,
  deleteConfirmed,
  disconnectText,
  displayName,
  memberSince,
  profileStats,
  siteGames,
  syncWait,
} from '../account/profileView'
import type { PracticeDay, RowAction, RowLatest, RowView, SiteFigures } from '../account/profileView'
import { ratingChips } from '../account/ratings'
import type { RatingChip } from '../account/ratings'
import { deleteAccount, signOut, useSession } from '../account/session'
import type { SessionUser } from '../account/session'
import { syncedText, visitFailure } from '../account/synced'
import type { VisitSync } from '../account/visitSync'
import { SPEED_LABEL } from '../analysis/aggregate'
import type { PlayerLevel } from '../level/level'
import type { BandId } from '../openings'
import type { GameSummary, Progress } from '../progress/progress'
import { LevelMenu } from './LevelMenu'
import { CountUp, Piece, SiteMark, Spinner } from './ProfileBits'
import { Icon } from './profileIcons'
import { NoticeLine, SignIn } from './ProfileSignIn'
import type { Notice } from './ProfileSignIn'
import { SiteHeader } from './SiteHeader'

type Platform = Connection['platform']
/** A row's notice; `retry` puts a Retry (of the sync) beside it. */
type RowNotice = Notice & { retry?: boolean }

const errorText = (e: unknown): string => (e instanceof ApiError ? e.message : 'Something went wrong; try again.')

interface ProfilePageProps {
  visitSync: VisitSync
  /** The background analysis queue (Root): the card's "games analysed" and each site's bar. */
  analysis: AnalysisQueue
  progress: Progress
  /** When the record was read or last changed (Root's `at`): the card's streak and days are as of then. */
  now: number
  /** Your level: the card's chip shows and sets it. */
  level: PlayerLevel
  onSetLevel: (bandId: BandId | null) => void
}

/**
 * `#/profile`, the account hub: one state at a time (accounts off, checking the session, signed out with
 * Sign in, signed in). Signed in: the player card (name, ratings, the numbers and the last 28 days), the
 * connected sites as tiles (connecting starts a sync), then Sign out and a quiet Delete account. A new account
 * (nothing connected) gets the same page, inviting. Every notice sits beside the action that caused it. Keyed
 * by the account, so signing in as someone else starts the page over. `visitSync` (Root): the connected tiles
 * say Syncing while the sync on visit runs, and read again when it finishes.
 */
export function ProfilePage({ visitSync, analysis, progress, now, level, onSetLevel }: ProfilePageProps) {
  const session = useSession()
  // Survives the switch to signed out, so "your account is gone" shows on the Sign in block.
  const [farewell, setFarewell] = useState<Notice | null>(null)
  // Signed in again: the farewell is spent (state adjusted while rendering, React's pattern for it).
  if (session.status === 'in' && farewell !== null) setFarewell(null)

  return (
    <div className="simple-page pf-page" data-testid="profile-page">
      <SiteHeader current="profile" />
      {session.status === 'off' && (
        <main className="pf-state" data-testid="profile-off">
          <h1 className="pf-title">Profile</h1>
          <p>Progress stays in this browser.</p>
        </main>
      )}
      {session.status === 'loading' && (
        <main className="pf-state" data-testid="profile-loading" aria-busy="true">
          <p role="status">
            <Spinner /> Checking…
          </p>
        </main>
      )}
      {session.status === 'out' && <SignIn farewell={farewell} />}
      {session.status === 'in' && (
        <AccountHub key={session.user.id} user={session.user} visitSync={visitSync} analysis={analysis} progress={progress} now={now} level={level} onSetLevel={onSetLevel} onDeleted={setFarewell} />
      )}
    </div>
  )
}

/** The account's games (for the ratings and each site's figures), read again when `version` moves; null until read or when the read fails. */
function useAccountGames(userId: string, version: number, tick: number): Record<string, GameSummary> | null {
  const [games, setGames] = useState<Record<string, GameSummary> | null>(null)
  useEffect(() => {
    let live = true
    loadAccountGames(userId).then(
      (g) => live && setGames(g),
      () => live && setGames(null),
    )
    return () => {
      live = false
    }
  }, [userId, version, tick])
  return games
}

interface HubProps extends ProfilePageProps {
  user: SessionUser
  onDeleted: (n: Notice) => void
}

function AccountHub({ user, visitSync, analysis, progress, now: changedAt, level, onSetLevel, onDeleted }: HubProps) {
  // Root's `at` moves only when the record changes: a visit after midnight still reads today from the clock.
  const [visitedAt] = useState(Date.now)
  const now = Math.max(changedAt, visitedAt)
  const { load, reload: reloadConnections } = useConnections(user.id, visitSync.version)
  // The games are read again after the visit's sync and after a tile's own connect, sync or disconnect.
  const [gamesTick, setGamesTick] = useState(0)
  const games = useAccountGames(user.id, visitSync.version, gamesTick)
  const reload = () => {
    reloadConnections()
    setGamesTick((t) => t + 1)
  }
  // First run: the connections are read and none is there.
  const fresh = load.status === 'done' && load.connections.length === 0
  return (
    <main className="pf-hub" data-fresh={fresh || undefined}>
      <PlayerCard user={user} games={games} analysis={analysis} progress={progress} now={now} fresh={fresh} level={level} onSetLevel={onSetLevel} />
      <Connections userId={user.id} load={load} reload={reload} games={games} analysis={analysis} visitSync={visitSync} fresh={fresh} />
      <AccountFoot onDeleted={onDeleted} />
    </main>
  )
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '±0')

interface CardProps {
  user: SessionUser
  games: Record<string, GameSummary> | null
  analysis: AnalysisQueue
  progress: Progress
  now: number
  fresh: boolean
  level: PlayerLevel
  onSetLevel: (bandId: BandId | null) => void
}

/** The dark player card: who you are, your rating per site and your level's chip, then the numbers with the last 28 days. */
function PlayerCard({ user, games, analysis, progress, now, fresh, level, onSetLevel }: CardProps) {
  const name = displayName(user)
  const since = memberSince(user.createdAt, now)
  const chips = useMemo(() => (games === null ? [] : ratingChips(Object.values(games))), [games])
  const stats = useMemo(() => profileStats(progress, now), [progress, now])
  const blank = (n: number) => fresh && n === 0
  return (
    <section className="pf-card" data-testid="profile-signed-in" aria-labelledby="pf-name">
      <div className="pf-card-pattern" aria-hidden="true" />
      <div className="pf-card-knight" aria-hidden="true">
        <Piece code="wN" size={220} />
      </div>
      <div className="pf-card-top">
        <span className="pf-avatar" aria-hidden="true">
          {name[0].toUpperCase()}
        </span>
        <div className="pf-who">
          <h1 id="pf-name" data-testid="profile-name">
            {name}
          </h1>
          <span className="pf-card-email" data-testid="profile-email">
            {user.email ?? 'Signed in'}
          </span>
          {since !== null && (
            <span className="pf-since" data-testid="profile-since">
              {since}
            </span>
          )}
        </div>
        <div className="pf-level">
          {chips.length > 0 && (
            <ul className="pf-ratings" aria-label="Ratings">
              {chips.map((c) => (
                <RatingChipView key={c.site} chip={c} />
              ))}
            </ul>
          )}
          <LevelMenu shown={level.bandId} level={level} onPick={onSetLevel} />
        </div>
      </div>
      <dl className="pf-stats" data-testid="profile-stats">
        <div className="pf-stat pf-stat-streak" data-hot={stats.streak > 0 || undefined}>
          <dt>day streak</dt>
          <dd data-testid="profile-streak">
            <span className="pf-stat-value">
              <span className="pf-stat-icon">{Icon.flame}</span>
              {blank(stats.streak) ? '—' : <CountUp to={stats.streak} />}
            </span>
            <DayGrid days={stats.days} />
          </dd>
        </div>
        <div className="pf-stat">
          <dt>moves Known</dt>
          <dd data-testid="profile-known">
            <span className="pf-stat-value">{blank(stats.known) ? '—' : <CountUp to={stats.known} />}</span>
          </dd>
        </div>
        <div className="pf-stat">
          <dt>openings</dt>
          <dd data-testid="profile-openings">
            <span className="pf-stat-value">{blank(stats.openings) ? '—' : <CountUp to={stats.openings} />}</span>
          </dd>
        </div>
        <div className="pf-stat">
          <dt>games analysed</dt>
          <dd data-testid="profile-analysed">
            <span className="pf-stat-value">
              {analysis.total === 0 ? (
                '—'
              ) : (
                <>
                  <CountUp to={analysis.done} />
                  <small> / {analysis.total.toLocaleString('en-US')}</small>
                </>
              )}
            </span>
          </dd>
        </div>
      </dl>
    </section>
  )
}

function RatingChipView({ chip }: { chip: RatingChip }) {
  return (
    <li className="pf-rating" data-testid={`profile-rating-${chip.site}`}>
      <SiteMark site={chip.site} size={22} />
      <span className="visually-hidden">{PLATFORM_LABEL[chip.site]} </span>
      <strong>{chip.rating}</strong>
      <span className="pf-rating-speed">{SPEED_LABEL[chip.speed]}</span>
      {chip.change !== null && (
        <em data-trend={chip.change > 0 ? 'up' : chip.change < 0 ? 'down' : 'flat'} title="Over 30 days">
          {signed(chip.change)}
        </em>
      )}
    </li>
  )
}

/** The last 28 days, 7 to a row, oldest first: practised, goal met, today outlined. */
function DayGrid({ days }: { days: PracticeDay[] }) {
  const practised = days.filter((d) => d.reviews > 0).length
  return (
    <span className="pf-days" role="img" aria-label={`Practised ${practised} of the last ${days.length} days`} data-testid="profile-days">
      {days.map((d, i) => (
        <span
          key={d.date}
          data-on={d.reviews > 0 || undefined}
          data-met={d.met || undefined}
          data-today={i === days.length - 1 || undefined}
          style={{ animationDelay: `${i * 14}ms` }}
        />
      ))}
    </span>
  )
}

interface RowStatus {
  action: RowAction
  latest: RowLatest
  notice: RowNotice | null
}
const IDLE: RowStatus = { action: 'idle', latest: null, notice: null }

interface ConnectionsProps {
  userId: string
  load: ConnectionsLoad
  reload: () => void
  games: Record<string, GameSummary> | null
  analysis: AnalysisQueue
  visitSync: VisitSync
  fresh: boolean
}

/** The connected sites (profiles 02): Lichess by its own sign-in, Chess.com by username; Disconnect forgets the games. */
function Connections({ userId, load, reload, games, analysis, visitSync, fresh }: ConnectionsProps) {
  const [rows, setRows] = useState<Record<Platform, RowStatus>>({ lichess: IDLE, chesscom: IDLE })
  const [chesscomName, setChesscomName] = useState('')
  const [confirm, setConfirm] = useState<{ platform: Platform; count: number | null } | null>(null)
  const confirmRef = useRef<HTMLDialogElement>(null)
  // Each site's wait for the server's minute (a tile waits it out once), all cleared on leaving.
  const waitTimers = useRef<Partial<Record<Platform, ReturnType<typeof setTimeout>>>>({})
  useEffect(() => () => Object.values(waitTimers.current).forEach(clearTimeout), [])
  const setRow = (platform: Platform, next: Partial<RowStatus>) => setRows((r) => ({ ...r, [platform]: { ...r[platform], ...next } }))

  // The sync of a site just connected (or its Retry, or Sync now): the tile says Syncing, then shows the synced
  // text. The server takes one sync a minute per account; when another site synced within it, the tile waits it out once.
  const sync = async (platform: Platform, latest: Connection | null, connected: string | null, waited = false) => {
    setRow(platform, { action: 'syncing', latest, notice: connected === null ? null : { kind: 'info', text: connected } })
    try {
      const result = await syncNow()
      const synced = result.connections.find((c) => c.platform === platform) ?? latest
      if (result.skipped && !waited) {
        const wait = syncWait(result.connections, Date.now()) + 1_000
        setRow(platform, { latest: synced, notice: { kind: 'info', text: `Another site synced under a minute ago; this one starts in ${Math.ceil(wait / 1_000)} s.` } })
        clearTimeout(waitTimers.current[platform])
        waitTimers.current[platform] = setTimeout(() => void sync(platform, synced, connected, true), wait)
        return
      }
      const notice: RowNotice = result.skipped
        ? { kind: 'info', text: 'A sync ran less than a minute ago; Retry in a minute.', retry: true }
        : synced?.last_error
          ? { kind: 'error', text: `The sync didn’t reach ${PLATFORM_LABEL[platform]}.`, retry: true }
          : { kind: 'info', text: connected ?? 'Synced.' }
      setRow(platform, { action: 'idle', latest: synced, notice })
    } catch (e) {
      setRow(platform, { action: 'idle', notice: { kind: 'error', text: `The sync failed: ${errorText(e)}`, retry: true } })
    }
    reload()
  }

  // Back from Lichess: finish the PKCE flow once, then clean the URL. A sign-in the user cancelled (or Lichess
  // refused) comes back with an error instead of a code: say so on the tile.
  const callbackDone = useRef(false)
  useEffect(() => {
    if (callbackDone.current) return
    const callback = parseCallback(location.search)
    const denied = callbackError(location.search)
    if (callback === null && denied === null) return
    callbackDone.current = true
    history.replaceState(null, '', `${location.pathname}#/profile`)
    if (denied !== null) {
      forgetLichessConnect()
      setRow('lichess', { ...IDLE, notice: { kind: 'error', text: denied } })
      return
    }
    if (callback === null) return
    setRow('lichess', { action: 'connecting', latest: null, notice: null })
    void (async () => {
      try {
        const result = await finishLichessConnect(callback)
        if ('error' in result) {
          setRow('lichess', { ...IDLE, notice: { kind: 'error', text: result.error } })
          return
        }
        const { connection } = await connectLichess(result.token)
        await sync('lichess', connection, `Lichess connected as ${connection.username}.`)
      } catch (e) {
        setRow('lichess', { ...IDLE, notice: { kind: 'error', text: errorText(e) } })
      }
    })()
    // Once per visit, on the first render with the account: the callback is in the URL only then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const chesscomProblem = chesscomNameProblem(chesscomName)
  const addChesscom = async (e: FormEvent) => {
    e.preventDefault()
    const name = chesscomName.trim()
    if (name === '' || chesscomProblem !== null || rows.chesscom.action !== 'idle') return
    setRow('chesscom', { action: 'connecting', latest: null, notice: null })
    try {
      const { connection } = await connectChesscom(name)
      setChesscomName('')
      await sync('chesscom', connection, `Chess.com connected as ${connection.username}.`)
    } catch (err) {
      setRow('chesscom', { action: 'idle', notice: { kind: 'error', text: errorText(err) } })
    }
  }

  // Disconnect asks first, with the number of games it removes (null when the count can't be read). The
  // dialog's content is committed before it opens, so focus lands on its Cancel.
  const askDisconnect = async (platform: Platform) => {
    setRow(platform, { action: 'disconnecting', notice: null })
    const count = await countSiteGames(userId, platform)
    flushSync(() => {
      setRow(platform, { action: 'idle' })
      setConfirm({ platform, count })
    })
    confirmRef.current?.showModal()
  }

  const confirmDisconnect = async () => {
    confirmRef.current?.close()
    if (confirm === null) return
    const { platform } = confirm
    setRow(platform, { action: 'disconnecting', notice: null })
    try {
      await disconnect(platform)
      setRow(platform, { action: 'idle', latest: 'gone', notice: { kind: 'info', text: `${PLATFORM_LABEL[platform]} disconnected; its games are forgotten.` } })
      reload()
    } catch (err) {
      setRow(platform, { action: 'idle', notice: { kind: 'error', text: errorText(err) } })
    }
  }

  const view = (platform: Platform): RowView => connectionRow(load, platform, rows[platform].action, rows[platform].latest)
  const lichess = view('lichess')
  const chesscom = view('chesscom')
  const figures = useMemo(
    () => (games === null ? null : (Object.fromEntries(PLATFORMS.map((p) => [p, siteGames(games, analysis.rows, p)])) as Record<Platform, SiteFigures>)),
    [games, analysis.rows],
  )
  const connectFor: Record<Platform, ReactNode> = {
    lichess: (
      <button type="button" className="pf-connect-lichess" data-testid="connect-lichess" disabled={!canConnect(lichess)} onClick={() => void startLichessConnect()}>
        {lichess.state === 'not-connected' && lichess.connecting ? <Spinner /> : <SiteMark site="lichess" size={20} />}
        {lichess.state === 'not-connected' && lichess.connecting ? 'Connecting…' : 'Connect Lichess'}
      </button>
    ),
    chesscom: (
      <form className="pf-cc" onSubmit={addChesscom} noValidate>
        <div className="pf-cc-row">
          <label className="visually-hidden" htmlFor="chesscom-username">
            Chess.com username
          </label>
          <input
            id="chesscom-username"
            data-testid="chesscom-username"
            type="text"
            autoComplete="off"
            spellCheck={false}
            placeholder="Chess.com username"
            disabled={!canConnect(chesscom)}
            value={chesscomName}
            aria-invalid={chesscomProblem !== null || undefined}
            aria-describedby={chesscomProblem !== null ? 'chesscom-username-problem' : undefined}
            onChange={(e) => setChesscomName(e.target.value)}
          />
          <button
            type="submit"
            className="btn-primary pf-cc-connect"
            data-testid="connect-chesscom"
            disabled={!canConnect(chesscom) || chesscomName.trim() === '' || chesscomProblem !== null}
          >
            {chesscom.state === 'not-connected' && chesscom.connecting ? (
              <>
                <Spinner /> Connecting…
              </>
            ) : (
              'Connect'
            )}
          </button>
        </div>
        {chesscomProblem !== null && (
          <p className="pf-field-problem" id="chesscom-username-problem" data-testid="chesscom-username-problem">
            {chesscomProblem}
          </p>
        )}
      </form>
    ),
  }

  return (
    <section className="pf-sites" data-testid="profile-connections" aria-labelledby="connections-title">
      <h2 id="connections-title" className="pf-section">
        {fresh ? 'Bring your games' : 'Sites'}
      </h2>
      <ul className="pf-tiles">
        {PLATFORMS.map((p, i) => (
          <SiteTile
            key={p}
            platform={p}
            view={view(p)}
            status={rows[p]}
            figures={figures?.[p] ?? null}
            analysing={analysis.status !== 'idle'}
            visitSync={visitSync}
            invite={fresh}
            delay={i * 0.08}
            connect={connectFor[p]}
            onReload={reload}
            onSync={() => void sync(p, null, null)}
            onDisconnect={() => void askDisconnect(p)}
          />
        ))}
      </ul>
      <dialog ref={confirmRef} className="progress-dialog" data-testid="disconnect-dialog" aria-labelledby="disconnect-title" onClose={() => setConfirm(null)}>
        {confirm && (
          <>
            <h2 id="disconnect-title">Disconnect {PLATFORM_LABEL[confirm.platform]}?</h2>
            <p data-testid="disconnect-text">{disconnectText(confirm.platform, confirm.count)}</p>
            <div className="progress-dialog-actions">
              <button type="button" className="btn-secondary" data-testid="disconnect-cancel" autoFocus onClick={() => confirmRef.current?.close()}>
                Cancel
              </button>
              <button type="button" className="btn-danger" data-testid="disconnect-confirm" onClick={() => void confirmDisconnect()}>
                Disconnect
              </button>
            </div>
          </>
        )}
      </dialog>
    </section>
  )
}

interface SiteTileProps {
  platform: Platform
  view: RowView
  status: RowStatus
  /** The site's games and analysis on the account; null until the games are read. */
  figures: SiteFigures | null
  /** The analysis queue has started (its rows are read), so the bar means something. */
  analysing: boolean
  visitSync: VisitSync
  invite: boolean
  delay: number
  /** The site's own way to connect (Lichess's sign-in button, Chess.com's username form). */
  connect: ReactNode
  onReload: () => void
  onSync: () => void
  onDisconnect: () => void
}

/** One site: loading, a failed read with Retry, not connected with its Connect, or connected with its figures. */
function SiteTile({ platform, view, status, figures, analysing, visitSync, invite, delay, connect, onReload, onSync, onDisconnect }: SiteTileProps) {
  const id = `connection-${platform}`
  // The sync on visit shows on every connected tile the tile's own work isn't already speaking for; the menu
  // waits for it (a sync still running would write the site back).
  const visitSyncing = view.state === 'connected' && status.action === 'idle' && visitSync.status === 'syncing'
  const busy = status.action !== 'idle' || visitSyncing
  const syncing = view.state === 'connected' && (view.syncing || visitSyncing)
  const visitFailed = view.state === 'connected' && !busy && status.notice === null ? visitFailure(visitSync, [view.connection.last_synced_at]) : null
  const failed = view.state === 'connected' && (view.connection.last_error !== null || visitFailed !== null)
  return (
    <li
      className="pf-tile"
      data-testid={id}
      data-state={view.state}
      data-connected={view.state === 'connected'}
      data-invite={(invite && view.state === 'not-connected') || undefined}
      aria-busy={view.state === 'loading' || busy || undefined}
      style={{ animationDelay: `${delay}s` }}
    >
      <div className="pf-tile-head">
        <SiteMark site={platform} size={44} />
        <div className="pf-tile-name">
          <h3>{PLATFORM_LABEL[platform]}</h3>
          {view.state === 'connected' && (
            <span className="pf-tile-user" data-testid={`${id}-user`}>
              {view.connection.username}
              {view.connection.verified && (
                <span className="pf-verified" title="Verified by signing in to Lichess">
                  {Icon.check}
                  <span className="visually-hidden"> · verified</span>
                </span>
              )}
            </span>
          )}
          {view.state === 'not-connected' && <span className="pf-tile-user pf-muted">{view.connecting ? 'Connecting…' : 'Not connected'}</span>}
          {view.state === 'loading' && (
            <span className="pf-tile-user pf-muted" data-testid={`${id}-loading`}>
              Checking…
            </span>
          )}
        </div>
        {view.state === 'connected' && <SiteMenu platform={platform} disabled={busy} onSync={onSync} onDisconnect={onDisconnect} />}
      </div>

      {view.state === 'error' && (
        <div className="pf-tile-error">
          <span className="pf-status-text" data-error="true" data-testid={`${id}-error`}>
            Didn’t load: {view.message}
          </span>
          <button type="button" className="btn-secondary pf-small" data-testid={`${id}-retry`} onClick={onReload}>
            Retry
          </button>
        </div>
      )}
      {(view.state === 'loading' || view.state === 'not-connected') && connect}
      {view.state === 'connected' && (
        <>
          <div className="pf-tile-figures">
            {figures !== null && (
              <div className="pf-tile-count" data-testid={`${id}-count`}>
                <strong>
                  <CountUp to={figures.games} ms={500} />
                </strong>
                <span>{figures.games === 1 ? 'game' : 'games'}</span>
              </div>
            )}
            <span className="pf-tile-synced">
              {syncing ? <Spinner /> : <span className="pf-live-dot" data-error={failed || undefined} />}
              <span className="pf-status-text" data-testid={`${id}-status`} data-error={failed}>
                {syncing ? 'Syncing your games…' : (visitFailed ?? syncedText(view.connection))}
              </span>
            </span>
          </div>
          {figures !== null && analysing && figures.analysable > 0 && <AnalysisBar analysed={figures.analysed} total={figures.analysable} />}
          {view.gamesLink && !syncing && (
            <a href="#/games" className="pf-tile-link" data-testid={`${id}-games`}>
              Your games {Icon.arrow}
            </a>
          )}
        </>
      )}
      {status.notice && (
        <div className="pf-tile-notice">
          <NoticeLine testId={`${id}-notice`} notice={status.notice} />
          {status.notice.retry && (
            <button type="button" className="btn-secondary pf-small" data-testid={`${id}-sync-retry`} disabled={busy} onClick={onSync}>
              Retry
            </button>
          )}
        </div>
      )}
    </li>
  )
}

function AnalysisBar({ analysed, total }: { analysed: number; total: number }) {
  const done = analysed >= total
  return (
    <div className="pf-analysis" data-done={done || undefined}>
      <div className="pf-analysis-label">{done ? `All ${total.toLocaleString('en-US')} analysed` : `${analysed.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} analysed`}</div>
      <div className="pf-bar" role="progressbar" aria-label="Games analysed" aria-valuemin={0} aria-valuemax={total} aria-valuenow={analysed}>
        <div className="pf-bar-fill" style={{ width: `${(Math.min(analysed, total) / total) * 100}%` }} />
      </div>
    </div>
  )
}

/** A connected site's ··· menu: Sync now and Disconnect. Closes on a pick, a click outside or Escape. */
function SiteMenu({ platform, disabled, onSync, onDisconnect }: { platform: Platform; disabled: boolean; onSync: () => void; onDisconnect: () => void }) {
  const [open, setOpen] = useState(false)
  // A tile that turns busy closes its menu (state adjusted while rendering); it doesn't reopen on its own.
  if (open && disabled) setOpen(false)
  const ref = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    first.current?.focus()
    const outside = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      toggle.current?.focus()
    }
    document.addEventListener('mousedown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('mousedown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  // Focus goes back to the toggle first, so a dialog the pick opens hands it back there when it closes.
  const pick = (action: () => void) => () => {
    setOpen(false)
    toggle.current?.focus()
    action()
  }
  return (
    <div className="pf-menu" ref={ref}>
      <button
        ref={toggle}
        type="button"
        className="pf-icon-btn"
        data-testid={`connection-${platform}-menu`}
        aria-label={`${PLATFORM_LABEL[platform]} options`}
        aria-haspopup="true"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(!open)}
      >
        {Icon.dots}
      </button>
      {open && (
        <div className="pf-menu-list">
          <button ref={first} type="button" data-testid={`sync-${platform}`} onClick={pick(onSync)}>
            {Icon.sync} Sync now
          </button>
          <button type="button" className="pf-menu-danger" data-testid={`disconnect-${platform}`} onClick={pick(onDisconnect)}>
            Disconnect
          </button>
        </div>
      )}
    </div>
  )
}

/** Sign out, and Delete account as a quiet link: its dialog wants the word "delete" typed before it deletes. */
function AccountFoot({ onDeleted }: { onDeleted: (n: Notice) => void }) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)

  const deleteNow = async (e: FormEvent) => {
    e.preventDefault()
    if (!deleteConfirmed(typed) || busy) return
    dialogRef.current?.close()
    setBusy(true)
    setNotice(null)
    const error = await deleteAccount()
    setBusy(false)
    if (error) setNotice({ kind: 'error', text: error })
    else onDeleted({ kind: 'info', text: 'Your account and everything under it are gone.' })
  }

  return (
    <footer className="pf-foot" data-testid="profile-foot">
      <button type="button" className="btn-secondary" data-testid="signout" onClick={() => void signOut()}>
        Sign out
      </button>
      <button type="button" className="pf-quiet-danger" data-testid="delete-account" disabled={busy} onClick={() => dialogRef.current?.showModal()}>
        {busy ? 'Deleting…' : 'Delete account'}
      </button>
      {notice && <NoticeLine testId="danger-notice" notice={notice} />}
      <dialog ref={dialogRef} className="progress-dialog" data-testid="delete-account-dialog" aria-labelledby="delete-account-title" onClose={() => setTyped('')}>
        <form onSubmit={deleteNow}>
          <h2 id="delete-account-title">Delete your account?</h2>
          <p>Your progress and connected games leave the server. This browser keeps its copy. It can’t be undone.</p>
          <label className="pf-confirm-label" htmlFor="delete-account-type">
            Type <strong>{DELETE_WORD}</strong> to confirm
          </label>
          <input
            id="delete-account-type"
            className="pf-confirm-input"
            data-testid="delete-account-type"
            type="text"
            autoComplete="off"
            spellCheck={false}
            autoFocus
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
          <div className="progress-dialog-actions">
            <button type="button" className="btn-secondary" data-testid="delete-account-cancel" onClick={() => dialogRef.current?.close()}>
              Cancel
            </button>
            <button type="submit" className="btn-danger" data-testid="delete-account-confirm" disabled={!deleteConfirmed(typed)}>
              Delete
            </button>
          </div>
        </form>
      </dialog>
    </footer>
  )
}
