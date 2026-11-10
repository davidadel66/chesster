import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { FormEvent, ReactNode } from 'react'
import { ApiError } from '../account/api'
import { PLATFORM_LABEL, connectChesscom, connectLichess, disconnect, syncNow, useConnections } from '../account/connections'
import type { Connection } from '../account/connections'
import { countSiteGames } from '../account/games'
import { callbackError, finishLichessConnect, forgetLichessConnect, parseCallback, startLichessConnect } from '../account/lichessOauth'
import { DELETE_WORD, canConnect, connectionRow, deleteConfirmed, disconnectText, syncWait } from '../account/profileView'
import type { RowAction, RowLatest, RowView } from '../account/profileView'
import { deleteAccount, signInWithEmail, signInWithGoogle, signOut, useSession } from '../account/session'
import { syncedText, visitFailure } from '../account/synced'
import type { VisitSync } from '../account/visitSync'
import { SiteHeader } from './SiteHeader'

type Platform = Connection['platform']
type Notice = { kind: 'info' | 'error'; text: string }
/** A row's notice; `retry` puts a Retry (of the sync) beside it. */
type RowNotice = Notice & { retry?: boolean }

const errorText = (e: unknown): string => (e instanceof ApiError ? e.message : 'Something went wrong; try again.')

/**
 * `#/profile`, the account hub: one state at a time (accounts off, checking the session, signed out with
 * Sign in, signed in). Signed in: the account with Sign out, the connected sites (one row each, connecting
 * starts a sync), and Delete my account in a danger zone at the bottom. Every notice sits beside the action
 * that caused it. Keyed by the account, so signing in as someone else starts the page over. `visitSync` (Root):
 * the connected rows say Syncing while the sync on visit runs, and read again when it finishes.
 */
export function ProfilePage({ visitSync }: { visitSync: VisitSync }) {
  const session = useSession()
  // Survives the switch to signed out, so "your account is gone" shows on the Sign in block.
  const [farewell, setFarewell] = useState<Notice | null>(null)
  // Signed in again: the farewell is spent (state adjusted while rendering, React's pattern for it).
  if (session.status === 'in' && farewell !== null) setFarewell(null)

  return (
    <div className="simple-page" data-testid="profile-page">
      <SiteHeader current="profile" />
      <main className="simple-page-body profile-body">
        <h1>Profile</h1>
        {session.status === 'off' && (
          <section className="profile-card" data-testid="profile-off">
            <p>Accounts aren’t set up on this deployment, so progress stays in this browser.</p>
          </section>
        )}
        {session.status === 'loading' && (
          <section className="profile-card" data-testid="profile-loading" aria-busy="true">
            <p role="status">Checking your session…</p>
          </section>
        )}
        {session.status === 'out' && <SignIn farewell={farewell} />}
        {session.status === 'in' && <AccountHub key={session.user.id} user={session.user} visitSync={visitSync} onDeleted={setFarewell} />}
      </main>
    </div>
  )
}

/** Signed out: one block with Sign in. `farewell` is the account just deleted, until the next notice here. */
function SignIn({ farewell }: { farewell: Notice | null }) {
  const [email, setEmail] = useState('')
  const [own, setNotice] = useState<Notice | null>(null)
  const notice = own ?? farewell
  const [busy, setBusy] = useState(false)

  const sendLink = async (e: FormEvent) => {
    e.preventDefault()
    const address = email.trim()
    if (address === '' || busy) return
    setBusy(true)
    const error = await signInWithEmail(address)
    setBusy(false)
    setNotice(error ? { kind: 'error', text: error } : { kind: 'info', text: `Check ${address} for a sign-in link.` })
  }

  return (
    <section className="profile-card" data-testid="profile-signed-out" aria-labelledby="profile-signin-title">
      <h2 id="profile-signin-title">Sign in</h2>
      <p>Your progress follows you to any device, and you can connect your Lichess and Chess.com games.</p>
      <button type="button" className="btn-primary" data-testid="signin-google" onClick={() => void signInWithGoogle()}>
        Continue with Google
      </button>
      <form className="profile-email" onSubmit={sendLink}>
        <label className="visually-hidden" htmlFor="profile-email">
          Email
        </label>
        <input
          id="profile-email"
          data-testid="signin-email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button type="submit" className="btn-secondary" data-testid="signin-email-send" disabled={busy || email.trim() === ''}>
          Email me a link
        </button>
      </form>
      {notice && <NoticeLine testId="profile-notice" notice={notice} />}
    </section>
  )
}

function AccountHub({ user, visitSync, onDeleted }: { user: { id: string; email: string | null }; visitSync: VisitSync; onDeleted: (n: Notice) => void }) {
  return (
    <>
      <section className="profile-card profile-account" data-testid="profile-signed-in" aria-labelledby="profile-account-title">
        <div className="profile-identity">
          <div>
            <h2 id="profile-account-title">Your account</h2>
            <p className="profile-email-line" data-testid="profile-email">
              {user.email ?? 'Signed in'}
            </p>
          </div>
          <button type="button" className="btn-secondary" data-testid="signout" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
        <p>Your progress is saved to this account after every change, and this browser keeps a copy.</p>
      </section>
      <Connections userId={user.id} visitSync={visitSync} />
      <DangerZone onDeleted={onDeleted} />
    </>
  )
}

interface RowStatus {
  action: RowAction
  latest: RowLatest
  notice: RowNotice | null
}
const IDLE: RowStatus = { action: 'idle', latest: null, notice: null }

/** The connected sites (profiles 02): Lichess by its own sign-in, Chess.com by username; Disconnect forgets the games. */
function Connections({ userId, visitSync }: { userId: string; visitSync: VisitSync }) {
  const { load, reload } = useConnections(userId, visitSync.version)
  const [rows, setRows] = useState<Record<Platform, RowStatus>>({ lichess: IDLE, chesscom: IDLE })
  const [chesscomName, setChesscomName] = useState('')
  const [confirm, setConfirm] = useState<{ platform: Platform; count: number | null } | null>(null)
  const confirmRef = useRef<HTMLDialogElement>(null)
  const waitTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(waitTimer.current), [])
  const setRow = (platform: Platform, next: Partial<RowStatus>) => setRows((r) => ({ ...r, [platform]: { ...r[platform], ...next } }))

  // The sync of a site just connected (or its Retry): the row says Syncing, then shows the synced text. The
  // server takes one sync a minute per account; when another site synced within it, the row waits it out once.
  const sync = async (platform: Platform, latest: Connection | null, connected: string | null, waited = false) => {
    setRow(platform, { action: 'syncing', latest, notice: connected === null ? null : { kind: 'info', text: connected } })
    try {
      const result = await syncNow()
      const synced = result.connections.find((c) => c.platform === platform) ?? latest
      if (result.skipped && !waited) {
        const wait = syncWait(result.connections, Date.now()) + 1_000
        setRow(platform, { latest: synced, notice: { kind: 'info', text: `Another site synced under a minute ago; this one starts in ${Math.ceil(wait / 1_000)} s.` } })
        waitTimer.current = setTimeout(() => void sync(platform, synced, connected, true), wait)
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
  // refused) comes back with an error instead of a code: say so on the row.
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

  const addChesscom = async (e: FormEvent) => {
    e.preventDefault()
    const name = chesscomName.trim()
    if (name === '' || rows.chesscom.action !== 'idle') return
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

  const row = (platform: Platform): RowView => connectionRow(load, platform, rows[platform].action, rows[platform].latest)
  const lichess = row('lichess')
  const chesscom = row('chesscom')

  return (
    <section className="profile-card profile-connections" data-testid="profile-connections" aria-labelledby="connections-title">
      <h2 id="connections-title">Connected sites</h2>
      <p className="profile-connections-intro">
        Your rated blitz, rapid and classical games are read from the sites’ public data and matched against your openings. Nothing is ever posted.
      </p>
      <ul className="connection-list">
        <ConnectionRow
          platform="lichess"
          view={lichess}
          status={rows.lichess}
          visitSync={visitSync}
          onReload={reload}
          onRetrySync={() => void sync('lichess', null, null)}
          onDisconnect={() => void askDisconnect('lichess')}
          connect={
            <button
              type="button"
              className="btn-primary"
              data-testid="connect-lichess"
              disabled={!canConnect(lichess)}
              onClick={() => void startLichessConnect()}
            >
              {lichess.state === 'not-connected' && lichess.connecting ? 'Connecting…' : 'Connect Lichess'}
            </button>
          }
        />
        <ConnectionRow
          platform="chesscom"
          view={chesscom}
          status={rows.chesscom}
          visitSync={visitSync}
          onReload={reload}
          onRetrySync={() => void sync('chesscom', null, null)}
          onDisconnect={() => void askDisconnect('chesscom')}
          connect={
            <form className="connection-form" onSubmit={addChesscom}>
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
                onChange={(e) => setChesscomName(e.target.value)}
              />
              <button
                type="submit"
                className="btn-primary"
                data-testid="connect-chesscom"
                disabled={!canConnect(chesscom) || chesscomName.trim() === ''}
              >
                {chesscom.state === 'not-connected' && chesscom.connecting ? 'Connecting…' : 'Connect'}
              </button>
            </form>
          }
        />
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

interface ConnectionRowProps {
  platform: Platform
  view: RowView
  status: RowStatus
  visitSync: VisitSync
  /** The site's own way to connect (Lichess's sign-in button, Chess.com's username form). */
  connect: ReactNode
  onReload: () => void
  onRetrySync: () => void
  onDisconnect: () => void
}

/** One connected site: loading, a failed read with Retry, not connected with its Connect, or connected. */
function ConnectionRow({ platform, view, status, visitSync, connect, onReload, onRetrySync, onDisconnect }: ConnectionRowProps) {
  const id = `connection-${platform}`
  // The sync on visit shows on every connected row the row's own work isn't already speaking for; Disconnect
  // waits for it (a sync still running would write the site back).
  const visitSyncing = view.state === 'connected' && status.action === 'idle' && visitSync.status === 'syncing'
  const busy = status.action !== 'idle' || visitSyncing
  const syncing = view.state === 'connected' && (view.syncing || visitSyncing)
  const visitFailed = view.state === 'connected' && !busy && status.notice === null ? visitFailure(visitSync, [view.connection.last_synced_at]) : null
  return (
    <li className="connection" data-testid={id} data-state={view.state} data-connected={view.state === 'connected'} aria-busy={view.state === 'loading' || busy || undefined}>
      <div className="connection-head">
        <span className="connection-name">{PLATFORM_LABEL[platform]}</span>
        {view.state === 'connected' && (
          <span className="connection-user" data-testid={`${id}-user`}>
            {view.connection.username}
            {view.connection.verified && <span className="connection-verified"> · verified</span>}
          </span>
        )}
        {view.state === 'not-connected' && <span className="connection-user">not connected</span>}
      </div>
      {view.state === 'loading' && (
        <div className="connection-actions">
          <span className="connection-status" data-testid={`${id}-loading`}>
            Checking…
          </span>
          {connect}
        </div>
      )}
      {view.state === 'error' && (
        <div className="connection-actions">
          <span className="connection-status connection-error" data-testid={`${id}-error`}>
            Your connections didn’t load: {view.message}
          </span>
          <button type="button" className="btn-secondary" data-testid={`${id}-retry`} onClick={onReload}>
            Retry
          </button>
        </div>
      )}
      {view.state === 'not-connected' && <div className="connection-actions">{connect}</div>}
      {view.state === 'connected' && (
        <div className="connection-actions">
          <span className="connection-status" data-testid={`${id}-status`} data-error={view.connection.last_error !== null || visitFailed !== null}>
            {syncing ? 'Syncing your games…' : (visitFailed ?? syncedText(view.connection))}
          </span>
          <span className="connection-buttons">
            {view.gamesLink && !syncing && (
              <a href="#/games" className="connection-games" data-testid={`${id}-games`}>
                See your games →
              </a>
            )}
            <button type="button" className="btn-secondary" data-testid={`disconnect-${platform}`} disabled={busy} onClick={onDisconnect}>
              Disconnect
            </button>
          </span>
        </div>
      )}
      {status.notice && (
        <div className="connection-notice-row">
          <NoticeLine testId={`${id}-notice`} notice={status.notice} />
          {status.notice.retry && (
            <button type="button" className="btn-secondary" data-testid={`${id}-sync-retry`} disabled={busy} onClick={onRetrySync}>
              Retry
            </button>
          )}
        </div>
      )}
    </li>
  )
}

/** Delete my account, at the bottom: the dialog wants the word "delete" typed before it deletes. */
function DangerZone({ onDeleted }: { onDeleted: (n: Notice) => void }) {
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
    <section className="profile-card profile-danger" data-testid="profile-danger" aria-labelledby="profile-danger-title">
      <h2 id="profile-danger-title">Delete account</h2>
      <p>Removes your account, your progress and your connected games from the server. This browser keeps its own copy.</p>
      <button type="button" className="btn-danger-quiet" data-testid="delete-account" disabled={busy} onClick={() => dialogRef.current?.showModal()}>
        {busy ? 'Deleting…' : 'Delete my account'}
      </button>
      {notice && <NoticeLine testId="danger-notice" notice={notice} />}
      <dialog ref={dialogRef} className="progress-dialog" data-testid="delete-account-dialog" aria-labelledby="delete-account-title" onClose={() => setTyped('')}>
        <form onSubmit={deleteNow}>
          <h2 id="delete-account-title">Delete your account?</h2>
          <p>
            This removes your account, your progress and your connected games from the server. This browser keeps its own copy until you reset it. It can’t be
            undone.
          </p>
          <label className="profile-confirm-label" htmlFor="delete-account-type">
            Type <strong>{DELETE_WORD}</strong> to confirm
          </label>
          <input
            id="delete-account-type"
            className="profile-confirm-input"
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
    </section>
  )
}

function NoticeLine({ testId, notice }: { testId: string; notice: Notice }) {
  return (
    <p className="profile-notice" role={notice.kind === 'error' ? 'alert' : 'status'} data-testid={testId} data-kind={notice.kind}>
      {notice.text}
    </p>
  )
}
