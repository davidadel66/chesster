import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import { HttpError } from './http'

/**
 * What the functions need from the outside, as one object so tests can hand in fakes: a Supabase client with
 * the service role (bypasses row-level security; server-only), fetch, and the clock.
 */
export interface Deps {
  supabase: SupabaseClient
  fetch: typeof fetch
  now: () => number
}

let cached: Deps | null = null
export function defaultDeps(): Deps {
  if (cached) return cached
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new HttpError(500, 'the server is missing its Supabase configuration')
  cached = { supabase: createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }), fetch, now: Date.now }
  return cached
}

/** The signed-in user behind a bearer token, checked with Supabase; a 401 otherwise. */
export async function userOf(deps: Deps, token: string): Promise<{ id: string; email: string | null }> {
  const { data, error } = await deps.supabase.auth.getUser(token)
  if (error || !data.user) throw new HttpError(401, 'sign in first')
  return { id: data.user.id, email: data.user.email ?? null }
}
