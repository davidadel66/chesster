import { useEffect, useRef, useState } from 'react'
import { checkDueOnReturn, syncDueOnVisit } from '../games/sync'
import type { KnownSync } from '../games/sync'
import { loadConnections, syncInFlight, syncNow } from './connections'
import type { Session } from './session'

/**
 * The sync on visit (ADR 0004): on each page load and sign-in, and when the tab is shown again after a site
 * went stale, a signed-in visitor whose connected sites are stale gets one background sync. Root holds it and
 * passes it down; the Games and Profile pages show "Syncing…" while it runs and reload their reads when
 * `version` moves (a sync that fetched). A throttled
 * answer (the server synced under a minute ago) counts as fresh; a failure is a message, shown in place.
 */
export interface VisitSync {
  status: 'idle' | 'syncing' | 'done' | 'error'
  message: string | null // the failure, when status is 'error'
  failedAt: number | null // when it failed (a later sync of any site spends the message: `visitFailure`)
  version: number // moves each time a visit sync finished and fetched
  settled: boolean // this account's first check (and its sync, if one was due) has finished: the analysis queue may start
}

export const VISIT_IDLE: VisitSync = { status: 'idle', message: null, failedAt: null, version: 0, settled: false }

// Back from Lichess's sign-in, the Profile page connects the site and syncs it itself; a visit sync beside it
// would only make that first sync wait out the server's minute. Read once, before Profile cleans the URL.
const lichessReturn = typeof window !== 'undefined' && new URLSearchParams(location.search).get('connect') === 'lichess'

export function useVisitSync(session: Session): VisitSync {
  // Tagged with the account it ran for: after a sign-out (or in as someone else) it reads as idle.
  // `settledFor`: the sign-in whose first check settled (a session object lasts one sign-in), so signing in again waits for its own.
  const [state, setState] = useState<Omit<VisitSync, 'settled'> & { userId: string | null; settledFor: Session | null }>({ ...VISIT_IDLE, userId: null, settledFor: null })
  const startedFor = useRef<string | null>(null)
  const runs = useRef(0) // only the latest run lands (signing out and back in starts another)
  const busy = useRef<number | null>(null) // the run whose check or sync is under way: a tab's return waits it out
  const known = useRef<KnownSync | null>(null) // what the last check or sync learned, for the tab's return
  useEffect(() => {
    if (session.status !== 'in') {
      if (session.status === 'out') {
        startedFor.current = null
        runs.current++
        busy.current = null
        known.current = null
      }
      return
    }
    const { id } = session.user
    // On a return, the state is only touched once a sync starts: a check that finds nothing due (or a failed read)
    // leaves an earlier failure on show.
    const check = (onReturn: boolean) => {
      const run = ++runs.current
      busy.current = run
      const current = () => runs.current === run
      const learn = (next: KnownSync) => {
        if (current()) known.current = next
      }
      // Each run starts from idle, so a run cut off by a sign-out never leaves its Syncing (or failure) behind.
      const settle = (next: Partial<VisitSync>) => {
        if (current()) setState((s) => ({ ...s, userId: id, status: 'idle', message: null, failedAt: null, ...next, settledFor: next.status === 'syncing' ? s.settledFor : session }))
      }
      void (async () => {
        try {
          let connections
          try {
            connections = await loadConnections(id)
          } catch {
            learn({ syncedAt: [], checkedAt: Date.now() }) // a return tries again in 15 minutes, not on every switch
            if (!onReturn) settle({}) // the pages show the failed read, with their Retry
            return
          }
          const now = Date.now()
          learn({ syncedAt: connections.map((c) => c.last_synced_at), checkedAt: now })
          if (!syncDueOnVisit(connections, now)) {
            if (!onReturn) settle({})
            return
          }
          settle({ status: 'syncing' })
          try {
            const result = await syncNow()
            if (current()) setState((s) => ({ ...s, userId: id, status: 'done', message: null, failedAt: null, settledFor: session, version: result.skipped ? s.version : s.version + 1 }))
          } catch (e) {
            settle({ status: 'error', message: e instanceof Error ? e.message : 'something went wrong', failedAt: Date.now() })
          }
          // Timed by its finish on this tab's clock, not the server's times: a skewed clock can't make every return due.
          learn({ syncedAt: [], checkedAt: Date.now() })
        } finally {
          if (busy.current === run) busy.current = null
        }
      })()
    }
    if (startedFor.current !== id) {
      const first = startedFor.current === null && runs.current === 0
      startedFor.current = id
      known.current = null
      // Back from Lichess, Profile's connect syncs instead: it counts as this tab's sync.
      if (first && lichessReturn) {
        known.current = { syncedAt: [], checkedAt: Date.now() }
        setState((s) => ({ ...s, userId: id, settledFor: session }))
      } else check(false)
    }
    // A tab coming back into view is a visit too, when what it knows says a site has gone stale since.
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || busy.current !== null || syncInFlight()) return
      if (checkDueOnReturn(known.current, Date.now())) check(true)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [session])
  const userId = session.status === 'in' ? session.user.id : null
  if (userId === null || state.userId !== userId) return VISIT_IDLE
  return { status: state.status, message: state.message, failedAt: state.failedAt, version: state.version, settled: state.settledFor === session }
}
