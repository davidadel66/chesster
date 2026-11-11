import { useSyncExternalStore } from 'react'
import type { Session as SupabaseSession } from '@supabase/supabase-js'
import { profileReturnUrl, supabase } from './supabase'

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

let current: Session = supabase ? { status: 'loading' } : { status: 'off' }
const listeners = new Set<() => void>()
let started = false

const fromSupabase = (s: SupabaseSession | null): Session =>
  s === null ? { status: 'out' } : {
        status: 'in',
        user: { id: s.user.id, email: s.user.email ?? null, name: metaName(s.user.user_metadata), createdAt: s.user.created_at ?? null },
      }

function set(next: Session): void {
  // One session object per sign-in (the visit sync's `settled` is tied to it): a later change to the user's
  // name or email shows on the next load.
  if (next.status === current.status && (next.status !== 'in' || (current.status === 'in' && current.user.id === next.user.id))) return
  current = next
  for (const l of listeners) l()
}

function start(): void {
  if (started || !supabase) return
  started = true
  void supabase.auth.getSession().then(({ data }) => set(fromSupabase(data.session)))
  supabase.auth.onAuthStateChange((_event, s) => set(fromSupabase(s)))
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

export async function signInWithGoogle(): Promise<void> {
  if (!supabase) return
  await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: profileReturnUrl() } })
}

/** Sends the magic link; resolves to an error message, or null. */
export async function signInWithEmail(email: string): Promise<string | null> {
  if (!supabase) return 'Accounts are not set up here.'
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: profileReturnUrl() } })
  return error ? error.message : null
}

export async function signOut(): Promise<void> {
  await supabase?.auth.signOut()
}

/** Deletes the account and everything under it (the database function), then signs out locally. */
export async function deleteAccount(): Promise<string | null> {
  if (!supabase) return 'Accounts are not set up here.'
  const { error } = await supabase.rpc('delete_account')
  if (error) return error.message
  await supabase.auth.signOut({ scope: 'local' })
  return null
}

/** The user's access token for the API functions (tickets 02–03); null when signed out. */
export async function accessToken(): Promise<string | null> {
  if (!supabase) return null
  const { data } = await supabase.auth.getSession()
  return data.session?.access_token ?? null
}
