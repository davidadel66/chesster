import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../account/api'
import { PLATFORM_LABEL, connectChesscom, connectLichess, disconnect, useConnections } from '../account/connections'
import type { Connection } from '../account/connections'
import { finishLichessConnect, parseCallback, startLichessConnect } from '../account/lichessOauth'
import { deleteAccount, signInWithEmail, signInWithGoogle, signOut, useSession } from '../account/session'
import { AccountChip } from './AccountChip'

/**
 * `#/profile` (profiles spec, ticket 01): sign in with Google or an email link; signed in, the account, sign
 * out and delete account. The connections arrive in ticket 02.
 */
export function ProfilePage() {
  const session = useSession()
  const [email, setEmail] = useState('')
  const [notice, setNotice] = useState<{ kind: 'info' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const confirmRef = useRef<HTMLDialogElement>(null)

  const sendLink = async (e: FormEvent) => {
    e.preventDefault()
    const address = email.trim()
    if (address === '' || busy) return
    setBusy(true)
    const error = await signInWithEmail(address)
    setBusy(false)
    setNotice(error ? { kind: 'error', text: error } : { kind: 'info', text: `Check ${address} for a sign-in link.` })
  }

  const remove = async () => {
    confirmRef.current?.close()
    setBusy(true)
    const error = await deleteAccount()
    setBusy(false)
    setNotice(error ? { kind: 'error', text: error } : { kind: 'info', text: 'Your account and everything under it are gone.' })
  }

  return (
    <div className="simple-page" data-testid="profile-page">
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
        <a href="#/games" className="nav-link" data-testid="nav-games">
          Games
        </a>
        <span className="header-end">
          <AccountChip />
        </span>
      </header>
      <main className="simple-page-body profile-body">
        <h1>Profile</h1>
        {session.status === 'off' && (
          <p data-testid="profile-off">Accounts aren’t set up on this deployment, so progress stays in this browser.</p>
        )}
        {session.status === 'loading' && <p data-testid="profile-loading">Checking your session…</p>}
        {session.status === 'out' && (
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
          </section>
        )}
        {session.status === 'in' && (
          <section className="profile-card" data-testid="profile-signed-in" aria-labelledby="profile-account-title">
            <h2 id="profile-account-title">Your account</h2>
            <p className="profile-email-line" data-testid="profile-email">
              {session.user.email ?? 'Signed in'}
            </p>
            <p>Your progress is saved to this account after every change, and this browser keeps a copy.</p>
            <div className="profile-actions">
              <button type="button" className="btn-secondary" data-testid="signout" onClick={() => void signOut()}>
                Sign out
              </button>
              <button type="button" className="btn-danger" data-testid="delete-account" onClick={() => confirmRef.current?.showModal()}>
                Delete my account
              </button>
            </div>
            <Connections userId={session.user.id} onNotice={setNotice} />
            <dialog ref={confirmRef} className="progress-dialog" data-testid="delete-account-dialog" aria-labelledby="delete-account-title">
              <h2 id="delete-account-title">Delete your account?</h2>
              <p>This removes your account, your progress and your connected games from the server. This browser keeps its own copy until you reset it. It can’t be undone.</p>
              <div className="progress-dialog-actions">
                <button type="button" className="btn-secondary" data-testid="delete-account-cancel" autoFocus onClick={() => confirmRef.current?.close()}>
                  Cancel
                </button>
                <button type="button" className="btn-danger" data-testid="delete-account-confirm" onClick={() => void remove()}>
                  Delete
                </button>
              </div>
            </dialog>
          </section>
        )}
        {notice && (
          <p className="profile-notice" role="status" data-testid="profile-notice" data-kind={notice.kind}>
            {notice.text}
          </p>
        )}
      </main>
    </div>
  )
}

type Notice = { kind: 'info' | 'error'; text: string } | null

const errorText = (e: unknown): string => (e instanceof ApiError ? e.message : 'Something went wrong; try again.')
const syncedText = (c: Connection): string => {
  if (c.last_error) return `last sync failed: ${c.last_error}`
  if (!c.last_synced_at) return 'not synced yet'
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(c.last_synced_at)) / 60_000))
  return mins < 1 ? 'synced just now' : mins < 60 ? `synced ${mins} min ago` : `synced ${Math.round(mins / 60)} h ago`
}

/** The connected sites (profiles 02): Lichess by its own sign-in, Chess.com by username; Disconnect forgets the games. */
function Connections({ userId, onNotice }: { userId: string; onNotice: (n: Notice) => void }) {
  const { connections, loading, reload } = useConnections(userId)
  const [chesscomName, setChesscomName] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const lichess = connections.find((c) => c.platform === 'lichess') ?? null
  const chesscom = connections.find((c) => c.platform === 'chesscom') ?? null

  // Back from Lichess: finish the PKCE flow once, then clean the URL.
  const callbackDone = useRef(false)
  useEffect(() => {
    const callback = parseCallback(location.search)
    if (callback === null || callbackDone.current) return
    callbackDone.current = true
    history.replaceState(null, '', `${location.pathname}#/profile`)
    setBusy('lichess')
    void (async () => {
      const result = await finishLichessConnect(callback)
      if ('error' in result) {
        onNotice({ kind: 'error', text: result.error })
      } else {
        try {
          const { connection } = await connectLichess(result.token)
          onNotice({ kind: 'info', text: `Lichess connected as ${connection.username}.` })
          reload()
        } catch (e) {
          onNotice({ kind: 'error', text: errorText(e) })
        }
      }
      setBusy(null)
    })()
  }, [onNotice, reload])

  const addChesscom = async (e: FormEvent) => {
    e.preventDefault()
    const name = chesscomName.trim()
    if (name === '' || busy) return
    setBusy('chesscom')
    try {
      const { connection } = await connectChesscom(name)
      onNotice({ kind: 'info', text: `Chess.com connected as ${connection.username}.` })
      setChesscomName('')
      reload()
    } catch (err) {
      onNotice({ kind: 'error', text: errorText(err) })
    }
    setBusy(null)
  }

  const remove = async (platform: Connection['platform']) => {
    setBusy(platform)
    try {
      await disconnect(platform)
      onNotice({ kind: 'info', text: `${PLATFORM_LABEL[platform]} disconnected; its games are forgotten.` })
      reload()
    } catch (err) {
      onNotice({ kind: 'error', text: errorText(err) })
    }
    setBusy(null)
  }

  return (
    <section className="profile-connections" data-testid="profile-connections" aria-labelledby="connections-title">
      <h3 id="connections-title">Connected sites</h3>
      <p className="profile-connections-intro">
        Your rated blitz, rapid and classical games are read from the sites’ public data and matched against your openings. Nothing is ever posted.
      </p>
      <ul className="connection-list">
        <li className="connection" data-testid="connection-lichess" data-connected={lichess !== null}>
          <div className="connection-head">
            <span className="connection-name">Lichess</span>
            {lichess ? (
              <span className="connection-user" data-testid="connection-lichess-user">
                {lichess.username}
                {lichess.verified && <span className="connection-verified"> · verified</span>}
              </span>
            ) : (
              <span className="connection-user">not connected</span>
            )}
          </div>
          <div className="connection-actions">
            {lichess ? (
              <>
                <span className="connection-status" data-testid="connection-lichess-status">
                  {syncedText(lichess)}
                </span>
                <button type="button" className="btn-secondary" data-testid="disconnect-lichess" disabled={busy !== null} onClick={() => void remove('lichess')}>
                  Disconnect
                </button>
              </>
            ) : (
              <button type="button" className="btn-primary" data-testid="connect-lichess" disabled={busy !== null || loading} onClick={() => void startLichessConnect()}>
                {busy === 'lichess' ? 'Connecting…' : 'Connect Lichess'}
              </button>
            )}
          </div>
        </li>
        <li className="connection" data-testid="connection-chesscom" data-connected={chesscom !== null}>
          <div className="connection-head">
            <span className="connection-name">Chess.com</span>
            {chesscom ? (
              <span className="connection-user" data-testid="connection-chesscom-user">
                {chesscom.username}
              </span>
            ) : (
              <span className="connection-user">not connected</span>
            )}
          </div>
          <div className="connection-actions">
            {chesscom ? (
              <>
                <span className="connection-status" data-testid="connection-chesscom-status">
                  {syncedText(chesscom)}
                </span>
                <button type="button" className="btn-secondary" data-testid="disconnect-chesscom" disabled={busy !== null} onClick={() => void remove('chesscom')}>
                  Disconnect
                </button>
              </>
            ) : (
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
                  value={chesscomName}
                  onChange={(e) => setChesscomName(e.target.value)}
                />
                <button type="submit" className="btn-primary" data-testid="connect-chesscom" disabled={busy !== null || chesscomName.trim() === ''}>
                  {busy === 'chesscom' ? 'Connecting…' : 'Connect'}
                </button>
              </form>
            )}
          </div>
        </li>
      </ul>
    </section>
  )
}
