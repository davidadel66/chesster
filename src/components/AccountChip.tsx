import { useSession } from '../account/session'

/** The header's account chip: "Sign in" when signed out, "Profile" when signed in (both open the profile page); nothing without Supabase. */
export function AccountChip({ current = false }: { current?: boolean }) {
  const session = useSession()
  if (session.status === 'off' || session.status === 'loading') return null
  const signedIn = session.status === 'in'
  return (
    <a
      href="#/profile"
      className="nav-link account-chip"
      data-testid="account-chip"
      data-state={signedIn ? 'in' : 'out'}
      title={signedIn ? (session.user.email ?? undefined) : undefined}
      aria-current={current ? 'page' : undefined}
    >
      {signedIn ? 'Profile' : 'Sign in'}
    </a>
  )
}
