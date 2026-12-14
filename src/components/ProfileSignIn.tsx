import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { emailProblem } from '../account/profileView'
import { signInWithEmail, signInWithGoogle } from '../account/session'
import { AnimatedBoard } from '../gallery/AnimatedBoard'
import { prefersReducedMotion } from '../motion'
import { GoogleLogo, Spinner } from './ProfileBits'
import { Icon } from './profileIcons'
import { useWidth } from './useWidth'

export interface Notice {
  kind: 'info' | 'error'
  text: string
}

/** Signed out (`#/profile`): Google first, an email link second; beside them the tilted board, quietly. */
export function SignIn({ farewell }: { farewell: Notice | null }) {
  const [email, setEmail] = useState('')
  const [problem, setProblem] = useState<string | null>(null) // shown once the field is left or sent
  // The page's own notice, once it has one; until then the farewell of an account just deleted.
  const [own, setNotice] = useState<Notice | null | undefined>(undefined)
  const notice = own === undefined ? farewell : own
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState<{ to: string; again: 'idle' | 'sending' | 'sent' } | null>(null)

  const send = async (address: string): Promise<boolean> => {
    const error = await signInWithEmail(address)
    setNotice(error ? { kind: 'error', text: error } : null)
    return error === null
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const found = emailProblem(email)
    setProblem(found)
    if (found !== null || sending) return
    const address = email.trim()
    setSending(true)
    setNotice(null)
    const ok = await send(address)
    setSending(false)
    if (ok) setSent({ to: address, again: 'idle' })
  }

  const resend = async () => {
    if (sent === null || sent.again === 'sending') return
    setSent({ ...sent, again: 'sending' })
    const ok = await send(sent.to)
    setSent({ to: sent.to, again: ok ? 'sent' : 'idle' })
  }

  return (
    <main className="pf-signin" data-testid="profile-signed-out" aria-labelledby="pf-signin-title">
      <section className="pf-signin-panel">
        <h1 id="pf-signin-title" className="pf-title">
          Sign in
        </h1>
        <ul className="pf-perks" aria-label="With an account">
          <li>
            <span className="pf-perk-icon">{Icon.sync}</span>Synced
          </li>
          <li>
            <span className="pf-perk-icon">{Icon.check}</span>Games analysed
          </li>
          <li>
            <span className="pf-perk-icon pf-perk-flame">{Icon.flame}</span>Streak kept
          </li>
        </ul>
        {sent === null ? (
          <>
            <GoogleButton onProblem={(text) => setNotice(text === null ? null : { kind: 'error', text })} />
            <div className="pf-or">
              <span>or</span>
            </div>
            <form className="pf-email" onSubmit={submit} noValidate>
              <div className="pf-email-row">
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
                  aria-invalid={problem !== null || undefined}
                  aria-describedby={problem !== null ? 'profile-email-problem' : undefined}
                  disabled={sending}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    if (problem !== null) setProblem(emailProblem(e.target.value))
                  }}
                  onBlur={() => email.trim() !== '' && setProblem(emailProblem(email))}
                />
                <button type="submit" className="btn-secondary pf-send" data-testid="signin-email-send" disabled={sending || email.trim() === ''}>
                  {sending ? (
                    <>
                      <Spinner /> Sending…
                    </>
                  ) : (
                    'Send link'
                  )}
                </button>
              </div>
              {problem !== null && (
                <p className="pf-field-problem" id="profile-email-problem" data-testid="signin-email-problem">
                  {problem}
                </p>
              )}
            </form>
          </>
        ) : (
          <div className="pf-sent" role="status" data-testid="signin-sent">
            <span className="pf-sent-icon">{Icon.mail}</span>
            <div className="pf-sent-text">
              <strong>Check your inbox</strong>
              <span data-testid="signin-sent-to">{sent.to}</span>
            </div>
            <div className="pf-sent-actions">
              <button type="button" className="pf-link" data-testid="signin-resend" disabled={sent.again === 'sending'} onClick={() => void resend()}>
                {sent.again === 'sending' ? 'Sending…' : sent.again === 'sent' ? 'Sent again' : 'Resend'}
              </button>
              <button
                type="button"
                className="pf-link"
                data-testid="signin-change"
                onClick={() => {
                  setSent(null)
                  setNotice(null)
                }}
              >
                Change email
              </button>
            </div>
          </div>
        )}
        {notice && <NoticeLine testId="profile-notice" notice={notice} />}
      </section>
      <SignInVisual />
    </main>
  )
}

/**
 * Google's light-theme sign-in button, per Google's branding guidelines
 * (https://developers.google.com/identity/branding-guidelines, read 2026-11-10): white fill, a 1px #747775
 * stroke inside the edge, the standard-colour "G" (never monochrome, never resized off its bundle sizes),
 * 12px before the logo, 10px between logo and text, 12px after the text, Google Sans Medium 14/20 in #1F1F1F
 * (Google Sans isn't bundled here, so it falls back to Roboto, then Inter), 40px high (Google's standard size; only the
 * width stretches, which keeps the logo's aspect), and the wording "Continue with Google".
 */
function GoogleButton({ onProblem }: { onProblem: (text: string | null) => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <button
      type="button"
      className="pf-google"
      data-testid="signin-google"
      aria-busy={busy || undefined}
      disabled={busy}
      onClick={() => {
        setBusy(true)
        // The account service is probed first: when it doesn't answer, the page says so and the button is free again.
        void signInWithGoogle()
          .then(onProblem)
          .finally(() => setBusy(false))
      }}
    >
      <span className="pf-google-inner">
        <GoogleLogo />
        <span className="pf-google-text">Continue with Google</span>
      </span>
    </button>
  )
}

// The Italian's first twelve plies, looped on the tilted board. The visual is decorative (aria-hidden): its
// My Games figures below are placeholders, not anyone's data.
const LINE = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'c2c3', 'g8f6', 'd2d4', 'e5d4', 'c3d4', 'c5b4']
const PLY_MS = 1400
const HOLD_MS = 3200

function BoardLoop({ size }: { size: number }) {
  const [reduced] = useState(prefersReducedMotion)
  const [{ played, cycle }, set] = useState({ played: reduced ? LINE.length : 0, cycle: 0 })
  useEffect(() => {
    if (reduced) return
    const atEnd = played >= LINE.length
    const timer = setTimeout(() => set(atEnd ? { played: 0, cycle: cycle + 1 } : { played: played + 1, cycle }), atEnd ? HOLD_MS : PLY_MS)
    return () => clearTimeout(timer)
  }, [played, cycle, reduced])
  return <AnimatedBoard key={cycle} moves={LINE} played={played} size={size} upright />
}

/** The decorative side: the landing's tilted board, a "Synced" chip and a My Games card, toned down. */
function SignInVisual() {
  const [ref, width] = useWidth(520)
  const board = Math.round(Math.min(340, Math.max(220, width - 180)))
  return (
    <div className="pf-signin-visual" ref={ref} aria-hidden="true">
      <div className="hero-visual pf-hero" style={{ height: board + 120 }}>
        <div className="hero-shadow" />
        <div className="hero-board">
          <BoardLoop size={board} />
        </div>
      </div>
      <div className="pf-float pf-float-sync">
        <span className="pf-live-dot" />
        Synced
      </div>
      <div className="pf-float pf-float-games">
        <div className="pf-float-head">
          <span>Your games</span>
          <strong>87%</strong>
        </div>
        <div className="pf-teaser">
          {[
            ['book', '9', 'Book', 9],
            ['after-book', '91%', 'After book', 8],
            ['middlegame', '84%', 'Middle', 18],
            ['endgame', '77%', 'End', 11],
          ].map(([k, v, label, grow]) => (
            <div key={k} className={`pf-teaser-seg pf-seg-${k}`} style={{ flexGrow: grow as number }}>
              <strong>{v}</strong>
              <span>{label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function NoticeLine({ testId, notice }: { testId: string; notice: Notice }) {
  return (
    <p className="pf-notice" role={notice.kind === 'error' ? 'alert' : 'status'} data-testid={testId} data-kind={notice.kind}>
      {notice.text}
    </p>
  )
}
