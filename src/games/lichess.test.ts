import { describe, expect, it } from 'vitest'
import { LichessError, fetchGames, gamesUrl, readLichess, lichessErrorText, parseNdjson, sanToUci, toSiteGame } from './lichess'
import type { LichessGameJson } from './lichess'

const row = (over: Partial<LichessGameJson> = {}): LichessGameJson => ({
  id: 'abcd1234',
  createdAt: 1_700_000_000_000,
  moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7',
  winner: 'white',
  players: { white: { user: { name: 'DavidB' }, rating: 1550 }, black: { user: { name: 'other' }, rating: 1600 } },
  ...over,
})

describe('gamesUrl', () => {
  it('asks for the last 100 rated blitz, rapid and classical games with moves, since the newest + 1 ms', () => {
    const url = new URL(gamesUrl('DavidB', null))
    expect(url.origin + url.pathname).toBe('https://lichess.org/api/games/user/DavidB')
    expect(url.searchParams.get('max')).toBe('100')
    expect(url.searchParams.get('rated')).toBe('true')
    expect(url.searchParams.get('perfType')).toBe('blitz,rapid,classical')
    expect(url.searchParams.get('moves')).toBe('true')
    expect(url.searchParams.get('opening')).toBe('false')
    expect(url.searchParams.has('since')).toBe(false)
    expect(new URL(gamesUrl('DavidB', 1000)).searchParams.get('since')).toBe('1001')
  })

  it('`until` bounds an older page (fast-sync 08); without it the parameter is absent', () => {
    expect(new URL(gamesUrl('DavidB', 1000, 100, 5000)).searchParams.get('until')).toBe('5000')
    expect(new URL(gamesUrl('DavidB', 1000)).searchParams.has('until')).toBe(false)
  })
})

describe('readLichess', () => {
  it('asks for the page and says when every game the site sent was played, also the ones not kept', async () => {
    const urls: string[] = []
    const fetchImpl: typeof fetch = (input) => {
      urls.push(String(input))
      return Promise.resolve(new Response([row({ id: 'a', createdAt: 300 }), row({ id: 'b', createdAt: 200, moves: '' }), row({ id: 'c', createdAt: 100 })].map((r) => JSON.stringify(r)).join('\n')))
    }
    const read = await readLichess('DavidB', { since: 10, until: 400, max: 50 }, fetchImpl)
    const asked = new URL(urls[0]).searchParams
    expect([asked.get('since'), asked.get('until'), asked.get('max')]).toEqual(['11', '400', '50'])
    expect(read.games.map((g) => g.id)).toEqual(['a', 'c'])
    expect(read.played).toEqual([{ playedAt: 300 }, { playedAt: 200 }, { playedAt: 100 }])
  })
})

describe('parseNdjson', () => {
  it('reads one row per line, skipping blanks and damaged lines', () => {
    const text = `${JSON.stringify(row())}\n\n{not json\n${JSON.stringify(row({ id: 'second00' }))}\n`
    expect(parseNdjson(text).map((r) => r.id)).toEqual(['abcd1234', 'second00'])
  })
})

describe('sanToUci', () => {
  it('replays SAN into standard UCI, castling included, stopping at a move that cannot be played', () => {
    expect(sanToUci(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'O-O'])).toEqual(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'e1g1'])
    expect(sanToUci(['e4', 'e5', 'Qh5', 'Ke7', 'Qxe5#'])).toEqual(['e2e4', 'e7e5', 'd1h5', 'e8e7', 'h5e5'])
    expect(sanToUci(['e4', 'Nf3'])).toEqual(['e2e4'])
  })
})

describe('toSiteGame', () => {
  it('finds your side by name (case-insensitive), your rating, and the result from your side', () => {
    const g = toSiteGame(row(), 'davidb')!
    expect(g.side).toBe('white')
    expect(g.rating).toBe(1550)
    expect(g.result).toBe('win')
    expect(g.sans.slice(0, 3), 'SAN as it came, not replayed').toEqual(['e4', 'e5', 'Nf3'])
    expect(toSiteGame(row({ winner: 'black' }), 'DavidB')!.result).toBe('loss')
    expect(toSiteGame(row({ winner: undefined }), 'DavidB')!.result).toBe('draw')
    expect(toSiteGame(row(), 'other')!.side).toBe('black')
    expect(toSiteGame(row(), 'other')!.result).toBe('loss')
  })

  it('reads the speed, the clock as "initial+increment" in seconds, and both ratings', () => {
    const g = toSiteGame(row({ speed: 'blitz', clock: { initial: 180, increment: 2 } }), 'DavidB')!
    expect(g).toMatchObject({ speed: 'blitz', clock: '180+2', ratings: { white: 1550, black: 1600 } })
    expect(toSiteGame(row({ speed: 'classical', clock: { initial: 1800, increment: 0 } }), 'DavidB')).toMatchObject({ speed: 'classical', clock: '1800+0' })
    // No clock, no rating, a speed outside blitz/rapid/classical: null.
    const bare = toSiteGame(row({ speed: 'correspondence', players: { white: { user: { name: 'DavidB' } }, black: { user: { name: 'x' }, rating: 1500 } } }), 'DavidB')!
    expect(bare).toMatchObject({ speed: null, clock: null, ratings: { white: null, black: 1500 } })
  })

  it('is null when you were not a player, or the game has no moves', () => {
    expect(toSiteGame(row(), 'nobody')).toBeNull()
    expect(toSiteGame(row({ moves: '' }), 'DavidB')).toBeNull()
  })
})

describe('fetchGames', () => {
  const ok = (body: string) => Promise.resolve(new Response(body, { status: 200 }))
  it('sends the NDJSON accept header and returns your games', async () => {
    let seen: { url: string; accept: string | undefined } | null = null
    const games = await fetchGames('DavidB', null, (input, init) => {
      const headers = init?.headers as Record<string, string> | undefined
      seen = { url: String(input), accept: headers?.Accept }
      return ok(JSON.stringify(row()))
    })
    expect(seen!.accept).toBe('application/x-ndjson')
    expect(seen!.url).toContain('/api/games/user/DavidB')
    expect(games).toHaveLength(1)
  })

  it('maps a 404 to not-found and anything else to unavailable', async () => {
    await expect(fetchGames('x', null, () => Promise.resolve(new Response('', { status: 404 })))).rejects.toMatchObject({ kind: 'not-found' })
    await expect(fetchGames('x', null, () => Promise.resolve(new Response('', { status: 429 })))).rejects.toMatchObject({ kind: 'unavailable' })
    await expect(fetchGames('x', null, () => Promise.reject(new TypeError('offline')))).rejects.toBeInstanceOf(LichessError)
  })

  it('has the two messages', () => {
    expect(lichessErrorText('not-found', 'DavidB')).toBe('No Lichess player called DavidB')
    expect(lichessErrorText('unavailable', 'DavidB')).toBe('Lichess didn’t answer, try again in a minute')
  })
})
