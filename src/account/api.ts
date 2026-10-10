import { accessToken } from './session'

/**
 * The app's own API (the Vercel functions under /api): JSON in and out, with the account's access token.
 * Resolves to the parsed body, or throws an ApiError carrying the server's message.
 */
export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}, fetchImpl: typeof fetch = fetch): Promise<T> {
  const token = await accessToken()
  if (token === null) throw new ApiError(401, 'sign in first')
  let res: Response
  try {
    res = await fetchImpl(path, {
      method: init.method ?? 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    })
  } catch {
    throw new ApiError(0, 'The server did not answer')
  }
  const body = (await res.json().catch(() => ({}))) as { error?: string } & T
  if (!res.ok) throw new ApiError(res.status, body.error ?? `request failed (${res.status})`)
  return body
}
