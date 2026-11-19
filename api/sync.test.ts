/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { fakeDeps } from './_lib/fake'
import type { FakeDb } from './_lib/fake'
import { walkCount } from '../src/games/match'
import { handle as sync } from './sync'

const USER = { id: 'u1', email: 'd@example.com' }
const NOW = Date.UTC(2026, 9, 9, 12)
const lichessRow = (id: string, createdAt: number, moves: string) =>
  JSON.stringify({
    id,
    createdAt,
    winner: 'white',
    speed: 'blitz',
    clock: { initial: 180, increment: 2 },
    players: { white: { user: { name: 'DavidB' }, rating: 1550 }, black: { user: { name: 'x' }, rating: 1500 } },
    moves,
  })
const ITALIAN = 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5'
const PGN = '[White "DavidB"]\n[Black "x"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 1-0'
const chesscomRow = (n: number, endTime: number) => ({
  url: `https://www.chess.com/game/live/${n}`,
  pgn: PGN,
  end_time: endTime / 1000,
  rated: true,
  rules: 'chess',
  time_class: 'rapid',
  time_control: '600',
  white: { username: 'DavidB', rating: 1480, result: 'win' },
  black: { username: 'x', rating: 1510, result: 'resigned' },
})
/** A game stored before game analysis: its verdict, no moves, no time control, no ratings. */
const oldGame = (id: string, platform: string, playedAt: number) => ({
  user_id: 'u1',
  id,
  platform,
  played_at: new Date(playedAt).toISOString(),
  summary: { source: platform, playedAt, openingId: 'italian', side: 'white', result: 'loss', inBookPlies: 2, leftFirst: 'you', atKey: null, atPly: null, playedSan: null, taughtSan: null, nodeId: null, needed: [] },
})
const req = (token = 'tok-u1') => new Request('http://app/api/sync', { method: 'POST', headers: { authorization: `Bearer ${token}` } })

/** As if every connection's last attempt had started `ms` before `now`: past the throttle, or past a failure's hold. */
function attemptedAgo(d: FakeDb, now: number, ms: number): void {
  for (const c of d.tables.connections) if (c.last_attempt_at) c.last_attempt_at = new Date(now - ms).toISOString()
}

/** A first sync or a re-read to its end (fast-sync 08): calls while the answer says `more`. The last answer, with `added` and `changed` summed over the calls. */
async function toTheEnd<T extends { added: number; changed?: number; more?: boolean }>(call: () => Promise<T>): Promise<T> {
  let body = await call()
  let added = body.added
  let changed = body.changed ?? 0
  for (let calls = 1; body.more; calls++) {
    if (calls >= 40) throw new Error('the backfill never ended')
    body = await call()
    added += body.added
    changed += body.changed ?? 0
  }
  return { ...body, added, changed }
}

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
    expect(new URL(urls[0]).searchParams.get('max'), 'the first chunk').toBe('100')
    expect(Number(new URL(urls[0]).searchParams.get('since'))).toBe(NOW - 365 * 86_400_000 + 1)
    expect(d.tables.games).toHaveLength(1)
    expect(d.tables.games[0]).toMatchObject({ user_id: 'u1', id: 'g1', platform: 'lichess' })
    expect(body.connections[0].cursor.since).toBe(NOW - 500)
    expect(body.connections[0].last_error).toBeNull()
    expect(d.tables.games[0].summary).toMatchObject({ speed: 'blitz', clock: '180+2', ratings: { white: 1550, black: 1500 } })
  })

  it('re-reads a year of Lichess games once for a connection from before game analysis (its games stored without moves: the re-match’s fallback), rewriting the stored ones; the next sync leaves them alone', async () => {
    const d: FakeDb = {
      tables: {
        connections: [{ user_id: 'u1', platform: 'lichess', username: 'DavidB', verified: true, cursor: { since: NOW - 1000 }, last_synced_at: null, last_error: null }],
        games: [oldGame('g1', 'lichess', NOW - 2000)],
      },
      users: { 'tok-u1': USER },
    }
    const urls: string[] = []
    let answer = [lichessRow('g1', NOW - 2000, ITALIAN), lichessRow('g2', NOW - 500, ITALIAN)]
    const deps = fakeDeps(
      d,
      (input) => {
        urls.push(String(input))
        return Promise.resolve(new Response(answer.join('\n')))
      },
      () => NOW,
    )
    const body = (await (await sync(req(), deps)).json()) as { added: number; changed: number; connections: { cursor: Record<string, unknown> }[] }
    // The window again, not from the cursor; the stored game is rewritten (it counts as changed), and only g2 counts as added.
    expect(Number(new URL(urls[0]).searchParams.get('since'))).toBe(NOW - 365 * 86_400_000 + 1)
    expect(new URL(urls[0]).searchParams.get('max')).toBe('100')
    expect(body.added).toBe(1)
    expect(body.changed).toBe(1)
    expect(d.tables.games.map((g) => g.id)).toEqual(['g1', 'g2'])
    const g1 = d.tables.games[0].summary as Record<string, unknown>
    expect(g1).toMatchObject({ result: 'win', speed: 'blitz', clock: '180+2', ratings: { white: 1550, black: 1500 } })
    expect((g1.moves as string[]).slice(0, 2)).toEqual(['e2e4', 'e7e5'])
    expect(body.connections[0].cursor).toEqual({ since: NOW - 500, summaryVersion: 6, windowVersion: 1 })

    // A minute later: from the cursor again, and a game fetched again is not rewritten.
    d.tables.games[0].summary = { marker: 'kept' }
    d.tables.connections[0].last_synced_at = new Date(NOW - 120_000).toISOString()
    attemptedAgo(d, NOW, 120_000)
    answer = [lichessRow('g1', NOW - 2000, ITALIAN)]
    const again = (await (await sync(req(), deps)).json()) as { added: number; changed: number; connections: { cursor: Record<string, unknown> }[] }
    expect(Number(new URL(urls[1]).searchParams.get('since'))).toBe(NOW - 500 + 1)
    expect(new URL(urls[1]).searchParams.get('max')).toBe('100')
    expect(again.added).toBe(0)
    expect(again.changed).toBe(0)
    expect(d.tables.games[0].summary).toEqual({ marker: 'kept' })
    expect(again.connections[0].cursor).toEqual({ since: NOW - 500, summaryVersion: 6, windowVersion: 1 })
  })

  it('re-reads the last year of Chess.com months once for games stored without moves, rewriting games it already has', async () => {
    const d: FakeDb = {
      tables: {
        connections: [{ user_id: 'u1', platform: 'chesscom', username: 'davidb', verified: false, cursor: { lastMonth: '2026/10' }, last_synced_at: null, last_error: null }],
        games: [oldGame('chesscom-7', 'chesscom', Date.UTC(2026, 0, 5))],
      },
      users: { 'tok-u1': USER },
    }
    const months = ['2025/09', '2025/10', '2026/01', '2026/10'].map((m) => `https://api.chess.com/pub/player/davidb/games/${m}`)
    const read: string[] = []
    const deps = fakeDeps(
      d,
      (input) => {
        const url = String(input)
        read.push(url)
        if (url.endsWith('/archives')) return Promise.resolve(new Response(JSON.stringify({ archives: months })))
        const games = url.endsWith('2026/01') ? [chesscomRow(7, Date.UTC(2026, 0, 5))] : url.endsWith('2026/10') ? [chesscomRow(8, NOW - 1000)] : []
        return Promise.resolve(new Response(JSON.stringify({ games })))
      },
      () => NOW,
    )
    const body = await toTheEnd(async () => (await (await sync(req(), deps)).json()) as { added: number; changed: number; more?: boolean; connections: { cursor: Record<string, unknown> }[] })
    expect(read.filter((url) => !url.endsWith('/archives')), 'the year’s months, newest first, one a call, not only the last one read').toEqual([months[3], months[2], months[1]])
    expect(body.added).toBe(1)
    expect(body.changed).toBe(1)
    expect(d.tables.games.find((g) => g.id === 'chesscom-7')?.summary).toMatchObject({ result: 'win', speed: 'rapid', clock: '600+0', ratings: { white: 1480, black: 1510 } })
    expect(body.connections[0].cursor).toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1 })
  })

  it('a site that fails during the fallback’s re-read keeps the cursor as it was, so the next sync re-reads again', async () => {
    const d: FakeDb = {
      tables: {
        connections: [{ user_id: 'u1', platform: 'lichess', username: 'DavidB', verified: true, cursor: { since: NOW - 1000 }, last_synced_at: null, last_error: null }],
        games: [oldGame('g1', 'lichess', NOW - 2000)],
      },
      users: { 'tok-u1': USER },
    }
    let down = true
    const urls: string[] = []
    const deps = fakeDeps(
      d,
      (input) => {
        urls.push(String(input))
        return Promise.resolve(down ? new Response('', { status: 503 }) : new Response(lichessRow('g1', NOW - 2000, ITALIAN)))
      },
      () => NOW,
    )
    const failed = (await (await sync(req(), deps)).json()) as { connections: { cursor: Record<string, unknown>; last_error: string | null }[] }
    expect(failed.connections[0].last_error).toContain('Lichess did not answer')
    expect(failed.connections[0].cursor, 'its place stays; the failure is counted').toEqual({ since: NOW - 1000, failures: 1 })
    down = false
    d.tables.connections[0].last_synced_at = new Date(NOW - 120_000).toISOString()
    attemptedAgo(d, NOW, 120_000)
    const retried = (await (await sync(req(), deps)).json()) as { connections: { cursor: Record<string, unknown> }[] }
    expect(Number(new URL(urls[1]).searchParams.get('since'))).toBe(NOW - 365 * 86_400_000 + 1)
    expect(d.tables.games[0].summary).toMatchObject({ speed: 'blitz', clock: '180+2' })
    expect(retried.connections[0].cursor).toEqual({ since: NOW - 1000, summaryVersion: 6, windowVersion: 1 })
  })

  describe('the throttle, per connection (fast-sync 05)', () => {
    const CURRENT = { summaryVersion: 6, windowVersion: 1 }
    const ago = (ms: number | null) => (ms === null ? null : new Date(NOW - ms).toISOString())
    const lichess = (syncedMsAgo: number | null) => ({ user_id: 'u1', platform: 'lichess', username: 'DavidB', verified: true, cursor: { since: NOW - 60_000, ...CURRENT }, last_synced_at: ago(syncedMsAgo), last_attempt_at: ago(syncedMsAgo), last_error: null })
    const chesscom = (syncedMsAgo: number | null) => ({ user_id: 'u1', platform: 'chesscom', username: 'davidb', verified: false, cursor: syncedMsAgo === null ? { ...CURRENT } : { lastMonth: '2026/10', ...CURRENT }, last_synced_at: ago(syncedMsAgo), last_attempt_at: ago(syncedMsAgo), last_error: null })
    type Body = { skipped: boolean; added: number; games?: unknown; reload?: boolean; connections: { platform: string; last_synced_at: string | null; last_attempt_at?: string | null; last_error: string | null; cursor: Record<string, unknown> }[] }
    /** Both sites answer with nothing new (or fail while `down`); `asked` is every site request. */
    const sites = () => {
      const site = { asked: [] as string[], down: false }
      const fetchImpl: typeof fetch = (input) => {
        const url = String(input)
        site.asked.push(url)
        if (site.down) return Promise.resolve(new Response('', { status: 500 }))
        return Promise.resolve(url.includes('lichess.org') ? new Response('') : new Response(JSON.stringify(url.endsWith('/archives') ? { archives: [] } : { games: [] })))
      }
      return { site, fetchImpl }
    }
    const hosts = (asked: string[]) => [...new Set(asked.map((u) => new URL(u).host))]

    it('one site synced 5 s ago and one never: the call works only the second, and is not skipped', async () => {
      const d = dbWith([lichess(5_000), chesscom(null)])
      const { site, fetchImpl } = sites()
      const body = (await (await sync(req(), fakeDeps(d, fetchImpl, () => NOW))).json()) as Body
      expect(body.skipped).toBe(false)
      expect(hosts(site.asked)).toEqual(['api.chess.com'])
      expect(body.connections.map((c) => c.platform), 'the held site is answered as it is, in its place').toEqual(['lichess', 'chesscom'])
      expect(body.connections[0]).toMatchObject({ last_synced_at: ago(5_000), last_attempt_at: ago(5_000) })
      expect(body.connections[1]).toMatchObject({ last_synced_at: ago(0), last_attempt_at: ago(0), last_error: null })
    })

    it('both synced 5 s ago: skipped, no site request, no write, and no game rows in the answer', async () => {
      const d = dbWith([lichess(5_000), chesscom(5_000)])
      d.log = []
      const { site, fetchImpl } = sites()
      const body = (await (await sync(req(), fakeDeps(d, fetchImpl, () => NOW))).json()) as Body
      expect(body).toMatchObject({ skipped: true, added: 0, changed: 0 })
      expect(site.asked).toEqual([])
      expect(d.log.map((q) => `${q.table} ${q.op}`)).toEqual(['connections select'])
      // Nothing was worked, so the answer can't say what another tab's sync stored: no `games`, and the browser reads them (fast-sync 07).
      expect('games' in body || 'reload' in body).toBe(false)
    })

    it('a site synced 11 s ago is worked; one synced 9 s ago beside it is not', async () => {
      const d = dbWith([lichess(11_000), chesscom(9_000)])
      const { site, fetchImpl } = sites()
      const body = (await (await sync(req(), fakeDeps(d, fetchImpl, () => NOW))).json()) as Body
      expect(body.skipped).toBe(false)
      expect(hosts(site.asked)).toEqual(['lichess.org'])
    })

    it('a failing site lands on its connection without stopping the other', async () => {
      const d = dbWith([lichess(120_000), chesscom(null)])
      const deps = fakeDeps(d, (input) => (String(input).includes('chess.com') ? Promise.resolve(new Response('', { status: 500 })) : Promise.resolve(new Response(''))), () => NOW)
      const body = (await (await sync(req(), deps)).json()) as Body
      expect(body.skipped).toBe(false)
      expect(body.connections.find((c) => c.platform === 'lichess')?.last_error).toBeNull()
      expect(body.connections.find((c) => c.platform === 'chesscom')?.last_error).toContain('Chess.com did not answer')
    })

    it('a site that failed 1 s ago is not requested; 4 s after the failure it is; a success after it clears the error and the count', async () => {
      const d = dbWith([lichess(3_600_000)])
      const { site, fetchImpl } = sites()
      let now = NOW
      const deps = fakeDeps(d, fetchImpl, () => now)
      const run = async () => (await (await sync(req(), deps)).json()) as Body
      site.down = true
      const failed = await run()
      expect(failed.connections[0].last_error).toContain('Lichess did not answer')
      expect(failed.connections[0], 'the attempt is stamped; the last sync stays').toMatchObject({ last_attempt_at: ago(0), last_synced_at: ago(3_600_000), cursor: { since: NOW - 60_000, failures: 1 } })
      expect(site.asked).toHaveLength(1)

      site.down = false
      now = NOW + 1_000
      const held = await run()
      expect(held.skipped).toBe(true)
      expect(site.asked, 'Retry 1 s after the failure: no site request').toHaveLength(1)
      expect(held.connections[0].last_error, 'the failure still shows').toContain('Lichess did not answer')

      now = NOW + 4_000
      const retried = await run()
      expect(retried.skipped).toBe(false)
      expect(site.asked, 'Retry 4 s after the failure: one site request').toHaveLength(2)
      expect(retried.connections[0]).toMatchObject({ last_error: null, last_synced_at: new Date(now).toISOString(), last_attempt_at: new Date(now).toISOString() })
      expect(retried.connections[0].cursor).not.toHaveProperty('failures')
    })

    it('a site that keeps failing waits twice as long each time: 3 s, 6 s, 12 s … never more than 2 minutes', async () => {
      const d = dbWith([lichess(3_600_000)])
      const { site, fetchImpl } = sites()
      site.down = true
      let now = NOW
      const deps = fakeDeps(d, fetchImpl, () => now)
      const worked = async (afterMs: number) => {
        now += afterMs
        const before = site.asked.length
        await sync(req(), deps)
        return site.asked.length > before
      }
      expect(await worked(0)).toBe(true) // the first failure: hold 3 s
      expect(await worked(2_900)).toBe(false)
      expect(await worked(200)).toBe(true) // the second: hold 6 s
      expect(await worked(5_900)).toBe(false)
      expect(await worked(200)).toBe(true) // the third: hold 12 s
      expect(await worked(11_900)).toBe(false)
      expect(await worked(200)).toBe(true)
      expect((d.tables.connections[0].cursor as { failures: number }).failures).toBe(4)
      d.tables.connections[0].cursor = { ...(d.tables.connections[0].cursor as object), failures: 30 }
      d.tables.connections[0].last_attempt_at = new Date(now).toISOString()
      expect(await worked(119_000)).toBe(false)
      expect(await worked(1_100), '2 minutes after the attempt, however many failed').toBe(true)
    })

    it('before migration 0005 (no last_attempt_at column): the sync works and writes no such field; a failing site is not held back', async () => {
      const row = { user_id: 'u1', platform: 'lichess', username: 'DavidB', verified: true, cursor: { since: NOW - 60_000, ...CURRENT }, last_synced_at: ago(3_600_000), last_error: null }
      const d = dbWith([row])
      d.missingColumns = { connections: ['last_attempt_at'] }
      const { site, fetchImpl } = sites()
      let now = NOW
      const deps = fakeDeps(d, fetchImpl, () => now)
      const run = async () => (await sync(req(), deps))
      const res = await run()
      expect(res.status).toBe(200)
      expect(((await res.json()) as Body).connections[0]).toMatchObject({ last_error: null, last_synced_at: ago(0) })
      expect(d.tables.connections[0]).not.toHaveProperty('last_attempt_at')
      now += 5_000
      expect(((await (await run()).json()) as Body).skipped, 'the throttle reads the last sync').toBe(true)
      now += 60_000
      site.down = true
      expect(((await (await run()).json()) as Body).connections[0].last_error).toContain('Lichess did not answer')
      const asked = site.asked.length
      now += 1_000
      expect(((await (await run()).json()) as Body).skipped, 'no attempt time to hold a failure by').toBe(false)
      expect(site.asked.length).toBe(asked + 1)
    })

    it('the column added but unknown to PostgREST yet (rows read with it, writes refused): the sync works and its state write leaves the field out', async () => {
      const d = dbWith([{ ...lichess(3_600_000), last_attempt_at: null }])
      d.missingColumns = { connections: ['last_attempt_at'] }
      const { fetchImpl } = sites()
      const res = await sync(req(), fakeDeps(d, fetchImpl, () => NOW))
      expect(res.status).toBe(200)
      expect(d.tables.connections[0]).toMatchObject({ last_synced_at: ago(0), last_error: null, last_attempt_at: null })
    })

    it('a site that takes long to fail is held from the failure, not from the attempt’s start', async () => {
      const d = dbWith([lichess(3_600_000)])
      let now = NOW
      const asked: string[] = []
      const slow: typeof fetch = (input) => {
        asked.push(String(input))
        now += 20_000 // the site takes 20 s to fail
        return Promise.resolve(new Response('', { status: 500 }))
      }
      const deps = fakeDeps(d, slow, () => now)
      const failed = (await (await sync(req(), deps)).json()) as Body
      expect(failed.connections[0]).toMatchObject({ last_attempt_at: new Date(NOW + 20_000).toISOString(), last_synced_at: ago(3_600_000) })
      now += 1_000
      expect(((await (await sync(req(), deps)).json()) as Body).skipped, '1 s after the failure landed').toBe(true)
      expect(asked).toHaveLength(1)
    })

    it('a row whose last_attempt_at is null (from before the column) is throttled by its last sync', async () => {
      const d = dbWith([{ ...lichess(5_000), last_attempt_at: null }, { ...chesscom(60_000), last_attempt_at: null }])
      const { site, fetchImpl } = sites()
      const body = (await (await sync(req(), fakeDeps(d, fetchImpl, () => NOW))).json()) as Body
      expect(body.skipped).toBe(false)
      expect(hosts(site.asked)).toEqual(['api.chess.com'])
    })

    it('an attempt that could not be stamped for any other reason is an error, and the site is not asked', async () => {
      const d = dbWith([lichess(3_600_000)])
      d.failUpdates = { connections: 'the database is read-only' }
      const { site, fetchImpl } = sites()
      const res = await sync(req(), fakeDeps(d, fetchImpl, () => NOW))
      expect(res.status).toBe(500)
      expect(((await res.json()) as { error: string }).error).toContain('could not save the sync state of Lichess: the database is read-only')
      expect(site.asked).toEqual([])
    })
  })

  it('a site that fails keeps its last sync time and cursor, with the failure on the connection', async () => {
    const at = new Date(NOW - 3_600_000).toISOString()
    const cursor = { since: NOW - 10_000, summaryVersion: 6, windowVersion: 1 }
    const d = dbWith([{ user_id: 'u1', platform: 'lichess', username: 'DavidB', verified: true, cursor, last_synced_at: at, last_error: null }])
    const deps = fakeDeps(d, () => Promise.resolve(new Response('', { status: 500 })), () => NOW)
    const res = await sync(req(), deps)
    expect(res.status).toBe(200)
    const body = (await res.json()) as { connections: { last_synced_at: string | null; last_error: string | null }[] }
    expect(body.connections[0].last_error).toContain('Lichess did not answer')
    expect(body.connections[0].last_synced_at, 'not synced: the time stays').toBe(at)
    expect(d.tables.connections[0]).toMatchObject({ last_synced_at: at, cursor })
    expect(d.tables.connections[0].last_error).toContain('Lichess did not answer')
  })

  it('games that could not be stored leave the connection unsynced, with the failure on it', async () => {
    const cursor = { since: NOW - 10_000, summaryVersion: 6, windowVersion: 1 }
    const d = dbWith([{ user_id: 'u1', platform: 'lichess', username: 'DavidB', verified: true, cursor, last_synced_at: null, last_error: null }])
    d.failWrites = { games: 'disk full' }
    const deps = fakeDeps(d, () => Promise.resolve(new Response(lichessRow('g1', NOW - 1000, ITALIAN))), () => NOW)
    const res = await sync(req(), deps)
    expect(res.status).toBe(200)
    const body = (await res.json()) as { added: number; connections: { last_synced_at: string | null; last_error: string | null }[] }
    expect(body.added).toBe(0)
    expect(body.connections[0].last_error).toContain('could not save the games: disk full')
    expect(body.connections[0].last_synced_at).toBeNull()
    expect(d.tables.connections[0]).toMatchObject({ last_synced_at: null, cursor })
    expect(d.tables.games).toHaveLength(0)
  })

  it('a sync whose state could not be saved is an error, not a success', async () => {
    const d = dbWith([{ user_id: 'u1', platform: 'lichess', username: 'DavidB', verified: true, cursor: {}, last_synced_at: null, last_error: null }])
    d.failWrites = { connections: 'connection reset' }
    const deps = fakeDeps(d, () => Promise.resolve(new Response(lichessRow('g1', NOW - 1000, ITALIAN))), () => NOW)
    const res = await sync(req(), deps)
    expect(res.status).toBe(500)
    expect(((await res.json()) as { error: string }).error).toContain('could not save the sync state of Lichess: connection reset')
    expect(d.tables.games, 'the games were stored; the next sync reads them again and skips them').toHaveLength(1)
    expect(d.tables.connections[0]).toMatchObject({ last_synced_at: null, cursor: {} })
  })

  it('a failed site whose failure could not be recorded is an error too, after the other sites had their turn', async () => {
    const d = dbWith([
      { user_id: 'u1', platform: 'lichess', username: 'DavidB', verified: true, cursor: {}, last_synced_at: null, last_error: null },
      { user_id: 'u1', platform: 'chesscom', username: 'davidb', verified: false, cursor: {}, last_synced_at: null, last_error: null },
    ])
    d.failWrites = { connections: 'connection reset' }
    const asked: string[] = []
    const deps = fakeDeps(
      d,
      (input) => {
        asked.push(new URL(String(input)).host)
        return Promise.resolve(new Response('', { status: 500 }))
      },
      () => NOW,
    )
    const res = await sync(req(), deps)
    expect(res.status).toBe(500)
    expect(((await res.json()) as { error: string }).error).toContain('could not save the sync state of Lichess')
    expect(asked).toContain('api.chess.com')
  })

  it('knows every stored game past the row cap, so a stored game fetched again is neither re-imported nor counted', async () => {
    const stored = ['g1', 'g2', 'g3'].map((id) => ({ user_id: 'u1', id, platform: 'lichess', played_at: new Date(NOW - 2000).toISOString(), summary: {} }))
    const d: FakeDb = {
      tables: {
        connections: [{ user_id: 'u1', platform: 'lichess', username: 'DavidB', verified: true, cursor: { since: NOW - 5000, summaryVersion: 6, windowVersion: 1 }, last_synced_at: null, last_error: null }],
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

  it('a sync with nothing new makes 7 database round trips: the connections, then per site the attempt’s stamp, its stored ids (one page, with the exact count) and its state', async () => {
    // Ticket 01's baseline was 7: each stored-id read ended on an empty page. Each site hands back the one game already stored.
    const connection = (platform: string, username: string, cursor: Record<string, unknown>) => ({ user_id: 'u1', platform, username, verified: true, cursor, last_synced_at: new Date(NOW - 3_600_000).toISOString(), last_error: null })
    const stored = (id: string, platform: string) => ({ user_id: 'u1', id, platform, played_at: new Date(NOW - 2000).toISOString(), summary: { marker: id } })
    const d: FakeDb = {
      tables: {
        connections: [connection('lichess', 'DavidB', { since: NOW - 2000, summaryVersion: 6, windowVersion: 1 }), connection('chesscom', 'davidb', { lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1 })],
        games: [stored('g1', 'lichess'), stored('chesscom-8', 'chesscom')],
      },
      users: { 'tok-u1': USER },
      log: [],
    }
    const month = 'https://api.chess.com/pub/player/davidb/games/2026/10'
    const urls: string[] = []
    const deps = fakeDeps(
      d,
      (input) => {
        const url = String(input)
        urls.push(url)
        if (url.includes('lichess.org')) return Promise.resolve(new Response(lichessRow('g1', NOW - 2000, ITALIAN)))
        return Promise.resolve(new Response(JSON.stringify(url.endsWith('/archives') ? { archives: [month] } : { games: [chesscomRow(8, NOW - 1000)] })))
      },
      () => NOW,
    )
    const played = walkCount.plies
    const body = (await (await sync(req(), deps)).json()) as { added: number; skipped: boolean; connections: { last_error: string | null }[] }
    expect(body).toMatchObject({ added: 0, changed: 0, skipped: false, games: [] })
    expect('reload' in body).toBe(false)
    expect(walkCount.plies - played, 'a stored game is not replayed, on either site').toBe(0)
    expect(body.connections.map((c) => c.last_error)).toEqual([null, null])
    expect(urls).toHaveLength(3) // Lichess's export, Chess.com's archives list and its current month
    expect(d.tables.games.map((g) => g.summary)).toEqual([{ marker: 'g1' }, { marker: 'chesscom-8' }])
    expect(d.log!.map((q) => `${q.table} ${q.op}`)).toEqual([
      'connections select',
      'connections update', // Lichess: the attempt's stamp (fast-sync 05)
      'games select', // its stored ids
      'connections upsert',
      'connections update', // Chess.com: the same three
      'games select',
      'connections upsert',
    ])
  })

  describe('Chess.com ETags (fast-sync 04)', () => {
    const base = 'https://api.chess.com/pub/player/davidb/games/'
    const HOUR = 3_600_000
    interface Asked {
      url: string
      ifNoneMatch: string | null
      status: number
      bytes: number // of the body served
    }
    /**
     * A fake Chess.com (never the real one): each month's ETag and games, changed by the test between syncs. It
     * honours If-None-Match as the site does (a 304 with no body) and records every request with its header.
     */
    function chesscom(months: Record<string, { etag?: string; games: ReturnType<typeof chesscomRow>[]; status?: number }>) {
      const asked: Asked[] = []
      const fetchImpl: typeof fetch = (input, init) => {
        const url = String(input)
        const ifNoneMatch = new Headers(init?.headers).get('If-None-Match')
        const answer = (status: number, body: string | null, headers: Record<string, string> = {}) => {
          asked.push({ url, ifNoneMatch, status, bytes: body?.length ?? 0 })
          return Promise.resolve(new Response(body, { status, headers }))
        }
        if (url.endsWith('/archives')) return answer(200, JSON.stringify({ archives: Object.keys(months).map((m) => base + m) }))
        const month = months[url.slice(base.length)]
        if (month.status) return answer(month.status, month.status === 304 ? null : '')
        if (ifNoneMatch !== null && ifNoneMatch === month.etag) return answer(304, null)
        return answer(200, JSON.stringify({ games: month.games }), month.etag ? { ETag: month.etag } : {})
      }
      return { asked, fetchImpl }
    }
    const connection = (cursor: Record<string, unknown>, lastSyncedAt: number | null = NOW - HOUR) => ({
      user_id: 'u1',
      platform: 'chesscom',
      username: 'davidb',
      verified: false,
      cursor,
      last_synced_at: lastSyncedAt === null ? null : new Date(lastSyncedAt).toISOString(),
      last_error: null,
    })
    type Body = { added: number; connections: { cursor: Record<string, unknown>; last_error: string | null; last_synced_at: string | null }[] }
    const run = async (deps: ReturnType<typeof fakeDeps>) => (await (await sync(req(), deps)).json()) as Body

    it('a sync with nothing new is the archives list and one 304: nothing parsed, no game written, two database writes (the connection: the attempt’s stamp and its state)', async () => {
      const d = dbWith([connection({}, null)])
      const months = { '2026/10': { etag: '"oct-1"', games: [chesscomRow(8, NOW - 1000), chesscomRow(9, NOW - 500)] } }
      const site = chesscom(months)
      let now = NOW
      const deps = fakeDeps(d, site.fetchImpl, () => now)

      // The first sync reads the month plainly and remembers its ETag with the cursor.
      const first = await run(deps)
      expect(first.added).toBe(2)
      expect(site.asked.map((a) => a.ifNoneMatch), 'a first sync is never conditional').toEqual([null, null])
      expect(first.connections[0].cursor).toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: { '2026/10': '"oct-1"' } })
      const before = site.asked.splice(0)

      now += HOUR
      d.log = []
      const stored = structuredClone(d.tables.games)
      const plies = walkCount.plies
      const again = await run(deps)
      expect(again).toMatchObject({ added: 0, skipped: false })
      expect(site.asked.map(({ url, ifNoneMatch, status }) => ({ url, ifNoneMatch, status }))).toEqual([
        { url: 'https://api.chess.com/pub/player/davidb/games/archives', ifNoneMatch: null, status: 200 },
        { url: `${base}2026/10`, ifNoneMatch: '"oct-1"', status: 304 },
      ])
      expect(walkCount.plies - plies, 'nothing replayed').toBe(0)
      expect(d.tables.games, 'no game row written').toEqual(stored)
      expect(d.log.filter((q) => q.op !== 'select').map((q) => `${q.table} ${q.op}`)).toEqual(['connections update', 'connections upsert'])
      // One counted read of the stored ids (fast-sync 02), not a page plus an empty one.
      expect(d.log.map((q) => `${q.table} ${q.op}`)).toEqual(['connections select', 'connections update', 'games select', 'connections upsert'])
      expect(again.connections[0]).toMatchObject({ last_error: null, last_synced_at: new Date(now).toISOString(), cursor: { lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: { '2026/10': '"oct-1"' } } })
      // The measure the ticket records: the month's body is no longer downloaded.
      const bytes = (asked: Asked[]) => asked.reduce((n, a) => n + a.bytes, 0)
      expect(before).toHaveLength(2)
      expect(bytes(site.asked), 'only the archives list is downloaded').toBe(before[0].bytes)
      expect(bytes(before) - bytes(site.asked), 'the month no longer is').toBe(JSON.stringify({ games: months['2026/10'].games }).length)
    })

    it('a changed month answers 200: the one new game is added and the stored ETag replaced', async () => {
      const d = dbWith([connection({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: { '2026/10': '"oct-1"' } })])
      d.tables.games.push({ user_id: 'u1', id: 'chesscom-8', platform: 'chesscom', played_at: new Date(NOW - 1000).toISOString(), summary: { marker: 'kept' } })
      const site = chesscom({ '2026/10': { etag: '"oct-2"', games: [chesscomRow(8, NOW - 1000), chesscomRow(9, NOW - 500)] } })
      const body = await run(fakeDeps(d, site.fetchImpl, () => NOW))
      expect(site.asked.map((a) => [a.ifNoneMatch, a.status])).toEqual([[null, 200], ['"oct-1"', 200]]) // prettier-ignore
      expect(body.added).toBe(1)
      expect(d.tables.games.map((g) => g.id)).toEqual(['chesscom-8', 'chesscom-9'])
      expect(d.tables.games[0].summary, 'the stored game is left alone').toEqual({ marker: 'kept' })
      expect(d.tables.connections[0].cursor).toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: { '2026/10': '"oct-2"' } })
    })

    it('a cursor from before ETags keeps working: a plain read, and the ETag is remembered from then on', async () => {
      const d = dbWith([connection({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1 })])
      const site = chesscom({ '2026/10': { etag: '"oct-1"', games: [chesscomRow(8, NOW - 1000)] } })
      const body = await run(fakeDeps(d, site.fetchImpl, () => NOW))
      expect(site.asked.map((a) => a.ifNoneMatch)).toEqual([null, null])
      expect(body.added).toBe(1)
      expect(body.connections[0].cursor).toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: { '2026/10': '"oct-1"' } })
    })

    it('a 200 with no ETag header stores none, and drops the stale one', async () => {
      const d = dbWith([connection({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: { '2026/10': '"oct-1"' } })])
      const site = chesscom({ '2026/10': { games: [chesscomRow(8, NOW - 1000)] } })
      const body = await run(fakeDeps(d, site.fetchImpl, () => NOW))
      expect(body.added).toBe(1)
      expect(d.tables.connections[0].cursor).toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1 })
    })

    it('the game cap cutting a month short stores no ETag for it; the next sync reads it plainly and adds the rest', async () => {
      const d = dbWith([connection({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: { '2026/10': '"oct-1"' } })])
      const games = Array.from({ length: 130 }, (_, i) => chesscomRow(1000 + i, NOW - 200_000 + i * 1000))
      const site = chesscom({ '2026/10': { etag: '"oct-2"', games } })
      let now = NOW
      const deps = fakeDeps(d, site.fetchImpl, () => now)
      const cut = await run(deps)
      expect(cut.added).toBe(100)
      expect(cut.connections[0].cursor, 'not read to its end: no ETag, the old one gone too').toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1 })

      now += HOUR
      site.asked.length = 0
      const rest = await run(deps)
      expect(site.asked.map((a) => [a.ifNoneMatch, a.status]), 'read plainly').toEqual([[null, 200], [null, 200]]) // prettier-ignore
      expect(rest.added).toBe(30)
      expect(d.tables.games).toHaveLength(130)
      expect(rest.connections[0].cursor).toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: { '2026/10': '"oct-2"' } })

      now += HOUR
      site.asked.length = 0
      expect((await run(deps)).added).toBe(0)
      expect(site.asked.map((a) => a.status)).toEqual([200, 304])
    })

    it('games that could not be saved leave the cursor and its ETags as they were', async () => {
      const cursor = { lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: { '2026/10': '"oct-1"' } }
      const at = NOW - HOUR
      const d = dbWith([connection(cursor, at)])
      d.failWrites = { games: 'disk full' }
      const site = chesscom({ '2026/10': { etag: '"oct-2"', games: [chesscomRow(9, NOW - 500)] } })
      const deps = fakeDeps(d, site.fetchImpl, () => NOW)
      const failed = await run(deps)
      expect(failed.connections[0].last_error).toContain('could not save the games: disk full')
      expect(d.tables.connections[0]).toMatchObject({ cursor, last_synced_at: new Date(at).toISOString() })
      expect(d.tables.games).toHaveLength(0)

      // The save works again: the old ETag is sent, the month answers 200 and the game is not lost.
      d.failWrites = undefined
      attemptedAgo(d, NOW, 4_000) // past the failure's hold
      site.asked.length = 0
      const retried = await run(deps)
      expect(site.asked[1]).toMatchObject({ ifNoneMatch: '"oct-1"', status: 200 })
      expect(retried.added).toBe(1)
      expect(d.tables.connections[0].cursor).toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: { '2026/10': '"oct-2"' } })
    })

    it('the re-read (a cursor behind SUMMARY_VERSION whose stored game has no moves) sends no If-None-Match', async () => {
      const d = dbWith([connection({ lastMonth: '2026/10', summaryVersion: 5, etags: { '2026/10': '"oct-1"', '2026/09': '"sep-1"' } })])
      d.tables.games.push(oldGame('chesscom-8', 'chesscom', NOW - 1000))
      const site = chesscom({ '2026/09': { etag: '"sep-1"', games: [] }, '2026/10': { etag: '"oct-1"', games: [chesscomRow(8, NOW - 1000)] } })
      const deps = fakeDeps(d, site.fetchImpl, () => NOW)
      const body = await toTheEnd(() => run(deps))
      expect(site.asked.map((a) => [a.url.replace(base, ''), a.ifNoneMatch, a.status])).toEqual([
        ['archives', null, 200],
        ['2026/10', null, 200],
        ['archives', null, 200],
        ['2026/09', null, 200],
      ])
      expect(d.tables.games[0].summary, 'rewritten').toMatchObject({ result: 'win', speed: 'rapid' })
      expect(body.connections[0].cursor).toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: { '2026/10': '"oct-1"' } })
    })

    it('at a month’s turn the previous month is asked conditionally and the new one plainly, and entries behind the window are pruned', async () => {
      // Last synced in September; it is now October, and September gained nothing since.
      const d = dbWith([connection({ lastMonth: '2026/09', summaryVersion: 6, windowVersion: 1, etags: { '2026/08': '"aug-1"', '2026/09': '"sep-1"' } })])
      const site = chesscom({
        '2026/08': { etag: '"aug-2"', games: [chesscomRow(1, Date.UTC(2026, 7, 5))] },
        '2026/09': { etag: '"sep-1"', games: [chesscomRow(2, Date.UTC(2026, 8, 5))] },
        '2026/10': { etag: '"oct-1"', games: [chesscomRow(3, NOW - 1000)] },
      })
      const body = await run(fakeDeps(d, site.fetchImpl, () => NOW))
      expect(site.asked.slice(1).map((a) => [a.url.replace(base, ''), a.ifNoneMatch, a.status])).toEqual([
        ['2026/10', null, 200],
        ['2026/09', '"sep-1"', 304],
      ])
      expect(body.added).toBe(1)
      expect(d.tables.games.map((g) => g.id)).toEqual(['chesscom-3'])
      expect(body.connections[0].cursor, 'August and September are behind lastMonth now').toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: { '2026/10': '"oct-1"' } })
    })

    it('a month that fails after another was read saves nothing: no game, no partial ETag, the cursor and last sync as they were', async () => {
      const cursor = { lastMonth: '2026/09', summaryVersion: 6, windowVersion: 1, etags: { '2026/09': '"sep-1"' } }
      const at = NOW - HOUR
      const d = dbWith([connection(cursor, at)])
      const site = chesscom({
        '2026/09': { etag: '"sep-2"', games: [], status: 503 },
        '2026/10': { etag: '"oct-1"', games: [chesscomRow(3, NOW - 1000)] },
      })
      const body = await run(fakeDeps(d, site.fetchImpl, () => NOW))
      expect(site.asked.map((a) => a.status)).toEqual([200, 200, 503])
      expect(body.connections[0].last_error).toContain('Chess.com did not answer')
      expect(d.tables.connections[0]).toMatchObject({ cursor, last_synced_at: new Date(at).toISOString() })
      expect(d.tables.games).toHaveLength(0)
    })

    it('a 304 for a month asked plainly (no stored ETag) is a failed sync, never an empty month', async () => {
      const cursor = { lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1 }
      const at = NOW - HOUR
      const d = dbWith([connection(cursor, at)])
      const site = chesscom({ '2026/10': { games: [], status: 304 } })
      const body = await run(fakeDeps(d, site.fetchImpl, () => NOW))
      expect(site.asked[1]).toMatchObject({ ifNoneMatch: null, status: 304 })
      expect(body.connections[0].last_error).toContain('Chess.com did not answer')
      expect(d.tables.connections[0]).toMatchObject({ cursor, last_synced_at: new Date(at).toISOString() })
    })
  })

  describe('a version bump re-matches the stored games (fast-sync 06)', () => {
    // The bench's seeded sample (src/games/import.test.ts): 35 made-up games in both sites' shapes, 12 of them in an opening.
    const golden = JSON.parse(readFileSync(new URL('../src/games/__fixtures__/walk.golden.json', import.meta.url), 'utf8')) as {
      username: string
      chesscom: ReturnType<typeof chesscomRow>[]
      lichess: { id: string; createdAt: number }[]
    }
    const LATER = Date.UTC(2026, 10, 5, 12) // after the sample's games (October 2026)
    const HOUR = 3_600_000
    const SINCE = LATER - 2 * HOUR
    const base = `https://api.chess.com/pub/player/${golden.username}/games/`
    const MONTHS = ['2025/10', '2025/11', '2025/12', '2026/01', '2026/02', '2026/03', '2026/04', '2026/05', '2026/06', '2026/07', '2026/08', '2026/09', '2026/10', '2026/11']
    type Platform = 'lichess' | 'chesscom'
    type Row = { user_id: string; id: string; platform: string; played_at: string; summary: Record<string, unknown> }
    type Body = { added: number; changed: number; skipped: boolean; games?: { id: string; platform: string; summary: unknown }[]; reload?: boolean; connections: { cursor: Record<string, unknown>; last_error: string | null; last_synced_at: string | null }[] }

    /** Fake sites (never the real ones) serving the sample: Lichess honours `since`, Chess.com has it all in October 2026. */
    function sites(down = false) {
      const asked: string[] = []
      const fetchImpl: typeof fetch = (input) => {
        const url = String(input)
        asked.push(url)
        if (down) return Promise.resolve(new Response('', { status: 503 }))
        if (url.includes('lichess.org')) {
          const since = Number(new URL(url).searchParams.get('since') ?? 0)
          return Promise.resolve(new Response(golden.lichess.filter((g) => g.createdAt >= since).map((g) => JSON.stringify(g)).join('\n')))
        }
        if (url.endsWith('/archives')) return Promise.resolve(new Response(JSON.stringify({ archives: MONTHS.map((m) => base + m) })))
        return Promise.resolve(new Response(JSON.stringify({ games: url.endsWith('2026/10') ? golden.chesscom : [] })))
      }
      return { asked, fetchImpl }
    }
    const CURRENT: Record<Platform, Record<string, unknown>> = {
      lichess: { since: SINCE, summaryVersion: 6, windowVersion: 1 },
      chesscom: { lastMonth: '2026/11', summaryVersion: 6, windowVersion: 1 },
    }
    const connection = (platform: Platform, cursor: Record<string, unknown>, lastSyncedAt: number | null = LATER - HOUR) => ({
      user_id: 'u1',
      platform,
      username: golden.username,
      verified: true,
      cursor,
      last_synced_at: lastSyncedAt === null ? null : new Date(lastSyncedAt).toISOString(),
      last_error: null,
    })
    /** One sync, carried to its end when it is a first sync or a re-read in chunks. */
    const run = (d: FakeDb, site = sites()) => toTheEnd(async () => (await (await sync(req(), fakeDeps(d, site.fetchImpl, () => LATER))).json()) as Body & { more?: boolean })
    /** The rows a first sync stores for the sample today: the site's read, matched by today's matcher. */
    async function firstSync(platform: Platform): Promise<Row[]> {
      const d = dbWith([connection(platform, {}, null)])
      await run(d)
      return d.tables.games as Row[]
    }
    /** An older matcher's verdict on every other game: another opening, another book depth. The game itself as stored. */
    const stale = (rows: Row[]): Row[] =>
      structuredClone(rows).map((row, i) => (i % 2 === 0 ? { ...row, summary: { ...row.summary, openingId: 'london', inBookPlies: (row.summary.inBookPlies as number) + 1, nodeId: 'gone' } } : row))
    const BEHIND: Record<Platform, Record<string, unknown>> = { lichess: { since: SINCE, summaryVersion: 5 }, chesscom: { lastMonth: '2026/11', summaryVersion: 5 } }

    it('Lichess: the only request is the incremental one; every stored summary is today’s matcher’s; the cursor takes the version; `changed` counts the rewritten', async () => {
      const today = await firstSync('lichess')
      expect(today.length).toBeGreaterThan(4)
      const d = dbWith([connection('lichess', BEHIND.lichess)])
      d.tables.games = stale(today)
      d.log = []
      const site = sites()
      const body = await run(d, site)
      expect(site.asked).toHaveLength(1)
      const asked = new URL(site.asked[0]).searchParams
      expect([Number(asked.get('since')), asked.get('max')], 'from the cursor, the later sync’s cap').toEqual([SINCE + 1, '100'])
      expect(d.tables.games).toEqual(today)
      expect(body).toMatchObject({ added: 0, changed: Math.ceil(today.length / 2), skipped: false })
      // The answer carries exactly the rewritten rows, as they now are (fast-sync 07).
      expect(body.games).toEqual(today.filter((_, i) => i % 2 === 0).map(({ id, summary }) => ({ id, platform: 'lichess', summary })))
      expect(body.connections[0]).toMatchObject({ cursor: CURRENT.lichess, last_error: null, last_synced_at: new Date(LATER).toISOString() })
      // The stored games are read once (ids and summaries, in place of the ids alone) and the changed rows written in one write.
      expect(d.log.map((q) => `${q.table} ${q.op}`)).toEqual(['connections select', 'connections update', 'games select', 'games upsert', 'connections upsert'])
    })

    it('Chess.com: the archives list and the cursor’s month only, not a year of months', async () => {
      const today = await firstSync('chesscom')
      expect(today.length).toBeGreaterThan(4)
      const d = dbWith([connection('chesscom', BEHIND.chesscom)])
      d.tables.games = stale(today)
      const site = sites()
      const body = await run(d, site)
      expect(site.asked).toEqual([`${base}archives`, `${base}2026/11`])
      expect(d.tables.games).toEqual(today)
      expect(body).toMatchObject({ added: 0, changed: Math.ceil(today.length / 2) })
      expect(body.connections[0].cursor).toEqual(CURRENT.chesscom)

      // The same bump served by the site instead (a cursor behind WINDOW_VERSION): the year's months, and the same rows.
      const reread = dbWith([connection('chesscom', { lastMonth: '2026/11', summaryVersion: 6, windowVersion: 0 })])
      reread.tables.games = stale(today)
      const again = sites()
      await run(reread, again)
      expect(again.asked, '13 calls: the archives list and one month each').toHaveLength(26)
      expect(reread.tables.games).toEqual(d.tables.games)
    })

    it.each(['lichess', 'chesscom'] as const)('%s: the re-match leaves exactly the rows the site’s re-read leaves', async (platform) => {
      const today = await firstSync(platform)
      const rematched = dbWith([connection(platform, BEHIND[platform])])
      rematched.tables.games = stale(today)
      const reread = dbWith([connection(platform, { ...BEHIND[platform], summaryVersion: 6, windowVersion: 0 })])
      reread.tables.games = stale(today)
      const quiet = sites()
      const a = await run(rematched, quiet)
      const b = await run(reread)
      expect(rematched.tables.games).toEqual(reread.tables.games)
      expect(rematched.tables.connections[0].cursor).toEqual(reread.tables.connections[0].cursor)
      expect(a.added).toBe(0)
      // The re-read rewrites every stored game it meets; the re-match only the ones that differ.
      expect(b.changed).toBe(today.length)
      expect(a.changed).toBe(Math.ceil(today.length / 2))
      expect(quiet.asked.length).toBeLessThanOrEqual(2)
    })

    it('a stored game already matched as today is not rewritten; nothing changed means no write to the games', async () => {
      const today = await firstSync('lichess')
      const d = dbWith([connection('lichess', BEHIND.lichess)])
      d.tables.games = structuredClone(today)
      d.log = []
      const body = await run(d)
      expect(body).toMatchObject({ added: 0, changed: 0 })
      expect(d.log.map((q) => `${q.table} ${q.op}`)).toEqual(['connections select', 'connections update', 'games select', 'connections upsert'])
      expect(d.tables.connections[0].cursor).toEqual(CURRENT.lichess)
    })

    it('a stored game whose moves are in no opening now stays exactly as it is', async () => {
      const today = await firstSync('lichess')
      const d = dbWith([connection('lichess', BEHIND.lichess)])
      const elsewhere = { ...today[0], summary: { ...today[0].summary, moves: ['a2a3', 'a7a6', 'b2b3', 'b7b6', 'c2c3', 'c7c6', 'd2d3', 'd7d6', 'e2e3', 'e7e6'], marker: 'kept' } }
      d.tables.games = [structuredClone(elsewhere), ...stale(today.slice(1))]
      const body = await run(d)
      expect(d.tables.games[0]).toEqual(elsewhere)
      expect(d.tables.games.slice(1)).toEqual(today.slice(1))
      expect(body.changed).toBe(Math.ceil((today.length - 1) / 2))
    })

    it('games of the other site and bot games are not touched', async () => {
      const today = await firstSync('lichess')
      const d = dbWith([connection('lichess', BEHIND.lichess)])
      const others = [
        { ...stale(today)[0], id: 'bot-1', platform: 'bot' },
        { ...stale(today)[0], id: 'chesscom-1', platform: 'chesscom' },
      ]
      d.tables.games = [...structuredClone(others), ...structuredClone(today)]
      const body = await run(d)
      expect(body.changed).toBe(0)
      expect(d.tables.games.slice(0, 2)).toEqual(others)
    })

    it('a stored game without moves inside the window sends the connection to the site’s re-read; one older than the window does not', async () => {
      const today = await firstSync('lichess')
      const bare = (playedAt: number): Row => ({ ...oldGame(today[0].id, 'lichess', playedAt), played_at: today[0].played_at })
      const inside = dbWith([connection('lichess', BEHIND.lichess)])
      inside.tables.games = [bare(LATER - 300 * 86_400_000), ...stale(today.slice(1))]
      const read = sites()
      const body = await run(inside, read)
      expect(read.asked).toHaveLength(1)
      expect([Number(new URL(read.asked[0]).searchParams.get('since')), new URL(read.asked[0]).searchParams.get('max')], 'the first-sync window, its first chunk').toEqual([LATER - 365 * 86_400_000 + 1, '100'])
      expect(inside.tables.games, 'overwritten from the site').toEqual(today)
      expect(body).toMatchObject({ added: 0, changed: today.length })
      expect(body.connections[0].cursor).toMatchObject({ summaryVersion: 6, windowVersion: 1 })

      const old = bare(LATER - 366 * 86_400_000)
      const outside = dbWith([connection('lichess', BEHIND.lichess)])
      outside.tables.games = [structuredClone(old), ...stale(today.slice(1))]
      const quiet = sites()
      const after = await run(outside, quiet)
      expect(Number(new URL(quiet.asked[0]).searchParams.get('since')), 'from the cursor').toBe(SINCE + 1)
      expect(outside.tables.games, 'the old game as it was, the rest re-matched').toEqual([old, ...today.slice(1)])
      expect(after.changed).toBe(Math.ceil((today.length - 1) / 2))
    })

    it('a cursor behind WINDOW_VERSION reads the window again; one without a windowVersion does not', async () => {
      const today = await firstSync('lichess')
      const behind = dbWith([connection('lichess', { since: SINCE, summaryVersion: 6, windowVersion: 0 })])
      behind.tables.games = stale(today).slice(1) // one game the stored set never had
      const read = sites()
      const body = await run(behind, read)
      expect(Number(new URL(read.asked[0]).searchParams.get('since'))).toBe(LATER - 365 * 86_400_000 + 1)
      expect(body).toMatchObject({ added: 1, changed: today.length - 1 })
      expect(behind.tables.games).toHaveLength(today.length)
      expect(body.connections[0].cursor).toMatchObject({ summaryVersion: 6, windowVersion: 1 })

      const absent = dbWith([connection('lichess', { since: SINCE, summaryVersion: 6 })])
      absent.tables.games = stale(today)
      const quiet = sites()
      const after = await run(absent, quiet)
      expect(Number(new URL(quiet.asked[0]).searchParams.get('since'))).toBe(SINCE + 1)
      expect(after.changed).toBe(0)
      expect(absent.tables.games, 'current: neither re-matched nor read again').toEqual(stale(today))
    })

    it('a cursor behind both versions re-matches every stored game and reads the window again, counting each rewritten game once', async () => {
      const today = await firstSync('lichess')
      const d = dbWith([connection('lichess', { since: SINCE, summaryVersion: 5, windowVersion: 0 })])
      d.tables.games = stale(today)
      const body = await run(d)
      expect(d.tables.games).toEqual(today)
      expect(body).toMatchObject({ added: 0, changed: today.length })
      // A game re-matched and then read again is carried once, as it ends up.
      expect([...body.games!].sort((x, y) => (x.id < y.id ? -1 : 1))).toEqual([...today].sort((x, y) => (x.id < y.id ? -1 : 1)).map(({ id, summary }) => ({ id, platform: 'lichess', summary })))
      expect(body.connections[0].cursor).toEqual(CURRENT.lichess)
    })

    it('the sync that follows the re-match in the same call still adds a new game', async () => {
      const today = await firstSync('lichess')
      const d = dbWith([connection('lichess', { since: LATER - 40 * 86_400_000, summaryVersion: 5 })])
      d.tables.games = stale(today).slice(1) // the site has one game the table doesn't
      const site = sites()
      const body = await run(d, site)
      expect(new URL(site.asked[0]).searchParams.get('max'), 'the later sync, not the window').toBe('100')
      expect(body).toMatchObject({ added: 1, changed: Math.ceil(today.length / 2) - 1 })
      // The rewritten rows and the new one, each once.
      const carried = [...today.filter((_, i) => i % 2 === 0 && i > 0), today[0]]
      expect(body.games).toEqual(carried.map(({ id, summary }) => ({ id, platform: 'lichess', summary })))
      expect(d.tables.games).toHaveLength(today.length)
      expect(d.tables.games.slice(0, today.length - 1)).toEqual(today.slice(1))
    })

    it('a stored row whose summary can’t be read (null, no time) is left as it is and stops nothing', async () => {
      const today = await firstSync('lichess')
      const d = dbWith([connection('lichess', BEHIND.lichess)])
      const junk = [
        { ...today[0], id: 'junk-null', summary: null as unknown as Record<string, unknown> },
        { ...today[0], id: 'junk-time', summary: { ...stale(today)[0].summary, playedAt: 'yesterday' } },
      ]
      d.tables.games = [...structuredClone(junk), ...stale(today)]
      const body = await run(d)
      expect(body.connections[0].last_error).toBeNull()
      expect(body.connections[0].cursor).toEqual(CURRENT.lichess)
      expect(d.tables.games).toEqual([...junk, ...today])
      expect(body.changed).toBe(Math.ceil(today.length / 2))
    })

    it('a failed write of the re-matched games leaves the cursor’s version, so the next sync re-matches again', async () => {
      const today = await firstSync('lichess')
      const at = LATER - HOUR
      const d = dbWith([connection('lichess', BEHIND.lichess, at)])
      d.tables.games = stale(today)
      d.failWrites = { games: 'disk full' }
      const site = sites()
      const failed = await run(d, site)
      expect(failed).toMatchObject({ added: 0, changed: 0 })
      expect(failed.connections[0].last_error).toContain('could not save the games: disk full')
      expect(d.tables.connections[0]).toMatchObject({ cursor: BEHIND.lichess, last_synced_at: new Date(at).toISOString() })
      expect(d.tables.games).toEqual(stale(today))
      expect(site.asked, 'the site is not asked after a failed re-match').toHaveLength(0)

      d.failWrites = undefined
      attemptedAgo(d, LATER, 4_000) // past the failure's hold
      const retried = await run(d)
      expect(retried.changed).toBe(Math.ceil(today.length / 2))
      expect(d.tables.games).toEqual(today)
      expect(d.tables.connections[0].cursor).toEqual(CURRENT.lichess)
    })

    it('a site that fails after the re-match: the re-matched games stay and are counted, the version is kept, the site’s place and last sync are as they were', async () => {
      const today = await firstSync('lichess')
      const at = LATER - HOUR
      const d = dbWith([connection('lichess', BEHIND.lichess, at)])
      d.tables.games = stale(today)
      const body = await run(d, sites(true))
      expect(body.changed).toBe(Math.ceil(today.length / 2))
      expect(body.games!.map((g) => g.id), 'the saved re-match is carried, though the site failed').toEqual(today.filter((_, i) => i % 2 === 0).map((g) => g.id))
      expect(d.tables.games).toEqual(today)
      expect(body.connections[0].last_error).toContain('Lichess did not answer')
      expect(d.tables.connections[0]).toMatchObject({ last_synced_at: new Date(at).toISOString() })
      expect(d.tables.connections[0].cursor, 'not synced: `since` stays; re-matched: the version moved').toEqual({ since: SINCE, summaryVersion: 6, failures: 1 })
    })
  })

  describe('the answer carries the games (fast-sync 07)', () => {
    type Carried = { added: number; games?: { id: string; platform: string; summary: unknown }[]; reload?: boolean }
    const lichess = (cursor: Record<string, unknown> = {}) => ({ user_id: 'u1', platform: 'lichess', username: 'DavidB', verified: true, cursor, last_synced_at: null, last_error: null })
    /** A sync whose Lichess hands back `n` new Italian games. */
    async function syncOf(n: number, d = dbWith([lichess()])) {
      const rows = Array.from({ length: n }, (_, i) => lichessRow(`g${String(i).padStart(3, '0')}`, NOW - 1000 - i, ITALIAN))
      const res = await sync(req(), fakeDeps(d, () => Promise.resolve(new Response(rows.join('\n'))), () => NOW))
      const text = await res.text()
      return { d, body: JSON.parse(text) as Carried, bytes: new TextEncoder().encode(text).length }
    }

    it('the rows the call added, each with its id, site and stored summary, and nothing else of the row', async () => {
      const { d, body } = await syncOf(2)
      expect(body.added).toBe(2)
      expect(body.games).toEqual(d.tables.games.map((g) => ({ id: g.id, platform: 'lichess', summary: g.summary })))
      expect(body.games!.map((g) => g.id)).toEqual(['g000', 'g001'])
      expect(body.games![0].summary).toMatchObject({ openingId: 'italian', speed: 'blitz' })
      expect('reload' in body).toBe(false)
    })

    it('a game already stored that the site hands back is not carried: only what was written', async () => {
      const d = dbWith([lichess({ since: NOW - 5000, summaryVersion: 6, windowVersion: 1 })])
      d.tables.games = [{ user_id: 'u1', id: 'g000', platform: 'lichess', played_at: new Date(NOW - 1000).toISOString(), summary: { marker: 'stored' } }]
      const { body } = await syncOf(2, d)
      expect(body.added).toBe(1)
      expect(body.games!.map((g) => g.id)).toEqual(['g001'])
    })

    it('200 rows are carried; 201 are not: `reload` is set and `games` left out', async () => {
      const most = await syncOf(200)
      expect(most.body.games).toHaveLength(200)
      expect('reload' in most.body).toBe(false)
      const over = await syncOf(201)
      expect(over.body.added).toBe(201)
      expect(over.body.reload).toBe(true)
      expect('games' in over.body).toBe(false)
      expect(over.d.tables.games).toHaveLength(201)
    })

    it('games whose write failed are not carried', async () => {
      const d = dbWith([lichess()])
      d.failWrites = { games: 'the database is unavailable' }
      const { body } = await syncOf(2, d)
      expect(body).toMatchObject({ added: 0, games: [] })
    })

    // The ticket's measured answer sizes: `SIZES=1 npx vitest run api/sync.test.ts -t "for 1 and for 200" --reporter=verbose`.
    it.runIf(process.env.SIZES)('the answer’s size for 1 and for 200 games', async () => {
      console.log(`answer bytes: 0 games ${(await syncOf(0)).bytes}, 1 game ${(await syncOf(1)).bytes}, 200 games ${(await syncOf(200)).bytes}`)
    })
  })

  describe('a first sync in small calls (fast-sync 08)', () => {
    const base = 'https://api.chess.com/pub/player/davidb/games/'
    // October 2025 to October 2026: the 13 months of the window at NOW; September 2025 is behind it.
    const MONTHS = ['2025/09', '2025/10', '2025/11', '2025/12', '2026/01', '2026/02', '2026/03', '2026/04', '2026/05', '2026/06', '2026/07', '2026/08', '2026/09', '2026/10']
    const WINDOW = MONTHS.slice(1).reverse() // newest first
    const monthStart = (month: string) => Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 2)
    type Conn = { platform: string; cursor: Record<string, unknown> & { backfill?: Record<string, unknown> }; last_error: string | null; last_synced_at: string | null; next?: string }
    type Body = { added: number; changed: number; skipped: boolean; more?: boolean; games?: { id: string }[]; connections: Conn[] }
    const connection = (platform: 'lichess' | 'chesscom', cursor: Record<string, unknown> = { summaryVersion: 6, windowVersion: 1 }, lastSyncedAt: string | null = null) => ({
      user_id: 'u1',
      platform,
      username: platform === 'lichess' ? 'DavidB' : 'davidb',
      verified: platform === 'lichess',
      cursor,
      last_synced_at: lastSyncedAt,
      last_error: null,
    })
    /** A fake Chess.com (never the real one): `perMonth` games in each archive month, numbered by month; `down` months answer 503. */
    function chesscom(perMonth = 2, down = new Set<string>()) {
      const asked: string[] = []
      const gamesOf = (month: string) => Array.from({ length: perMonth }, (_, i) => chesscomRow(Number(month.replace('/', '')) * 1000 + i, monthStart(month) + i * 60_000))
      const fetchImpl: typeof fetch = (input) => {
        const url = String(input)
        asked.push(url.replace(base, ''))
        if (url.endsWith('/archives')) return Promise.resolve(new Response(JSON.stringify({ archives: MONTHS.map((m) => base + m) })))
        const month = url.slice(base.length)
        if (down.has(month)) return Promise.resolve(new Response('', { status: 503 }))
        return Promise.resolve(new Response(JSON.stringify({ games: gamesOf(month) }), { headers: { ETag: `"${month}"` } }))
      }
      return { asked, fetchImpl, down, idsOf: (month: string) => gamesOf(month).map((g) => `chesscom-${g.url.split('/').pop()}`) }
    }
    /**
     * A fake Lichess: `total` games a minute apart, the newest at NOW - 1000; honours `since`, `until` and `max`,
     * newest first. `until` leaves out a game played at that very instant, or (`inclusive`) includes it: the sync
     * must lose no game either way.
     */
    function lichess(total: number, inclusive = false) {
      const asked: URLSearchParams[] = []
      const all = Array.from({ length: total }, (_, i) => ({ id: `g${i}`, at: NOW - 1000 - i * 60_000 }))
      const fetchImpl: typeof fetch = (input) => {
        const q = new URL(String(input)).searchParams
        asked.push(q)
        const page = all.filter((g) => g.at >= Number(q.get('since') ?? 0) && (inclusive ? g.at <= Number(q.get('until') ?? Infinity) : g.at < Number(q.get('until') ?? Infinity))).slice(0, Number(q.get('max')))
        return Promise.resolve(new Response(page.map((g) => lichessRow(g.id, g.at, ITALIAN)).join('\n')))
      }
      return { asked, fetchImpl, all }
    }
    const call = async (deps: ReturnType<typeof fakeDeps>) => (await (await sync(req(), deps)).json()) as Body

    it('a new Chess.com connection with 13 months takes 13 calls: the list and one month each, newest first, each answer carrying that month’s games', async () => {
      const d = dbWith([connection('chesscom')])
      const site = chesscom()
      const deps = fakeDeps(d, site.fetchImpl, () => NOW)
      for (const [i, month] of WINDOW.entries()) {
        const from = site.asked.length
        const body = await call(deps)
        expect(site.asked.slice(from), `call ${i + 1}: 2 site requests`).toEqual(['archives', month])
        expect(body.games?.map((g) => g.id).sort(), `call ${i + 1}: that month’s games`).toEqual(site.idsOf(month).sort())
        expect(body).toMatchObject({ added: 2, skipped: false })
        const last = i === WINDOW.length - 1
        expect(body.more ?? false, `call ${i + 1}: more until the last`).toBe(!last)
        expect(body.connections[0].next, `call ${i + 1}: the following month`).toBe(last ? undefined : WINDOW[i + 1])
        expect(body.connections[0].last_error).toBeNull()
        if (!last) {
          expect(body.connections[0].last_synced_at, 'not synced until the last chunk').toBeNull()
          expect(body.connections[0].cursor.backfill).toEqual({ before: month, floor: '2025/10', left: 500 - 2 * (i + 1) })
        } else {
          expect(body.connections[0].last_synced_at).toBe(new Date(NOW).toISOString())
          expect(body.connections[0].cursor, 'the backfill is gone; the current month’s ETag is kept').toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: { '2026/10': '"2026/10"' } })
        }
      }
      expect(d.tables.games).toHaveLength(26)
      expect(d.tables.connections[0], '`next` is the answer’s, never stored').not.toHaveProperty('next')
      // A further call at once is throttled; past the throttle it is an ordinary sync: the list and the current month, asked with its ETag.
      const from = site.asked.length
      expect(await call(deps)).toMatchObject({ skipped: true, added: 0 })
      expect(site.asked).toHaveLength(from)
      attemptedAgo(d, NOW, 60_000)
      d.tables.connections[0].last_synced_at = new Date(NOW - 60_000).toISOString()
      const later = await call(deps)
      expect(site.asked.slice(from)).toEqual(['archives', '2026/10'])
      expect(later).toMatchObject({ skipped: false, added: 0 })
      expect(later.more).toBeUndefined()
    })

    it('Lichess with 250 games: 3 calls of at most 100, the second and third bounded by `until`; `since` ends at the newest game', async () => {
      const d = dbWith([connection('lichess')])
      const site = lichess(250)
      const deps = fakeDeps(d, site.fetchImpl, () => NOW)
      const first = await call(deps)
      expect(first).toMatchObject({ added: 100, more: true })
      expect(first.connections[0]).toMatchObject({ last_synced_at: null, next: '2026/10', cursor: { since: NOW - 1000, backfill: { until: site.all[99].at, floor: NOW - 365 * 86_400_000, left: 400 } } })
      const second = await call(deps)
      expect(second).toMatchObject({ added: 100, more: true })
      const third = await call(deps)
      expect(third).toMatchObject({ added: 50 })
      expect(third.more).toBeUndefined()
      expect(site.asked.map((q) => [q.get('max'), q.get('until')])).toEqual([
        ['100', null],
        ['100', String(site.all[99].at)],
        ['100', String(site.all[199].at)],
      ])
      expect(site.asked.every((q) => Number(q.get('since')) === NOW - 365 * 86_400_000 + 1), 'each from the window’s floor').toBe(true)
      expect(third.connections[0]).toMatchObject({ last_synced_at: new Date(NOW).toISOString(), last_error: null })
      expect(third.connections[0].cursor).toEqual({ since: NOW - 1000, summaryVersion: 6, windowVersion: 1 })
      expect(d.tables.games).toHaveLength(250)
    })

    it('Lichess: no game is lost whether the export’s `until` includes its instant or not (the oldest game of a page may come twice)', async () => {
      const d = dbWith([connection('lichess')])
      const site = lichess(250, true)
      const deps = fakeDeps(d, site.fetchImpl, () => NOW)
      const done = await toTheEnd(() => call(deps))
      expect(done.added).toBe(250)
      expect(new Set(d.tables.games.map((g) => g.id)).size).toBe(250)
      expect(site.asked).toHaveLength(3)
      expect(done.connections[0].cursor).toEqual({ since: NOW - 1000, summaryVersion: 6, windowVersion: 1 })
    })

    it('the 500-game limit ends the backfill early on both sites', async () => {
      // Lichess: 620 games in the window; five full pages and no more.
      const l = dbWith([connection('lichess')])
      const pages = lichess(620)
      const lichessDeps = fakeDeps(l, pages.fetchImpl, () => NOW)
      const done = await toTheEnd(() => call(lichessDeps))
      expect(pages.asked).toHaveLength(5)
      expect(done.added).toBe(500)
      expect(done.connections[0].cursor).toEqual({ since: NOW - 1000, summaryVersion: 6, windowVersion: 1 })
      expect(done.connections[0].last_synced_at).not.toBeNull()

      // Chess.com: 300 games a month; the second month is cut at the 500th game and the rest never read.
      const c = dbWith([connection('chesscom')])
      const site = chesscom(300)
      const chesscomDeps = fakeDeps(c, site.fetchImpl, () => NOW)
      const first = await call(chesscomDeps)
      expect(first).toMatchObject({ added: 300, more: true })
      expect(first.connections[0].cursor.backfill).toMatchObject({ left: 200 })
      const second = await call(chesscomDeps)
      expect(second.added).toBe(200)
      expect(second.more).toBeUndefined()
      expect(second.connections[0].cursor.backfill).toBeUndefined()
      expect(second.connections[0].last_synced_at).not.toBeNull()
      expect(site.asked).toEqual(['archives', '2026/10', 'archives', '2026/09'])
      expect(c.tables.games).toHaveLength(500)
    })

    it('a chunk replayed (the cursor put back one step) adds 0 games and leaves the table unchanged', async () => {
      for (const platform of ['chesscom', 'lichess'] as const) {
        const d = dbWith([connection(platform)])
        const fetchImpl = platform === 'chesscom' ? chesscom().fetchImpl : lichess(250).fetchImpl
        const deps = fakeDeps(d, fetchImpl, () => NOW)
        await call(deps)
        const before = structuredClone(d.tables.connections[0])
        const second = await call(deps)
        expect(second.added).toBeGreaterThan(0)
        const stored = structuredClone(d.tables.games)
        const after = structuredClone(d.tables.connections[0].cursor)
        // Another tab's call that started from the same place lands late.
        d.tables.connections[0] = structuredClone(before)
        const replay = await call(deps)
        expect(replay, platform).toMatchObject({ added: 0, changed: 0, games: [] })
        expect(d.tables.games, platform).toEqual(stored)
        expect((d.tables.connections[0].cursor as Conn['cursor']).backfill, 'the same place as the first run of the chunk, but for the games allowed').toMatchObject(
          platform === 'chesscom' ? { before: (after as Conn['cursor']).backfill?.before } : { until: (after as Conn['cursor']).backfill?.until },
        )
      }
    })

    it('month 5 failing: months 1–4 stay stored, the error is on the connection, the cursor stays at that chunk; the next call reads month 5', async () => {
      const d = dbWith([connection('chesscom')])
      const site = chesscom(2, new Set([WINDOW[4]]))
      let now = NOW
      const deps = fakeDeps(d, site.fetchImpl, () => now)
      let body = await call(deps)
      for (let i = 1; i < 4; i++) body = await call(deps)
      expect(body.connections[0].cursor.backfill).toMatchObject({ before: WINDOW[3] })
      const failed = await call(deps)
      expect(site.asked.slice(-2)).toEqual(['archives', WINDOW[4]])
      expect(failed.more, 'a failed site doesn’t ask for another call').toBeUndefined()
      expect(failed.connections[0]).toMatchObject({ last_synced_at: null })
      expect(failed.connections[0].last_error).toContain('Chess.com did not answer')
      expect(failed.connections[0].next).toBeUndefined()
      expect(failed.connections[0].cursor, 'at the same chunk, the failure counted').toMatchObject({ backfill: { before: WINDOW[3], floor: '2025/10', left: 492 }, failures: 1 })
      expect(d.tables.games).toHaveLength(8)
      // Within the failure's hold nothing is asked; after it the same month is read, and the sync runs to its end.
      const from = site.asked.length
      expect((await call(deps)).skipped).toBe(true)
      expect(site.asked).toHaveLength(from)
      now += 4000
      site.down.clear()
      const retried = await call(deps)
      expect(site.asked.slice(from)).toEqual(['archives', WINDOW[4]])
      expect(retried).toMatchObject({ added: 2, more: true })
      expect(retried.connections[0]).toMatchObject({ last_error: null, next: WINDOW[5] })
      expect(retried.connections[0].cursor.failures).toBeUndefined()
      const done = await toTheEnd(() => call(deps))
      expect(done.connections[0].last_synced_at).toBe(new Date(now).toISOString())
      expect(d.tables.games).toHaveLength(26)
    })

    it('two connections, one mid-backfill and one synced 5 s ago: the call works only the first and is not skipped; the other site carries on past a failed chunk', async () => {
      const midway = { lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, backfill: { before: '2026/10', floor: '2025/10', left: 498 } }
      const d = dbWith([connection('chesscom', midway), connection('lichess', { since: NOW - 9000, summaryVersion: 6, windowVersion: 1 }, new Date(NOW - 5000).toISOString())])
      const site = chesscom()
      const asked: string[] = []
      const deps = fakeDeps(
        d,
        (input, init) => {
          asked.push(String(input))
          return String(input).includes('lichess.org') ? Promise.resolve(new Response('')) : site.fetchImpl(input, init)
        },
        () => NOW,
      )
      const body = await call(deps)
      expect(body).toMatchObject({ skipped: false, added: 2, more: true })
      expect(asked.some((url) => url.includes('lichess.org')), 'the fresh site is left alone').toBe(false)
      expect(site.asked).toEqual(['archives', '2026/09'])
      expect(body.connections.map((c) => [c.platform, c.next])).toEqual([['chesscom', '2026/08'], ['lichess', undefined]])

      // Chess.com's next chunk fails while Lichess, past its throttle, syncs: its failure stops neither.
      d.tables.connections[1].last_synced_at = new Date(NOW - 60_000).toISOString()
      attemptedAgo(d, NOW, 60_000)
      site.down.add('2026/08')
      const mixed = await call(deps)
      expect(mixed.connections[0].last_error).toContain('Chess.com did not answer')
      expect(mixed.connections[1]).toMatchObject({ last_error: null, last_synced_at: new Date(NOW).toISOString() })
      expect(mixed.more).toBeUndefined()
    })

    it('the re-read (a cursor behind WINDOW_VERSION) runs through the same chunks, overwriting, and reads as not synced until its end', async () => {
      const d = dbWith([connection('chesscom', { lastMonth: '2026/10', summaryVersion: 6, windowVersion: 0, etags: { '2026/10': '"2026/10"' } }, new Date(NOW - 3_600_000).toISOString())])
      const site = chesscom()
      const deps = fakeDeps(d, site.fetchImpl, () => NOW)
      // Stored with an older verdict: the re-read rewrites it.
      d.tables.games.push({ user_id: 'u1', id: site.idsOf('2026/09')[0], platform: 'chesscom', played_at: new Date(monthStart('2026/09')).toISOString(), summary: { marker: 'old' } })
      const first = await call(deps)
      expect(first).toMatchObject({ added: 2, changed: 0, more: true })
      expect(first.connections[0]).toMatchObject({ last_synced_at: null, next: '2026/09', cursor: { windowVersion: 1, backfill: { before: '2026/10', overwrite: true } } })
      // The very next call is not held by the throttle, though the attempt was stamped a moment ago.
      const second = await call(deps)
      expect(second).toMatchObject({ skipped: false, added: 1, changed: 1, more: true })
      expect(d.tables.games[0].summary).toMatchObject({ result: 'win' })
      const done = await toTheEnd(() => call(deps))
      expect(site.asked.filter((a) => a !== 'archives')).toEqual(WINDOW)
      expect(done.connections[0].cursor).toEqual({ lastMonth: '2026/10', summaryVersion: 6, windowVersion: 1, etags: { '2026/10': '"2026/10"' } })
      expect(done.connections[0].last_synced_at).toBe(new Date(NOW).toISOString())
      expect(d.tables.games).toHaveLength(26)
    })

    it('a first sync with no month in the window, or a short first Lichess page, is one call and synced', async () => {
      const d = dbWith([connection('chesscom'), connection('lichess')])
      const deps = fakeDeps(d, (input) => Promise.resolve(new Response(String(input).endsWith('/archives') ? JSON.stringify({ archives: [`${base}2024/01`] }) : lichessRow('g1', NOW - 1000, ITALIAN))), () => NOW)
      const body = await call(deps)
      expect(body.more).toBeUndefined()
      expect(body.connections.map((c) => [c.last_synced_at, c.next, c.cursor.backfill])).toEqual([
        [new Date(NOW).toISOString(), undefined, undefined],
        [new Date(NOW).toISOString(), undefined, undefined],
      ])
    })

    // The ticket's measurement: `MEASURE=1 npx vitest run api/sync.test.ts -t "13-month first sync" --reporter=verbose`.
    it.runIf(process.env.MEASURE)('measures a 13-month first sync', async () => {
      const d = dbWith([connection('chesscom')])
      const site = chesscom(40)
      const deps = fakeDeps(d, site.fetchImpl, () => NOW)
      const perCall: number[] = []
      const firstGames: number[] = []
      let body: Body
      do {
        const from = site.asked.length
        body = await call(deps)
        perCall.push(site.asked.length - from)
        firstGames.push(body.games?.length ?? 0)
      } while (body.more)
      console.log(`calls ${perCall.length}; site requests in the longest call ${Math.max(...perCall)}; games in the first answer ${firstGames[0]}; stored ${d.tables.games.length}`)
    })
  })

  it('needs a user', async () => {
    expect((await sync(req('nope'), fakeDeps(dbWith([]), () => Promise.resolve(new Response(''))))).status).toBe(401)
  })
})
