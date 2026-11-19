import { describe, expect, it } from 'vitest'
import { fakeDeps } from '../_lib/fake'
import type { FakeDb } from '../_lib/fake'
import { handle as chesscom } from './chesscom'
import { handle as lichess } from './lichess'
import { handle as disconnect } from './[platform]'

const USER = { id: 'u1', email: 'd@example.com' }
const db = (): FakeDb => ({ tables: {}, users: { 'tok-u1': USER } })
const req = (method: string, url: string, body?: unknown, token = 'tok-u1') =>
  new Request(`http://app${url}`, { method, headers: { authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) })
const ok = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }))

describe('connect lichess', () => {
  it('verifies the token with Lichess and stores the username as verified', async () => {
    const d = db()
    const deps = fakeDeps(d, (input, init) => {
      expect(String(input)).toBe('https://lichess.org/api/account')
      expect((init?.headers as Record<string, string> | undefined)?.Authorization).toBe('Bearer lip_x')
      return ok({ username: 'DavidB' })
    })
    const res = await lichess(req('POST', '/api/connect/lichess', { accessToken: 'lip_x' }), deps)
    expect(res.status).toBe(200)
    expect(d.tables.connections).toEqual([{ user_id: 'u1', platform: 'lichess', username: 'DavidB', verified: true, cursor: { summaryVersion: 6, windowVersion: 1 }, last_synced_at: null, last_error: null }])
  })

  it('connecting again over a connection still owed its re-match keeps it owed, so its stored games are still matched again', async () => {
    const before = (cursor: Record<string, unknown>): FakeDb => ({
      tables: { connections: [{ user_id: 'u1', platform: 'lichess', username: 'DavidB', verified: true, cursor, last_synced_at: null, last_error: null }] },
      users: { 'tok-u1': USER },
    })
    const deps = (d: FakeDb) => fakeDeps(d, () => ok({ username: 'DavidB' }))
    const owed = before({ since: 5 })
    await lichess(req('POST', '/api/connect/lichess', { accessToken: 'lip_x' }), deps(owed))
    expect(owed.tables.connections[0].cursor).toEqual({})
    const done = before({ since: 5, summaryVersion: 6, windowVersion: 1 })
    await lichess(req('POST', '/api/connect/lichess', { accessToken: 'lip_x' }), deps(done))
    expect(done.tables.connections[0].cursor).toEqual({ summaryVersion: 6, windowVersion: 1 })
  })

  it('needs a signed-in user and a token; a rejected token is a 400', async () => {
    const deps = fakeDeps(db(), () => ok({}, 401))
    expect((await lichess(req('POST', '/api/connect/lichess', { accessToken: 'x' }, 'nope'), deps)).status).toBe(401)
    expect((await lichess(req('POST', '/api/connect/lichess', {}), deps)).status).toBe(400)
    const rejected = await lichess(req('POST', '/api/connect/lichess', { accessToken: 'x' }), deps)
    expect(rejected.status).toBe(400)
    expect(((await rejected.json()) as { error: string }).error).toContain('did not accept')
  })
})

describe('connect chesscom', () => {
  it('checks the public profile and stores the username (unverified)', async () => {
    const d = db()
    const deps = fakeDeps(d, (input) => {
      expect(String(input)).toBe('https://api.chess.com/pub/player/davidb')
      return ok({ username: 'davidb' })
    })
    const res = await chesscom(req('POST', '/api/connect/chesscom', { username: ' DavidB ' }), deps)
    expect(res.status).toBe(200)
    expect(d.tables.connections[0]).toMatchObject({ platform: 'chesscom', username: 'davidb', verified: false, cursor: { summaryVersion: 6, windowVersion: 1 } })
  })

  it('an unknown player is a 404 with the message; a malformed name a 400', async () => {
    const deps = fakeDeps(db(), () => ok({}, 404))
    const res = await chesscom(req('POST', '/api/connect/chesscom', { username: 'nobody' }), deps)
    expect(res.status).toBe(404)
    expect(((await res.json()) as { error: string }).error).toBe('No Chess.com player called nobody')
    expect((await chesscom(req('POST', '/api/connect/chesscom', { username: 'a b!' }), deps)).status).toBe(400)
  })
})

describe('disconnect', () => {
  it('removes the connection and its games, by platform; an unknown platform is a 404', async () => {
    const d = db()
    d.tables.connections = [
      { user_id: 'u1', platform: 'lichess', username: 'a' },
      { user_id: 'u1', platform: 'chesscom', username: 'b' },
    ]
    d.tables.games = [
      { user_id: 'u1', id: 'g1', platform: 'lichess' },
      { user_id: 'u1', id: 'g2', platform: 'chesscom' },
      { user_id: 'u2', id: 'g3', platform: 'lichess' },
    ]
    const deps = fakeDeps(d, () => ok({}))
    expect((await disconnect(req('DELETE', '/api/connect/lichess'), deps)).status).toBe(200)
    expect(d.tables.connections.map((c) => c.platform)).toEqual(['chesscom'])
    expect(d.tables.games.map((g) => g.id)).toEqual(['g2', 'g3'])
    expect((await disconnect(req('DELETE', '/api/connect/twitch'), deps)).status).toBe(404)
  })
})
