import type { Connection } from './connections'
import type { VisitSync } from './visitSync'

/** When a connection was last synced, in words (the Games and Profile pages); `now` for tests. */
export function syncedText(c: Pick<Connection, 'last_synced_at' | 'last_error'>, now = Date.now()): string {
  if (c.last_error) return `last sync failed: ${c.last_error}`
  if (!c.last_synced_at) return 'not synced yet'
  const mins = Math.max(0, Math.round((now - Date.parse(c.last_synced_at)) / 60_000))
  return mins < 1 ? 'synced just now' : mins < 60 ? `synced ${mins} min ago` : `synced ${Math.round(mins / 60)} h ago`
}

/**
 * The failed sync on visit, in words, for where the synced text is (Games, Profile's rows); null when it didn't
 * fail, or once a site has synced since (a Refresh or a Retry spends it). `lastSynced`: the sites' last syncs.
 */
export function visitFailure(visit: Pick<VisitSync, 'status' | 'message' | 'failedAt'>, lastSynced: (string | null)[]): string | null {
  if (visit.status !== 'error' || visit.failedAt === null) return null
  const failedAt = visit.failedAt
  if (lastSynced.some((at) => at !== null && Date.parse(at) > failedAt)) return null
  return `The sync failed: ${visit.message}`
}
