import { describe, expect, it } from 'vitest'
import { syncedText, visitFailure } from './synced'

const NOW = Date.parse('2026-11-09T12:00:00Z')
const at = (minsAgo: number) => new Date(NOW - minsAgo * 60_000).toISOString()

describe('syncedText', () => {
  it('names a failed sync with its error, before anything else', () => {
    expect(syncedText({ last_synced_at: at(5), last_error: 'Lichess is down' }, NOW)).toBe('last sync failed: Lichess is down')
  })

  it('says a connection was never synced', () => {
    expect(syncedText({ last_synced_at: null, last_error: null }, NOW)).toBe('not synced yet')
  })

  it('reads the time since the last sync in minutes, then hours', () => {
    expect(syncedText({ last_synced_at: at(0.2), last_error: null }, NOW)).toBe('synced just now')
    expect(syncedText({ last_synced_at: at(4), last_error: null }, NOW)).toBe('synced 4 min ago')
    expect(syncedText({ last_synced_at: at(59), last_error: null }, NOW)).toBe('synced 59 min ago')
    expect(syncedText({ last_synced_at: at(150), last_error: null }, NOW)).toBe('synced 3 h ago')
  })

  it('reads a clock slightly behind the server as just now', () => {
    expect(syncedText({ last_synced_at: at(-2), last_error: null }, NOW)).toBe('synced just now')
  })
})

describe('visitFailure', () => {
  const failed = { status: 'error' as const, message: 'the sync is down', failedAt: NOW }

  it('names the failed sync on visit while nothing has synced since', () => {
    expect(visitFailure(failed, [at(30)])).toBe('The sync failed: the sync is down')
    expect(visitFailure(failed, [null])).toBe('The sync failed: the sync is down')
    expect(visitFailure(failed, [])).toBe('The sync failed: the sync is down')
  })

  it('is spent once a later sync landed (a Refresh or a Retry)', () => {
    expect(visitFailure(failed, [at(-1)])).toBeNull()
    expect(visitFailure(failed, [at(30), at(-1)]), 'any site synced since').toBeNull()
  })

  it('says nothing unless the sync on visit failed', () => {
    expect(visitFailure({ status: 'syncing', message: null, failedAt: null }, [at(30)])).toBeNull()
    expect(visitFailure({ status: 'done', message: null, failedAt: null }, [at(30)])).toBeNull()
  })
})
