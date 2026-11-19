/**
 * The browser's side of a sync in small calls (fast-sync 08): a first sync, or the re-read, comes a chunk a call,
 * and the server's answer says `more` while chunks are left. The loop posts again at once, handing each answer
 * to `apply` (the store merges its games, so the newest show while the older ones are still coming). It stops
 * when the server has no more, after SYNC_CALLS_MAX calls (the next visit carries on: the server keeps the
 * place), when `going` says no (a sign-out), or on a call that throws (which it lets through).
 */
export const SYNC_CALLS_MAX = 40

interface Answer<C> {
  connections: C[]
  added: number
  skipped: boolean
  more?: boolean
}

/** A sync as a whole: the last answer's connections, the games added over every call; `skipped` when the server worked nothing at all. */
export interface SyncTotal<C> {
  connections: C[]
  added: number
  skipped: boolean
}

export async function syncLoop<C, A extends Answer<C>>(post: () => Promise<A>, apply: (answer: A) => void, going: () => boolean = () => true): Promise<SyncTotal<C>> {
  const total: SyncTotal<C> = { connections: [], added: 0, skipped: true }
  for (let calls = 0; calls < SYNC_CALLS_MAX; calls++) {
    const answer = await post()
    if (!going()) break
    apply(answer)
    total.connections = answer.connections
    total.added += answer.added
    total.skipped &&= answer.skipped
    if (answer.more !== true || !going()) break
  }
  return total
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * What a sync under way reads: "Syncing · Oct 2026" while a first sync's chunks come (`next`: the month the call
 * in flight reads, 'YYYY/MM', as the last answer named it), else `plain`. The whole of the progress text.
 */
export function syncingText(next: string | undefined, plain = 'Syncing…'): string {
  const m = /^(\d{4})\/(\d{2})$/.exec(next ?? '')
  const month = m ? MONTHS[Number(m[2]) - 1] : undefined
  return m && month ? `Syncing · ${month} ${m[1]}` : plain
}
