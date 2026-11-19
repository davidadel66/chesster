import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { checkDueOnReturn, syncDueOnVisit } from '../games/sync'
import type { KnownSync } from '../games/sync'
import type { AccountStore } from './accountData'
import { syncInFlight, syncNow } from './connections'
import type { Session } from './session'

/**
 * The sync on visit (ADR 0004, amended by ADR 0010): on each page load and sign-in, once the store's connections
 * are read, a signed-in visitor whose connected sites are stale gets one background sync; when the tab is shown
 * again and what it knows says a site went stale, the sync is posted directly, with no read first (the server's
 * throttle answers if another tab got there first). Root holds it and passes it down; the Games and Profile pages
 * show "Syncing…" while it runs. Its answer is applied to the store (`applySync`), so a sync that changed nothing
 * causes no read. A throttled answer counts as fresh; a failure is a message, shown in place.
 */
export interface VisitSync {
  status: 'idle' | 'syncing' | 'done' | 'error'
  message: string | null // the failure, when status is 'error'
  failedAt: number | null // when it failed (a later sync of any site spends the message: `visitFailure`)
  settled: boolean // this account's first check (and its sync, if one was due) has finished: the analysis queue may start
}

const IDLE = { status: 'idle', message: null, failedAt: null } as const
export const VISIT_IDLE: VisitSync = { ...IDLE, settled: false }

// Back from Lichess's sign-in, the Profile page connects the site and syncs it itself; a visit sync beside it
// would only make that first sync wait out the server's minute. Read once, before Profile cleans the URL.
const lichessReturn = typeof window !== 'undefined' && new URLSearchParams(location.search).get('connect') === 'lichess'

export function useVisitSync(session: Session, account: Pick<AccountStore, 'connections' | 'applySync' | 'reload'>): VisitSync {
  // Tagged with the account it ran for: after a sign-out (or in as someone else) it reads as idle.
  // `settledFor`: the sign-in whose first check settled (a session object lasts one sign-in), so signing in again waits for its own.
  const [state, setState] = useState<Omit<VisitSync, 'settled'> & { userId: string | null; settledFor: Session | null }>({ ...IDLE, userId: null, settledFor: null })
  const checkedFor = useRef<string | null>(null) // the account whose first check has run
  const runs = useRef(0) // only the latest sync lands (signing out and back in starts another)
  const busy = useRef<number | null>(null) // the sync under way: a tab's return waits it out
  const known = useRef<KnownSync | null>(null) // what the first check or the last sync learned, for the tab's return
  const { connections, applySync, reload } = account

  /** One sync: Syncing, then its answer applied to the store, or its failure. Each starts from idle, so one cut off by a sign-out leaves nothing behind. */
  const sync = async (signedIn: Session & { status: 'in' }) => {
    const { id } = signedIn.user
    const run = ++runs.current
    busy.current = run
    const current = () => runs.current === run
    const settle = (next: Partial<VisitSync>) => {
      if (current()) setState((s) => ({ userId: id, ...IDLE, ...next, settledFor: next.status === 'syncing' ? s.settledFor : signedIn }))
    }
    settle({ status: 'syncing' })
    try {
      const answer = await syncNow()
      if (current()) applySync(answer)
      settle({ status: 'done' })
    } catch (e) {
      settle({ status: 'error', message: e instanceof Error ? e.message : 'something went wrong', failedAt: Date.now() })
      if (current()) reload('games') // no answer: the sync may have stored games before it failed
    }
    // Timed by its finish on this tab's clock, not the server's times: a skewed clock can't make every return due.
    if (current()) known.current = { syncedAt: [], checkedAt: Date.now() }
    if (busy.current === run) busy.current = null
  }

  /** The first check of a sign-in, decided from the store's connections once they are read. */
  const firstCheck = useEffectEvent(() => {
    if (session.status !== 'in') {
      if (session.status === 'out') {
        checkedFor.current = null
        runs.current++
        busy.current = null
        known.current = null
      }
      return
    }
    const { id } = session.user
    if (checkedFor.current === id) return
    const settle = () => setState((s) => ({ ...(s.userId === id ? s : { ...IDLE, userId: id }), settledFor: session }))
    // Back from Lichess, Profile's connect syncs instead: it counts as this tab's sync.
    if (lichessReturn && checkedFor.current === null && runs.current === 0) {
      checkedFor.current = id
      known.current = { syncedAt: [], checkedAt: Date.now() }
      return settle()
    }
    if (connections.status === 'loading') return
    // A failed read: the pages show it, with their Retry; the check runs when a read lands.
    if (connections.status === 'error') return settle()
    checkedFor.current = id
    const now = Date.now()
    known.current = { syncedAt: connections.value.map((c) => c.last_synced_at), checkedAt: now }
    if (syncDueOnVisit(connections.value, now)) void sync(session)
    else settle()
  })
  useEffect(() => firstCheck(), [session, connections.status])

  /** A tab coming back into view is a visit too, when what it knows says a site has gone stale since. */
  const onReturn = useEffectEvent(() => {
    if (session.status !== 'in' || document.visibilityState !== 'visible') return
    // The connections never loaded: read them again; the first check runs when they land.
    if (connections.status === 'error') return reload('connections')
    if (checkedFor.current !== session.user.id || busy.current !== null || syncInFlight()) return
    const now = Date.now()
    // Both must say so: the tab's own memory (a skewed clock can't make every return due) and the store's
    // connections (a Refresh or a Profile sync since, or nothing connected, means there is nothing to do).
    if (checkDueOnReturn(known.current, now) && connections.status === 'done' && syncDueOnVisit(connections.value, now)) void sync(session)
  })
  useEffect(() => {
    const listener = () => onReturn()
    document.addEventListener('visibilitychange', listener)
    return () => document.removeEventListener('visibilitychange', listener)
  }, [])

  const userId = session.status === 'in' ? session.user.id : null
  if (userId === null || state.userId !== userId) return VISIT_IDLE
  return { status: state.status, message: state.message, failedAt: state.failedAt, settled: state.settledFor === session }
}
