import { useEffect, useRef, useState } from 'react'
import { syncDueOnVisit } from '../games/sync'
import { loadConnections, syncNow } from './connections'
import type { Session } from './session'

/**
 * The sync on visit (ADR 0004): once per page load and sign-in, a signed-in visitor whose connected sites are
 * stale gets one background sync. Root holds it and passes it down; the Games and Profile pages show
 * "Syncing…" while it runs and reload their reads when `version` moves (a sync that fetched). A throttled
 * answer (the server synced under a minute ago) counts as fresh; a failure is a message, shown in place.
 */
export interface VisitSync {
  status: 'idle' | 'syncing' | 'done' | 'error'
  message: string | null // the failure, when status is 'error'
  failedAt: number | null // when it failed (a later sync of any site spends the message: `visitFailure`)
  version: number // moves each time a visit sync finished and fetched
}

export const VISIT_IDLE: VisitSync = { status: 'idle', message: null, failedAt: null, version: 0 }

// Back from Lichess's sign-in, the Profile page connects the site and syncs it itself; a visit sync beside it
// would only make that first sync wait out the server's minute. Read once, before Profile cleans the URL.
const lichessReturn = typeof window !== 'undefined' && new URLSearchParams(location.search).get('connect') === 'lichess'

export function useVisitSync(session: Session): VisitSync {
  // Tagged with the account it ran for: after a sign-out (or in as someone else) it reads as idle.
  const [state, setState] = useState<VisitSync & { userId: string | null }>({ ...VISIT_IDLE, userId: null })
  const startedFor = useRef<string | null>(null)
  const runs = useRef(0) // only the latest run lands (signing out and back in starts another)
  useEffect(() => {
    if (session.status !== 'in') {
      if (session.status === 'out') {
        startedFor.current = null
        runs.current++
      }
      return
    }
    const { id } = session.user
    if (startedFor.current === id) return
    const first = startedFor.current === null && runs.current === 0
    startedFor.current = id
    if (first && lichessReturn) return
    const run = ++runs.current
    const current = () => runs.current === run
    // Each run starts from idle, so a run cut off by a sign-out never leaves its Syncing (or failure) behind.
    const settle = (next: Partial<VisitSync>) => {
      if (current()) setState((s) => ({ ...s, userId: id, status: 'idle', message: null, failedAt: null, ...next }))
    }
    void (async () => {
      let connections
      try {
        connections = await loadConnections(id)
      } catch {
        settle({}) // the pages show the failed read, with their Retry
        return
      }
      if (!syncDueOnVisit(connections, Date.now())) {
        settle({})
        return
      }
      settle({ status: 'syncing' })
      try {
        const result = await syncNow()
        if (current()) setState((s) => ({ ...s, userId: id, status: 'done', message: null, failedAt: null, version: result.skipped ? s.version : s.version + 1 }))
      } catch (e) {
        settle({ status: 'error', message: e instanceof Error ? e.message : 'something went wrong', failedAt: Date.now() })
      }
    })()
  }, [session])
  const userId = session.status === 'in' ? session.user.id : null
  if (userId === null || state.userId !== userId) return VISIT_IDLE
  return { status: state.status, message: state.message, failedAt: state.failedAt, version: state.version }
}
