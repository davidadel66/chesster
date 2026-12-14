import { useSyncExternalStore } from 'react'
import type { Session as SupabaseSession } from '@supabase/supabase-js'
import { DELETE_FAILED, OFFLINE, accountProblem } from './problems'
import { accountsConfigured, authHealth, getSupabase, profileReturnUrl } from './supabase'

/**
 * The account session as the app sees it: 'off' with no Supabase configured, 'loading' until the stored
 * session is read, then 'out' or 'in' with the user. A small external store, so every header chip and the
 * root read the same value.
 */
export type Session =
  | { status: 'off' }
  | { status: 'loading' }
  | { status: 'out' }
  | { status: 'in'; user: SessionUser }

/** The signed-in user: `name` is the provider's (Google gives one), `createdAt` when the account was made (ISO). */
export interface SessionUser {
  id: string
  email: string | null
  name: string | null
  createdAt: string | null
}

const metaName = (meta: Record<string, unknown> | undefined): string | null => {
  const name = meta?.full_name ?? meta?.name
  return typeof name === 'string' && name.trim() !== '' ? name.trim() : null
}

let current: Session = accountsConfigured ? { status: 'loading' } : { status: 'off' }
const listeners = new Set<() => void>()
let started = false

const fromSupabase = (s: SupabaseSession | null): Session =>
  s === null ? { status: 'out' } : {
        status: 'in',
        user: { id: s.user.id, email: s.user.email ?? null, name: metaName(s.user.user_metadata), createdAt: s.user.created_at ?? null },
      }

function set(next: Session): void {
  // One session object per sign-in: a later change to the user's
  // name or email shows on the next load.
  if (next.status === current.status && (next.status !== 'in' || (current.status === 'in' && current.user.id === next.user.id))) return
  current = next
  for (const l of listeners) l()
}

/**
 * Reads the stored session once the client's chunk is in (ui-ux 20: 'loading' until then, as until the session is
 * read). A chunk that doesn't arrive leaves 'loading', and the next subscriber (the next page's header) tries again.
 */
function start(): void {
  if (started || !accountsConfigured) return
  started = true
  getSupabase().then(
    (supabase) => {
      if (!supabase) return
      void supabase.auth.getSession().then(({ data }) => set(fromSupabase(data.session)))
      supabase.auth.onAuthStateChange((_event, s) => set(fromSupabase(s)))
    },
    () => {
      started = false
    },
  )
}

export function useSession(): Session {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      start()
      return () => listeners.delete(l)
    },
    () => current,
    () => current,
  )
}

/** The current session without subscribing (event handlers). */
export const sessionNow = (): Session => current

const PROBE_MS = 4_000

/**
 * Whether the account service answers (ui-ux 04): its auth health check within 4 s; false on a network error, a
 * timeout or any non-2xx (a paused project's host doesn't even resolve). Asked only on a press or a submit, never
 * on a page load, and never with accounts off.
 */
async function authReachable(): Promise<boolean> {
  if (!authHealth) return false
  try {
    const res = await fetch(authHealth.url, { headers: { apikey: authHealth.apikey }, signal: AbortSignal.timeout(PROBE_MS) })
    return res.ok
  } catch {
    return false
  }
}

/** Leaves for Google's sign-in once the account service answers; resolves to the page's line when it doesn't (no redirect). */
export async function signInWithGoogle(): Promise<string | null> {
  if (!accountsConfigured) return null
  if (!(await authReachable())) return OFFLINE
  const supabase = await getSupabase().catch(() => null)
  if (!supabase) return OFFLINE
  await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: profileReturnUrl() } })
  return null
}

/** Sends the magic link once the account service answers; resolves to the page's short line for a failure, or null. */
export async function signInWithEmail(email: string): Promise<string | null> {
  if (!accountsConfigured) return 'Accounts are not set up here.'
  if (!(await authReachable())) return OFFLINE
  const supabase = await getSupabase().catch(() => null)
  if (!supabase) return OFFLINE
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: profileReturnUrl() } })
  return accountProblem('link', error)
}

export async function signOut(): Promise<void> {
  const supabase = await getSupabase().catch(() => null)
  await supabase?.auth.signOut()
}

/** Deletes the account and everything under it (the database function), then signs out locally. */
export async function deleteAccount(): Promise<string | null> {
  if (!accountsConfigured) return 'Accounts are not set up here.'
  const supabase = await getSupabase().catch(() => null)
  if (!supabase) return OFFLINE
  const { error, status } = await supabase.rpc('delete_account')
  if (error) return accountProblem('delete', { message: error.message, status }) ?? DELETE_FAILED
  await supabase.auth.signOut({ scope: 'local' })
  return null
}

/** The user's access token for the API functions (tickets 02–03); null when signed out. */
export async function accessToken(): Promise<string | null> {
  const supabase = await getSupabase().catch(() => null)
  if (!supabase) return null
  const { data } = await supabase.auth.getSession()
  return data.session?.access_token ?? null
}
