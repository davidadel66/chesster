/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ChesscomError, archivesUrl, chesscomErrorText, gameId, readChesscom, outcomeFor, pgnSans, pgnToUci, toSiteGame } from './chesscom'
import type { ChesscomGameJson } from './chesscom'
import { sanToUci } from './lichess'
import { walkCount } from './match'

const golden = JSON.parse(readFileSync(new URL('./__fixtures__/walk.golden.json', import.meta.url), 'utf8')) as { chesscom: ChesscomGameJson[] }

/** The tokenizer's moves as the matcher takes a Chess.com game: every move playable, or no game. */
function tokenized(pgn: string): string[] {
  const sans = pgnSans(pgn)
  const moves = sanToUci(sans)
  return moves.length === sans.length ? moves : []
}

const PGN = `[Event "Live Chess"]
[Site "Chess.com"]
[White "DavidB"]
[Black "other"]
[Result "1-0"]
[TimeControl "180"]

1. e4 {[%clk 0:02:59.9]} 1... e5 {[%clk 0:02:58]} 2. Nf3 {[%clk 0:02:57]} 2... Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7 1-0`

const row = (over: Partial<ChesscomGameJson> = {}): ChesscomGameJson => ({
  url: 'https://www.chess.com/game/live/183193101523',
  pgn: PGN,
  end_time: 1_700_000_000,
  rated: true,
  rules: 'chess',
  time_class: 'blitz',
  white: { username: 'DavidB', rating: 1480, result: 'win' },
  black: { username: 'other', rating: 1500, result: 'resigned' },
  ...over,
})

describe('chesscom', () => {
  it('reads PGN with clocks into standard UCI, and ids from the game URL', () => {
    expect(pgnToUci(PGN).slice(0, 4)).toEqual(['e2e4', 'e7e5', 'g1f3', 'b8c6'])
    expect(pgnToUci(PGN)).toHaveLength(11)
    expect(pgnToUci('not a pgn 9. zz')).toEqual([])
    expect(gameId('https://www.chess.com/game/live/183193101523')).toBe('chesscom-183193101523')
    expect(archivesUrl('David B')).toBe('https://api.chess.com/pub/player/David%20B/games/archives')
  })

  it('reads the same moves out of the movetext as chess.js reads from the PGN, for every fixture game', () => {
    expect(golden.chesscom.length).toBeGreaterThanOrEqual(15)
    for (const game of golden.chesscom) {
      expect(pgnSans(game.pgn!).length).toBeGreaterThan(0)
      expect(tokenized(game.pgn!), game.url).toEqual(pgnToUci(game.pgn!))
    }
    expect(pgnSans(PGN)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7'])
  })

  it('reads clock comments, a promotion, both castlings, checks, a mate and the result token as chess.js does', () => {
    const pgns = {
      'clock comments and black move numbers': '1. e4 {[%clk 0:02:59.9]} 1... e5 {[%clk 0:02:58]} 2. Nf3 {[%clk 0:02:57]} 2... Nc6 {[%clk 0:02:55.1]} 1/2-1/2',
      'a promotion with check': '1. h4 g5 2. hxg5 h6 3. gxh6 Nf6 4. h7 Rg8 5. hxg8=Q Ng4 6. Qxf8+ Kxf8 1-0',
      'both castlings': '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O d6 5. d3 Bg4 6. Nc3 Qd7 7. Be3 O-O-O *',
      'checks and a mate': '1. e4 e5 2. Qh5 Ke7 3. Qxe5# 1-0',
      'a mate with headers and no space after the numbers': '[Event "x"]\n[Result "0-1"]\n\n1.f3 e5 2.g4 Qh4# 0-1\n',
      'annotations, a NAG, a variation and a line comment': '1. e4! e5?? (1... c5 {the Sicilian} 2. Nf3) 2. Nf3 $1 Nc6 ; a comment\n3. Bb5 *',
      'no result token': '1. d4 d5 2. c4 e6',
      'nothing': '',
      'headers only': '[White "a"]\n[Black "b"]\n\n',
    }
    for (const [what, pgn] of Object.entries(pgns)) expect(tokenized(pgn), what).toEqual(pgnToUci(pgn))
    expect(tokenized(pgns['a promotion with check'])[8]).toBe('h7g8q')
    expect(tokenized(pgns['both castlings']).filter((m) => m.startsWith('e1') || m.startsWith('e8'))).toEqual(['e1g1', 'e8c8'])
    expect(tokenized(pgns['checks and a mate'])).toEqual(['e2e4', 'e7e5', 'd1h5', 'e8e7', 'h5e5'])
    expect(tokenized(pgns['annotations, a NAG, a variation and a line comment'])).toEqual(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5'])
  })

  it('reads no moves from a truncated or unreadable movetext, as chess.js does', () => {
    const pgns = [
      '1. e4 e5 2. Nf', // cut inside a move
      '1. e4 e5 2.', // cut after a move number
      '1. e4 {[%clk 0:0', // cut inside a comment
      '1. e4 e5 1-0 2. Nf3', // moves after the result
      '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. O-O-O', // a move that can't be played
      'not a pgn 9. zz',
      '[Event "Bob \\"The\\" Arena"]\n\n1. e4 e5 1-0', // a quote inside a header's value
      '[Event "Bob "The" Arena"]\n\n1. e4 e5 1-0',
      '[Event unquoted]\n\n1. e4 e5 1-0',
    ]
    for (const pgn of pgns) {
      expect(pgnToUci(pgn), pgn).toEqual([])
      expect(tokenized(pgn), pgn).toEqual([])
    }
  })

  it('maps the result codes from your side', () => {
    expect(outcomeFor({ username: 'a', result: 'win' }, { username: 'b', result: 'checkmated' })).toBe('win')
    expect(outcomeFor({ username: 'a', result: 'timeout' }, { username: 'b', result: 'win' })).toBe('loss')
    expect(outcomeFor({ username: 'a', result: 'agreed' }, { username: 'b', result: 'agreed' })).toBe('draw')
    expect(outcomeFor({ username: 'a', result: 'timevsinsufficient' }, { username: 'b', result: 'timevsinsufficient' })).toBe('draw')
    expect(outcomeFor({ username: 'a', result: 'stalemate' }, { username: 'b', result: 'stalemate' })).toBe('draw')
  })

  it('keeps rated standard blitz, rapid and classical games of yours, by name (case-insensitive)', () => {
    const g = toSiteGame(row(), 'davidb')!
    expect(g).toMatchObject({ id: 'chesscom-183193101523', side: 'white', rating: 1480, result: 'win', playedAt: 1_700_000_000_000, whole: true })
    expect(g.sans.slice(0, 3), 'SAN from the movetext, not replayed').toEqual(['e4', 'e5', 'Nf3'])
    expect(toSiteGame(row(), 'other')!.side).toBe('black')
    expect(toSiteGame(row(), 'other')!.result).toBe('loss')
    expect(toSiteGame(row({ rated: false }), 'DavidB')).toBeNull()
    expect(toSiteGame(row({ time_class: 'bullet' }), 'DavidB')).toBeNull()
    expect(toSiteGame(row({ rules: 'chess960' }), 'DavidB')).toBeNull()
    expect(toSiteGame(row({ pgn: undefined }), 'DavidB')).toBeNull()
    expect(toSiteGame(row(), 'nobody')).toBeNull()
  })

  it('reads the time class as the speed, the time control as "initial+increment" and both ratings', () => {
    expect(toSiteGame(row({ time_control: '180+2' }), 'DavidB')).toMatchObject({ speed: 'blitz', clock: '180+2', ratings: { white: 1480, black: 1500 } })
    expect(toSiteGame(row({ time_class: 'rapid', time_control: '600' }), 'DavidB')).toMatchObject({ speed: 'rapid', clock: '600+0' })
    const bare = toSiteGame(row({ time_control: undefined, white: { username: 'DavidB', result: 'win' } }), 'DavidB')!
    expect(bare).toMatchObject({ clock: null, ratings: { white: null, black: 1500 } })
  })

  it('`next` names the newest wanted month the month limit left unasked; null when none is left (fast-sync 08)', async () => {
    const months = ['2026/06', '2026/07', '2026/08', '2026/09'].map((m) => `https://api.chess.com/pub/player/DavidB/games/${m}`)
    const seen: string[] = []
    const fetchImpl: typeof fetch = (input) => {
      seen.push(String(input))
      return Promise.resolve(new Response(JSON.stringify(String(input).endsWith('/archives') ? { archives: months } : { games: [] })))
    }
    const one = await readChesscom('DavidB', new Set(), fetchImpl, { maxMonths: 1, includeMonth: (url) => url < months[3] && url >= months[1] })
    expect(seen.slice(1), 'one month: the newest wanted').toEqual([months[2]])
    expect(one.next).toBe('2026/07')
    expect((await readChesscom('DavidB', new Set(), fetchImpl, { maxMonths: 1, includeMonth: (url) => url < months[2] && url >= months[1] })).next).toBeNull()
    expect((await readChesscom('DavidB', new Set(), fetchImpl)).next).toBeNull()
  })

  it('walks the newest months first, skips known ids, and stops at 100', async () => {
    const months = ['https://api.chess.com/pub/player/DavidB/games/2026/08', 'https://api.chess.com/pub/player/DavidB/games/2026/09']
    const seen: string[] = []
    const fetchImpl: typeof fetch = (input) => {
      const url = String(input)
      seen.push(url)
      if (url.endsWith('/archives')) return Promise.resolve(new Response(JSON.stringify({ archives: months })))
      const month = url.endsWith('/09') ? 9 : 8
      const games = Array.from({ length: 60 }, (_, i) => row({ url: `https://www.chess.com/game/live/${month}${String(i).padStart(3, '0')}`, end_time: month * 1000 + i }))
      return Promise.resolve(new Response(JSON.stringify({ games })))
    }
    const { games } = await readChesscom('DavidB', new Set(['chesscom-9059']), fetchImpl)
    expect(seen[0]).toBe(archivesUrl('DavidB'))
    expect(seen.slice(1)).toEqual([months[1], months[0]])
    expect(games).toHaveLength(100)
    expect(games[0].id, 'the newest game of the newest month first').toBe('chesscom-9058')
    expect(games.map((g) => g.id)).not.toContain('chesscom-9059')
  })

  it('a month whose every game is stored reads no PGN and replays nothing', async () => {
    // The PGN throws if anything reads it: stored ids and the rated/standard/speed filter come first.
    const unread = (over: Partial<ChesscomGameJson>): ChesscomGameJson => {
      const r = row(over)
      Object.defineProperty(r, 'pgn', { get: () => { throw new Error(`the PGN of ${r.url} was read`) }, enumerable: true }) // prettier-ignore
      return r
    }
    const rows = [unread({ url: 'https://www.chess.com/game/live/1' }), unread({ url: 'https://www.chess.com/game/live/2' }), unread({ url: 'https://www.chess.com/game/live/3', time_class: 'bullet' }), unread({ url: 'https://www.chess.com/game/live/4', rated: false })]
    const fetchImpl: typeof fetch = (input) =>
      Promise.resolve(String(input).endsWith('/archives') ? new Response(JSON.stringify({ archives: ['https://api.chess.com/pub/player/DavidB/games/2026/09'] })) : ({ ok: true, status: 200, headers: new Headers(), json: () => Promise.resolve({ games: rows }) } as Response))
    const before = walkCount.plies
    expect((await readChesscom('DavidB', new Set(['chesscom-1', 'chesscom-2']), fetchImpl)).games).toEqual([])
    expect(walkCount.plies - before).toBe(0)
    await expect(readChesscom('DavidB', new Set(['chesscom-1']), fetchImpl), 'a game not stored is read').rejects.toThrow('the PGN of https://www.chess.com/game/live/2 was read')
  })

  describe('conditional months (ETags)', () => {
    const base = 'https://api.chess.com/pub/player/DavidB/games/'
    const game = (n: number) => row({ url: `https://www.chess.com/game/live/${n}` })
    /** A fake Chess.com: each month's ETag and games; honours If-None-Match; records what was asked. */
    function site(months: Record<string, { etag?: string; games: ChesscomGameJson[] }>) {
      const asked: { url: string; ifNoneMatch: string | null }[] = []
      const fetchImpl: typeof fetch = (input, init) => {
        const url = String(input)
        const ifNoneMatch = new Headers(init?.headers).get('If-None-Match')
        asked.push({ url, ifNoneMatch })
        if (url.endsWith('/archives')) return Promise.resolve(new Response(JSON.stringify({ archives: Object.keys(months).map((m) => base + m) })))
        const month = months[url.slice(base.length)]
        if (ifNoneMatch !== null && ifNoneMatch === month.etag) return Promise.resolve(new Response(null, { status: 304 }))
        return Promise.resolve(new Response(JSON.stringify({ games: month.games }), { headers: month.etag ? { ETag: month.etag } : {} }))
      }
      return { asked, fetchImpl }
    }

    it('asks a month with a stored ETag conditionally and skips it on a 304; the list and other months are asked plainly', async () => {
      const { asked, fetchImpl } = site({ '2026/08': { etag: '"aug"', games: [game(1)] }, '2026/09': { etag: 'W/"sep"', games: [game(2)] } })
      const read = await readChesscom('DavidB', new Set(), fetchImpl, { etags: { '2026/09': 'W/"sep"' } })
      expect(asked).toEqual([
        { url: archivesUrl('DavidB'), ifNoneMatch: null },
        { url: `${base}2026/09`, ifNoneMatch: 'W/"sep"' },
        { url: `${base}2026/08`, ifNoneMatch: null },
      ])
      expect(read.games.map((g) => g.id), 'the 304 month gives no games').toEqual(['chesscom-1'])
      expect(read.etags, 'each month read to its end, with its validator').toEqual({ '2026/09': 'W/"sep"', '2026/08': '"aug"' })
    })

    it('a changed month answers 200: its games are read and its new ETag reported; a 200 with no ETag reports none', async () => {
      const { fetchImpl } = site({ '2026/08': { games: [game(1)] }, '2026/09': { etag: '"sep-2"', games: [game(2), game(3)] } })
      const read = await readChesscom('DavidB', new Set(['chesscom-2']), fetchImpl, { etags: { '2026/09': '"sep-1"', '2026/08': '"aug"' } })
      expect(read.games.map((g) => g.id)).toEqual(['chesscom-3', 'chesscom-1'])
      expect(read.etags).toEqual({ '2026/09': '"sep-2"', '2026/08': null })
    })

    it('a month cut short by the game cap reports no ETag, and months not reached report nothing', async () => {
      const { asked, fetchImpl } = site({ '2026/08': { etag: '"aug"', games: [game(1)] }, '2026/09': { etag: '"sep"', games: [game(2), game(3), game(4)] } })
      const read = await readChesscom('DavidB', new Set(), fetchImpl, { maxGames: 2 })
      expect(read.games.map((g) => g.id)).toEqual(['chesscom-4', 'chesscom-3'])
      expect(read.etags).toEqual({ '2026/09': null })
      expect(asked).toHaveLength(2)
    })

    it('a 304 nobody asked for is a failure, not an empty month', async () => {
      const fetchImpl: typeof fetch = (input) =>
        Promise.resolve(String(input).endsWith('/archives') ? new Response(JSON.stringify({ archives: [`${base}2026/09`] })) : new Response(null, { status: 304 }))
      await expect(readChesscom('DavidB', new Set(), fetchImpl)).rejects.toMatchObject({ kind: 'unavailable' })
      await expect(readChesscom('DavidB', new Set(), () => Promise.resolve(new Response(null, { status: 304 }))), 'the list is never conditional').rejects.toMatchObject({ kind: 'unavailable' })
    })
  })

  it('maps a 404 to not-found and anything else to unavailable, with the two messages', async () => {
    await expect(readChesscom('x', new Set(), () => Promise.resolve(new Response('', { status: 404 })))).rejects.toMatchObject({ kind: 'not-found' })
    await expect(readChesscom('x', new Set(), () => Promise.resolve(new Response('', { status: 429 })))).rejects.toMatchObject({ kind: 'unavailable' })
    await expect(readChesscom('x', new Set(), () => Promise.reject(new TypeError('offline')))).rejects.toBeInstanceOf(ChesscomError)
    await expect(readChesscom('x', new Set(), () => Promise.resolve(new Response('nope', { status: 200 })))).rejects.toMatchObject({ kind: 'unavailable' })
    expect(chesscomErrorText('not-found', 'DavidB')).toBe('No Chess.com player called DavidB')
    expect(chesscomErrorText('unavailable', 'DavidB')).toBe('Chess.com didn’t answer, try again in a minute')
  })
})
