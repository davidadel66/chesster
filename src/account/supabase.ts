import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * The Supabase client (profiles spec): built from the publishable URL and anon key in the environment; null
 * when they're unset, in which case the app has no account features and works in the browser alone. Auth uses
 * the PKCE flow so a sign-in returns with `?code=` (not a hash fragment, which would collide with `#/` routes).
 * The library is its own chunk (ui-ux 20): the client is made on first use (the session's first subscriber, on
 * every page, which also completes a sign-in's return), so the landing paints without downloading it.
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

interface ClientConfig {
  url: string
  anonKey: string
}

const config: ClientConfig | null = url && anonKey ? { url, anonKey } : null

/** Whether accounts are set up here, known at once (before the client's chunk arrives). */
export const accountsConfigured: boolean = config !== null

/**
 * A getter of the one client: null at once with no config, else the client `make` builds, made once and shared;
 * a make that failed (its chunk didn't arrive) is tried again by the next call.
 */
export function lazyClient<C>(config: ClientConfig | null, make: (config: ClientConfig) => Promise<C>): () => Promise<C | null> {
  let client: Promise<C> | null = null
  return () => {
    if (config === null) return Promise.resolve(null)
    client ??= make(config).catch((cause: unknown) => {
      client = null
      throw cause
    })
    return client
  }
}

/** The client, or null with accounts off; rejects when its chunk can't be loaded. */
export const getSupabase: () => Promise<SupabaseClient | null> = lazyClient(config, async ({ url, anonKey }) => {
  const { createClient } = await import('@supabase/supabase-js')
  return createClient(url, anonKey, { auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true } })
})

/** The auth service's health check, and the publishable key it wants (null with accounts off). */
export const authHealth: { url: string; apikey: string } | null = config ? { url: `${config.url.replace(/\/+$/, '')}/auth/v1/health`, apikey: config.anonKey } : null

/** Where a sign-in returns to: the profile page of this deployment. */
export const profileReturnUrl = (): string => `${location.origin}${location.pathname}#/profile`
