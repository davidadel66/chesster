/**
 * Supabase's failures as the page says them (ui-ux 04): one short line, never the raw message. `link` is the
 * email sign-in link being sent; `load` is a read of the account's connections or games; `delete` is Delete
 * account.
 */
export type ProblemKind = 'link' | 'load' | 'delete'

export const DELETE_FAILED = 'Couldn’t delete the account. Try again.'

/** What failed, when the failure is neither "offline" nor a rate limit; null: the page's own title already says it. */
const FAILED: Record<ProblemKind, string | null> = {
  link: 'Couldn’t send the link. Try again.',
  load: null,
  delete: DELETE_FAILED,
}

/** A failure as Supabase reports it: its message, and the HTTP status when it has one (0: no answer). */
export interface RawProblem {
  message: string
  status?: number
}

export const OFFLINE = 'Accounts are offline right now'

// The fetch's own words when no answer came: Chrome, Safari, Firefox, Node.
const NO_ANSWER = /failed to fetch|load failed|networkerror|fetch failed/i
// GoTrue's rate limits: 429, "you can only request this after 42 seconds", "Email rate limit exceeded".
const RATE_LIMIT = /only request this after|rate limit/i

/** A gateway answering for a service behind it that is down: 502–504, and Cloudflare's 520–530. */
const gatewayDown = (status: number): boolean => (status >= 502 && status <= 504) || (status >= 520 && status <= 530)

/**
 * The short line for a failure, or null for none: no answer (or a gateway's for a service that is down) is
 * "Accounts are offline right now"; a rate limit asks for a minute; anything else is "Couldn't send the link"
 * for the link, "Couldn't delete the account" for Delete account, and nothing for a read (its title already says
 * it didn't load).
 */
export function accountProblem(kind: ProblemKind, raw: RawProblem | null): string | null {
  if (raw === null) return null
  const { message, status } = raw
  if (status === 0 || (status !== undefined && gatewayDown(status)) || NO_ANSWER.test(message)) return OFFLINE
  if (status === 429 || RATE_LIMIT.test(message)) return 'Wait a minute, then try again'
  return FAILED[kind]
}

/** A failed read's line: its title ("Didn't load"), then " · " and why, when that is short to say (`accountProblem`). */
export function problemLine(title: string, message: string): string {
  const problem = accountProblem('load', { message })
  return problem === null ? title : `${title} · ${problem}`
}
