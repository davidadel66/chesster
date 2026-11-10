import type { Connection } from './connections'

/** When a connection was last synced, in words (the Games and Profile pages); `now` for tests. */
export function syncedText(c: Pick<Connection, 'last_synced_at' | 'last_error'>, now = Date.now()): string {
  if (c.last_error) return `last sync failed: ${c.last_error}`
  if (!c.last_synced_at) return 'not synced yet'
  const mins = Math.max(0, Math.round((now - Date.parse(c.last_synced_at)) / 60_000))
  return mins < 1 ? 'synced just now' : mins < 60 ? `synced ${mins} min ago` : `synced ${Math.round(mins / 60)} h ago`
}
