import { useSession } from '../account/session'

/** The headers' account chip: "Sign in" when signed out, the account's initial when signed in; nothing without Supabase. */
export function AccountChip() {
  const session = useSession()
  if (session.status === 'off' || session.status === 'loading') return null
  if (session.status === 'out') {
    return (
      <a href="#/profile" className="nav-link account-chip" data-testid="account-chip" data-state="out">
        Sign in
      </a>
    )
  }
  const initial = (session.user.email ?? '?').slice(0, 1).toUpperCase()
  return (
    <a href="#/profile" className="account-chip account-chip--in" data-testid="account-chip" data-state="in" title={session.user.email ?? 'Your profile'} aria-label="Your profile">
      {initial}
    </a>
  )
}
