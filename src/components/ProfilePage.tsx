import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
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
