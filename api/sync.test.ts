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
    expect(d.tables.games[0].summary).toMatchObject({ speed: 'blitz', clock: '180+2', ratings: { white: 1550, black: 1500 } })
  })

  it('re-reads a year of Lichess games once for a connection from before game analysis, rewriting the stored ones; the next sync leaves them alone', async () => {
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
    expect(new URL(urls[0]).searchParams.get('max')).toBe('500')
    expect(body.added).toBe(1)
    expect(body.changed).toBe(1)
    expect(d.tables.games.map((g) => g.id)).toEqual(['g1', 'g2'])
    const g1 = d.tables.games[0].summary as Record<string, unknown>
    expect(g1).toMatchObject({ result: 'win', speed: 'blitz', clock: '180+2', ratings: { white: 1550, black: 1500 } })
    expect((g1.moves as string[]).slice(0, 2)).toEqual(['e2e4', 'e7e5'])
    expect(body.connections[0].cursor).toEqual({ since: NOW - 500, summaryVersion: 6 })

    // A minute later: from the cursor again, and a game fetched again is not rewritten.
    d.tables.games[0].summary = { marker: 'kept' }
    d.tables.connections[0].last_synced_at = new Date(NOW - 120_000).toISOString()
    answer = [lichessRow('g1', NOW - 2000, ITALIAN)]
    const again = (await (await sync(req(), deps)).json()) as { added: number; changed: number; connections: { cursor: Record<string, unknown> }[] }
    expect(Number(new URL(urls[1]).searchParams.get('since'))).toBe(NOW - 500 + 1)
    expect(new URL(urls[1]).searchParams.get('max')).toBe('100')
    expect(again.added).toBe(0)
    expect(again.changed).toBe(0)
    expect(d.tables.games[0].summary).toEqual({ marker: 'kept' })
    expect(again.connections[0].cursor).toEqual({ since: NOW - 500, summaryVersion: 6 })
  })

  it('re-reads the last year of Chess.com months once, rewriting games it already has', async () => {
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
    const body = (await (await sync(req(), deps)).json()) as { added: number; changed: number; connections: { cursor: Record<string, unknown> }[] }
    expect(read.slice(1), 'the year’s months, newest first, not only the last one read').toEqual([months[3], months[2], months[1]])
    expect(body.added).toBe(1)
    expect(body.changed).toBe(1)
    expect(d.tables.games.find((g) => g.id === 'chesscom-7')?.summary).toMatchObject({ result: 'win', speed: 'rapid', clock: '600+0', ratings: { white: 1480, black: 1510 } })
    expect(body.connections[0].cursor).toEqual({ lastMonth: '2026/10', summaryVersion: 6 })
  })

  it('a site that fails during the re-import keeps the cursor as it was, so the next sync re-reads again', async () => {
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
    expect(failed.connections[0].cursor).toEqual({ since: NOW - 1000 })
    down = false
    d.tables.connections[0].last_synced_at = new Date(NOW - 120_000).toISOString()
    const retried = (await (await sync(req(), deps)).json()) as { connections: { cursor: Record<string, unknown> }[] }
    expect(Number(new URL(urls[1]).searchParams.get('since'))).toBe(NOW - 365 * 86_400_000 + 1)
    expect(d.tables.games[0].summary).toMatchObject({ speed: 'blitz', clock: '180+2' })
    expect(retried.connections[0].cursor).toEqual({ since: NOW - 1000, summaryVersion: 6 })
  })

  it('is throttled to once a minute per user, and a failing site lands on its connection without stopping the other', async () => {
    const d = dbWith([
      { user_id: 'u1', platform: 'lichess', username: 'DavidB', verified: true, cursor: { since: NOW - 10_000, summaryVersion: 6 }, last_synced_at: new Date(NOW - 30_000).toISOString(), last_error: null },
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

  it('a site that fails keeps its last sync time and cursor, with the failure on the connection', async () => {
    const at = new Date(NOW - 3_600_000).toISOString()
    const cursor = { since: NOW - 10_000, summaryVersion: 6 }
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
    const cursor = { since: NOW - 10_000, summaryVersion: 6 }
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
        connections: [{ user_id: 'u1', platform: 'lichess', username: 'DavidB', verified: true, cursor: { since: NOW - 5000, summaryVersion: 6 }, last_synced_at: null, last_error: null }],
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

  it('a sync with nothing new makes 5 database round trips: the connections, then per site its stored ids (one page, with the exact count) and its state', async () => {
    // Ticket 01's baseline was 7: each stored-id read ended on an empty page. Each site hands back the one game already stored.
    const connection = (platform: string, username: string, cursor: Record<string, unknown>) => ({ user_id: 'u1', platform, username, verified: true, cursor, last_synced_at: new Date(NOW - 3_600_000).toISOString(), last_error: null })
    const stored = (id: string, platform: string) => ({ user_id: 'u1', id, platform, played_at: new Date(NOW - 2000).toISOString(), summary: { marker: id } })
    const d: FakeDb = {
      tables: {
        connections: [connection('lichess', 'DavidB', { since: NOW - 2000, summaryVersion: 6 }), connection('chesscom', 'davidb', { lastMonth: '2026/10', summaryVersion: 6 })],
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
    expect(body).toMatchObject({ added: 0, changed: 0, skipped: false })
    expect(walkCount.plies - played, 'a stored game is not replayed, on either site').toBe(0)
    expect(body.connections.map((c) => c.last_error)).toEqual([null, null])
    expect(urls).toHaveLength(3) // Lichess's export, Chess.com's archives list and its current month
    expect(d.tables.games.map((g) => g.summary)).toEqual([{ marker: 'g1' }, { marker: 'chesscom-8' }])
    expect(d.log!.map((q) => `${q.table} ${q.op}`)).toEqual([
      'connections select',
      'games select', // Lichess's stored ids
      'connections upsert',
      'games select', // Chess.com's stored ids
      'connections upsert',
    ])
  })

  it('needs a user', async () => {
    expect((await sync(req('nope'), fakeDeps(dbWith([]), () => Promise.resolve(new Response(''))))).status).toBe(401)
  })
})
