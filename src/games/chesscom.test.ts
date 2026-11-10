import { describe, expect, it } from 'vitest'
import { ChesscomError, archivesUrl, chesscomErrorText, fetchChesscomGames, gameId, outcomeFor, pgnToUci, toPlayedGame } from './chesscom'
import type { ChesscomGameJson } from './chesscom'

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

  it('maps the result codes from your side', () => {
    expect(outcomeFor({ username: 'a', result: 'win' }, { username: 'b', result: 'checkmated' })).toBe('win')
    expect(outcomeFor({ username: 'a', result: 'timeout' }, { username: 'b', result: 'win' })).toBe('loss')
    expect(outcomeFor({ username: 'a', result: 'agreed' }, { username: 'b', result: 'agreed' })).toBe('draw')
    expect(outcomeFor({ username: 'a', result: 'timevsinsufficient' }, { username: 'b', result: 'timevsinsufficient' })).toBe('draw')
    expect(outcomeFor({ username: 'a', result: 'stalemate' }, { username: 'b', result: 'stalemate' })).toBe('draw')
  })

  it('keeps rated standard blitz, rapid and classical games of yours, by name (case-insensitive)', () => {
    const g = toPlayedGame(row(), 'davidb')!
    expect(g).toMatchObject({ id: 'chesscom-183193101523', side: 'white', rating: 1480, result: 'win', playedAt: 1_700_000_000_000 })
    expect(toPlayedGame(row(), 'other')!.side).toBe('black')
    expect(toPlayedGame(row(), 'other')!.result).toBe('loss')
    expect(toPlayedGame(row({ rated: false }), 'DavidB')).toBeNull()
    expect(toPlayedGame(row({ time_class: 'bullet' }), 'DavidB')).toBeNull()
    expect(toPlayedGame(row({ rules: 'chess960' }), 'DavidB')).toBeNull()
    expect(toPlayedGame(row({ pgn: undefined }), 'DavidB')).toBeNull()
    expect(toPlayedGame(row(), 'nobody')).toBeNull()
  })

  it('reads the time class as the speed, the time control as "initial+increment" and both ratings', () => {
    expect(toPlayedGame(row({ time_control: '180+2' }), 'DavidB')).toMatchObject({ speed: 'blitz', clock: '180+2', ratings: { white: 1480, black: 1500 } })
    expect(toPlayedGame(row({ time_class: 'rapid', time_control: '600' }), 'DavidB')).toMatchObject({ speed: 'rapid', clock: '600+0' })
    const bare = toPlayedGame(row({ time_control: undefined, white: { username: 'DavidB', result: 'win' } }), 'DavidB')!
    expect(bare).toMatchObject({ clock: null, ratings: { white: null, black: 1500 } })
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
    const games = await fetchChesscomGames('DavidB', new Set(['chesscom-9059']), fetchImpl)
    expect(seen[0]).toBe(archivesUrl('DavidB'))
    expect(seen.slice(1)).toEqual([months[1], months[0]])
    expect(games).toHaveLength(100)
    expect(games[0].id, 'the newest game of the newest month first').toBe('chesscom-9058')
    expect(games.map((g) => g.id)).not.toContain('chesscom-9059')
  })

  it('maps a 404 to not-found and anything else to unavailable, with the two messages', async () => {
    await expect(fetchChesscomGames('x', new Set(), () => Promise.resolve(new Response('', { status: 404 })))).rejects.toMatchObject({ kind: 'not-found' })
    await expect(fetchChesscomGames('x', new Set(), () => Promise.resolve(new Response('', { status: 429 })))).rejects.toMatchObject({ kind: 'unavailable' })
    await expect(fetchChesscomGames('x', new Set(), () => Promise.reject(new TypeError('offline')))).rejects.toBeInstanceOf(ChesscomError)
    await expect(fetchChesscomGames('x', new Set(), () => Promise.resolve(new Response('nope', { status: 200 })))).rejects.toMatchObject({ kind: 'unavailable' })
    expect(chesscomErrorText('not-found', 'DavidB')).toBe('No Chess.com player called DavidB')
    expect(chesscomErrorText('unavailable', 'DavidB')).toBe('Chess.com didn’t answer, try again in a minute')
  })
})
