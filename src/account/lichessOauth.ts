/**
 * Connecting Lichess (profiles spec, ticket 02): Lichess's OAuth 2 PKCE flow, run in the browser with no
 * client secret. We send the user to Lichess with a code challenge; Lichess comes back to `redirectUri` with
 * a code and our state; we trade the code for an access token (with the verifier) and hand the token to
 * /api/connect/lichess, which asks Lichess whose it is. The pure parts are tested; the browser bits are thin.
 */
export const LICHESS_AUTHORIZE = 'https://lichess.org/oauth'
export const LICHESS_TOKEN = 'https://lichess.org/api/token'
const STORAGE = 'chess-tree:lichess-oauth' // sessionStorage: the verifier and state while Lichess has the user

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~'

/** A PKCE code verifier: 64 characters from the unreserved set, from the given random bytes. */
export function verifierFrom(bytes: Uint8Array): string {
  return Array.from(bytes.slice(0, 64), (b) => ALPHABET[b % ALPHABET.length]).join('')
}

export const base64url = (bytes: ArrayBuffer | Uint8Array): string => {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let s = ''
  for (const b of arr) s += String.fromCharCode(b)
  return btoa(s).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
}

/** The S256 challenge of a verifier (WebCrypto). */
export async function challengeOf(verifier: string, subtle: SubtleCrypto = crypto.subtle): Promise<string> {
  const digest = await subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64url(digest)
}

export function authorizeUrl(p: { clientId: string; redirectUri: string; challenge: string; state: string }): string {
  const q = new URLSearchParams({
    response_type: 'code',
    client_id: p.clientId,
    redirect_uri: p.redirectUri,
    code_challenge_method: 'S256',
    code_challenge: p.challenge,
    state: p.state,
  })
  return `${LICHESS_AUTHORIZE}?${q}`
}

/** The code and state Lichess sent back, when the current URL is its callback (`?connect=lichess&code=…&state=…`). */
export function parseCallback(search: string): { code: string; state: string } | null {
  const q = new URLSearchParams(search)
  if (q.get('connect') !== 'lichess') return null
  const code = q.get('code')
  const state = q.get('state')
  return code && state ? { code, state } : null
}

/**
 * What went wrong, in plain words, when Lichess came back without a code (`?connect=lichess&error=…`): the
 * user said no, or Lichess refused. Null when the URL is no such return.
 */
export function callbackError(search: string): string | null {
  const q = new URLSearchParams(search)
  const error = q.get('error')
  if (q.get('connect') !== 'lichess' || !error) return null
  if (error === 'access_denied') return 'Lichess sign-in was cancelled.'
  const description = q.get('error_description')
  return description ? `Lichess sign-in failed: ${description}` : `Lichess sign-in failed (${error}); try again.`
}

/** Our redirect URI: this deployment's root with the marker, no fragment (OAuth forbids one). */
export const redirectUri = (): string => `${location.origin}${location.pathname}?connect=lichess`

/** Starts the flow: remembers the verifier and state for this tab, then sends the user to Lichess. */
export async function startLichessConnect(): Promise<void> {
  const bytes = crypto.getRandomValues(new Uint8Array(64))
  const verifier = verifierFrom(bytes)
  const state = base64url(crypto.getRandomValues(new Uint8Array(16)))
  sessionStorage.setItem(STORAGE, JSON.stringify({ verifier, state }))
  location.assign(authorizeUrl({ clientId: location.origin, redirectUri: redirectUri(), challenge: await challengeOf(verifier), state }))
}

/** Forgets the verifier and state this tab remembered (a sign-in that came back without a code). */
export const forgetLichessConnect = (): void => sessionStorage.removeItem(STORAGE)

/**
 * Finishes the flow on return: checks the state, trades the code for the token. Resolves to the access token,
 * or an error message. Clears what the tab remembered either way.
 */
export async function finishLichessConnect(callback: { code: string; state: string }, fetchImpl: typeof fetch = fetch): Promise<{ token: string } | { error: string }> {
  const stored = sessionStorage.getItem(STORAGE)
  sessionStorage.removeItem(STORAGE)
  if (!stored) return { error: 'The Lichess sign-in did not start in this tab; try again.' }
  const { verifier, state } = JSON.parse(stored) as { verifier: string; state: string }
  if (state !== callback.state) return { error: 'The Lichess sign-in did not match; try again.' }
  let res: Response
  try {
    res = await fetchImpl(LICHESS_TOKEN, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', code: callback.code, code_verifier: verifier, redirect_uri: redirectUri(), client_id: location.origin }),
    })
  } catch {
    return { error: 'Lichess did not answer; try again.' }
  }
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; error_description?: string }
  if (!res.ok || !body.access_token) return { error: body.error_description ?? 'Lichess did not accept the sign-in; try again.' }
  return { token: body.access_token }
}
