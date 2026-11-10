import { describe, expect, it } from 'vitest'
import { fakeDeps } from './_lib/fake'
import type { FakeDb } from './_lib/fake'
import { handle as cron } from './cron/sync'
import { handle as sync } from './sync'
import { syncStale } from './_lib/sync'

const USER = { id: 'u1', email: 'd@example.com' }
const NOW = Date.UTC(2026, 9, 9, 12)
const lichessRow = (id: string, createdAt: number, moves: string) =>
  JSON.stringify({ id, createdAt, winner: 'white', players: { white: { user: { name: 'DavidB' }, rating: 1550 }, black: { user: { name: 'x' }, rating: 1500 } }, moves })
const req = (token = 'tok-u1') => new Request('http://app/api/sync', { method: 'POST', headers: { authorization: `Bearer ${token}` } })

function dbWith(connections: Record<string, unknown>[]): FakeDb {
  return { tables: { connections, games: [] }, users: { 'tok-u1': USER } }
}

describe('POST /api/sync', () => {
  it('fetches a year of Lichess games on a first sync, matches and stores them, and moves the cursor', async () => {
    const d = dbWith([{ user_id: 'u1', platform: 'lichess', username: 'DavidB', verified: true, cursor: {}, last_synced_at: null, last_error: null }])
    const urls: string[] = []
    const deps = fakeDeps(
      d,
      (input) => {
        urls.push(String(input))
        return Promise.resolve(new Response([lichessRow('g1', NOW - 1000, 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5'), lichessRow('g2', NOW - 500, 'd4 d5 Nf3')].join('\n')))
      },
      () => NOW,
    )
    // The second game (d4 d5 Nf3) reaches no trunk, so only the Italian game is stored.
    const res = await sync(req(), deps)
    expect(res.status).toBe(200)
    const body = (await res.json()) as { added: number; skipped: boolean; connections: { cursor: { since: number }; last_error: string | null }[] }
    expect(body.skipped).toBe(false)
    expect(body.added).toBe(1)
    expect(new URL(urls[0]).searchParams.get('max')).toBe('500')
    expect(Number(new URL(urls[0]).searchParams.get('since'))).toBe(NOW - 365 * 86_400_000 + 1)
    expect(d.tables.games).toHaveLength(1)
    expect(d.tables.games[0]).toMatchObject({ user_id: 'u1', id: 'g1', platform: 'lichess' })
    expect(body.connections[0].cursor.since).toBe(NOW - 500)
    expect(body.connections[0].last_error).toBeNull()
  })

  it('is throttled to once a minute per user, and a failing site lands on its connection without stopping the other', async () => {
    const d = dbWith([
      { user_id: 'u1', platform: 'lichess', username: 'DavidB', verified: true, cursor: { since: NOW - 10_000 }, last_synced_at: new Date(NOW - 30_000).toISOString(), last_error: null },
      { user_id: 'u1', platform: 'chesscom', username: 'davidb', verified: false, cursor: {}, last_synced_at: null, last_error: null },
    ])
    const deps = fakeDeps(d, (input) => (String(input).includes('chess.com') ? Promise.resolve(new Response('', { status: 500 })) : Promise.resolve(new Response(''))), () => NOW)
    const throttled = (await (await sync(req(), deps)).json()) as { skipped: boolean }
    expect(throttled.skipped).toBe(true)
    // Older than a minute: both run; Chess.com fails and says so.
    d.tables.connections[0].last_synced_at = new Date(NOW - 120_000).toISOString()
    const body = (await (await sync(req(), deps)).json()) as { skipped: boolean; connections: { platform: string; last_error: string | null }[] }
    expect(body.skipped).toBe(false)
    expect(body.connections.find((c) => c.platform === 'lichess')?.last_error).toBeNull()
    expect(body.connections.find((c) => c.platform === 'chesscom')?.last_error).toContain('Chess.com did not answer')
  })

  it('knows every stored game past the row cap, so a stored game fetched again is neither re-imported nor counted', async () => {
    const stored = ['g1', 'g2', 'g3'].map((id) => ({ user_id: 'u1', id, platform: 'lichess', played_at: new Date(NOW - 2000).toISOString(), summary: {} }))
    const d: FakeDb = {
      tables: {
        connections: [{ user_id: 'u1', platform: 'lichess', username: 'DavidB', verified: true, cursor: { since: NOW - 5000 }, last_synced_at: null, last_error: null }],
        games: stored,
      },
      users: { 'tok-u1': USER },
      maxRows: 2,
    }
    // Lichess hands back g3 (already stored, the third row past the cap of 2) and one new game.
    const deps = fakeDeps(
      d,
      () => Promise.resolve(new Response([lichessRow('g3', NOW - 2000, 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5'), lichessRow('g4', NOW - 1000, 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5')].join('\n'))),
      () => NOW,
    )
    const body = (await (await sync(req(), deps)).json()) as { added: number }
    expect(body.added).toBe(1)
    expect(d.tables.games.map((g) => g.id)).toEqual(['g1', 'g2', 'g3', 'g4'])
    expect(d.tables.games[2].summary).toEqual({})
  })

  it('needs a user', async () => {
    expect((await sync(req('nope'), fakeDeps(dbWith([]), () => Promise.resolve(new Response(''))))).status).toBe(401)
  })
})

describe('the cron', () => {
  it('needs the secret, then syncs only stale connections', async () => {
    const d = dbWith([
      { user_id: 'u1', platform: 'lichess', username: 'a', verified: true, cursor: { since: NOW - 10_000 }, last_synced_at: new Date(NOW - 2 * 3_600_000).toISOString(), last_error: null },
      { user_id: 'u2', platform: 'lichess', username: 'b', verified: true, cursor: { since: NOW - 10_000 }, last_synced_at: new Date(NOW - 60_000).toISOString(), last_error: null },
    ])
    const fetched: string[] = []
    const deps = fakeDeps(
      d,
      (input) => {
        fetched.push(String(input))
        return Promise.resolve(new Response(''))
      },
      () => NOW,
    )
    const bad = await cron(new Request('http://app/api/cron/sync', { headers: { authorization: 'Bearer wrong' } }), deps, 's3cret')
    expect(bad.status).toBe(401)
    const res = await cron(new Request('http://app/api/cron/sync', { headers: { authorization: 'Bearer s3cret' } }), deps, 's3cret')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ users: 1, added: 0 })
    expect(fetched).toHaveLength(1)
    expect(fetched[0]).toContain('/api/games/user/a')
  })

  it('takes the longest-unsynced connections first, never-synced ahead, so a capped run reaches different people each day', async () => {
    const at = (u: string, hoursAgo: number | null) => ({
      user_id: u,
      platform: 'lichess',
      username: u,
      verified: true,
      cursor: { since: NOW - 10_000 },
      last_synced_at: hoursAgo === null ? null : new Date(NOW - hoursAgo * 3_600_000).toISOString(),
      last_error: null,
    })
    const d = dbWith([at('u1', 2), at('u2', 30), at('u3', null), at('u4', 5)])
    const fetched: string[] = []
    const deps = fakeDeps(
      d,
      (input) => {
        fetched.push(String(input))
        return Promise.resolve(new Response(''))
      },
      () => NOW,
    )
    const result = await syncStale(deps, async () => ({}) as never, 2)
    expect(result.users).toBe(2)
    expect(fetched.map((u) => u.match(/user\/(u\d)/)?.[1])).toEqual(['u3', 'u2'])
  })

  it('finds a stale connection past the row cap', async () => {
    const fresh = (u: string) => ({ user_id: u, platform: 'lichess', username: u, verified: true, cursor: { since: NOW - 10_000 }, last_synced_at: new Date(NOW - 60_000).toISOString(), last_error: null })
    const d: FakeDb = {
      tables: { connections: [fresh('u1'), fresh('u2'), { ...fresh('u3'), last_synced_at: new Date(NOW - 2 * 3_600_000).toISOString() }], games: [] },
      users: {},
      maxRows: 2,
    }
    const fetched: string[] = []
    const deps = fakeDeps(
      d,
      (input) => {
        fetched.push(String(input))
        return Promise.resolve(new Response(''))
      },
      () => NOW,
    )
    const res = await cron(new Request('http://app/api/cron/sync', { headers: { authorization: 'Bearer s3cret' } }), deps, 's3cret')
    expect(await res.json()).toEqual({ users: 1, added: 0 })
    expect(fetched).toHaveLength(1)
    expect(fetched[0]).toContain('/api/games/user/u3')
  })
})
