import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * The Supabase client (profiles spec): built from the publishable URL and anon key in the environment; null
 * when they're unset, in which case the app has no account features and works in the browser alone. Auth uses
 * the PKCE flow so a sign-in returns with `?code=` (not a hash fragment, which would collide with `#/` routes).
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabase: SupabaseClient | null =
  url && anonKey ? createClient(url, anonKey, { auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true } }) : null

/** Where a sign-in returns to: the profile page of this deployment. */
export const profileReturnUrl = (): string => `${location.origin}${location.pathname}#/profile`
