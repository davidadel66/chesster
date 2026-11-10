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
  version: number // moves each time a visit sync finished and fetched
}

export const VISIT_IDLE: VisitSync = { status: 'idle', message: null, version: 0 }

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
    startedFor.current = id
    const run = ++runs.current
    const current = () => runs.current === run
    void (async () => {
      let connections
      try {
        connections = await loadConnections(id)
      } catch {
        return // the pages show the failed read, with their Retry
      }
      if (!current() || !syncDueOnVisit(connections, Date.now())) return
      setState((s) => ({ ...s, userId: id, status: 'syncing', message: null }))
      try {
        const result = await syncNow()
        if (current()) setState((s) => ({ userId: id, status: 'done', message: null, version: result.skipped ? s.version : s.version + 1 }))
      } catch (e) {
        if (current()) setState((s) => ({ ...s, userId: id, status: 'error', message: e instanceof Error ? e.message : 'something went wrong' }))
      }
    })()
  }, [session])
  const userId = session.status === 'in' ? session.user.id : null
  if (userId === null || state.userId !== userId) return VISIT_IDLE
  return { status: state.status, message: state.message, version: state.version }
}
