import { describe, expect, it } from 'vitest'
import { candidateFromPgn, pickModelGames } from './masters'
import type { Candidate } from './masters'

// The pure parts of `build-masters` (ui-ux 25): a candidate read from the masters database's PGN (castling as the
// king's move, never the API's king-takes-rook), and the pick of 1–3 model games per opening.

/** The masters database's PGN of Carlsen – Nakamura (id SirnWkMC), as `/masters/pgn/SirnWkMC` answers. */
const CARLSEN_NAKAMURA_PGN = `[Event "Chessable Masters Winners"]
[Site "chess.com INT"]
[Date "2025.02.21"]
[Round "5.1"]
[White "Carlsen, M."]
[Black "Nakamura, Hi"]
[Result "1-0"]
[WhiteElo "2833"]
[BlackElo "2802"]
[LichessId "SirnWkMC"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. d3 h6 5. O-O Bc5 6. c3 d6 7. Nbd2 O-O 8. h3 Bb6 9. Re1 a5 10. a4 Be6 11. b3 Re8 12. Bb5 Bd7 13. Nc4 Bc5 14. Bd2 Ba7 15. Bxc6 Bxc6 16. Nxa5 Bxf2+ 17. Kxf2 Rxa5 18. b4 Ra8 19. b5 Bd7 20. c4 c6 21. Kg1 Be6 22. a5 Nd7 23. Kh1 cxb5 24. cxb5 Nc5 25. Ra3 Bd7 26. Qb1 Ne6 27. a6 bxa6 28. bxa6 Nc5 29. a7 Qc7 30. Qa1 Bb5 31. Be3 Nxd3 32. Rb1 Bc4 33. Nd2 d5 34. exd5 f5 35. Qc3 e4 36. Qxc4 Qg3 37. Nf1 Nf2+ 38. Bxf2 Qxa3 39. d6+ Kh7 40. Qd5 f4 41. Qf5+ 1-0
`

describe('candidateFromPgn: a game as the pick reads it', () => {
  it('takes the players, ratings, year, event and result from the tags, and the moves in SAN and standard UCI', () => {
    const game = candidateFromPgn('SirnWkMC', CARLSEN_NAKAMURA_PGN)
    expect(game).toMatchObject({
      id: 'SirnWkMC',
      white: 'Carlsen, M.',
      black: 'Nakamura, Hi',
      whiteElo: 2833,
      blackElo: 2802,
      year: 2025,
      event: 'Chessable Masters Winners',
      result: '1-0',
    })
    expect(game.sans).toHaveLength(81)
    expect(game.sans.slice(0, 9)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3', 'h6', 'O-O'])
    expect(game.ucis[8], 'castling as the king’s move, not king takes rook (e1h1)').toBe('e1g1')
  })

  it('leaves out tags the source doesn’t know', () => {
    const pgn = CARLSEN_NAKAMURA_PGN.replace('[Event "Chessable Masters Winners"]', '[Event "?"]').replace('[WhiteElo "2833"]\n', '')
    const game = candidateFromPgn('SirnWkMC', pgn)
    expect(game).not.toHaveProperty('event')
    expect(game).not.toHaveProperty('whiteElo')
    expect(game.blackElo).toBe(2802)
  })
})

// The pick (ui-ux 25): an opening's trunk and two of its chapters (the root's children), as standard UCI paths.
const TRUNK = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4']
const BC5 = [...TRUNK, 'f8c5']
const NF6 = [...TRUNK, 'g8f6']
const OPENING = { side: 'white' as const, trunk: TRUNK, chapters: [BC5, NF6] }

/** A candidate through `path`, `plies` long in all (filler moves past the path: the pick never replays them). */
function game(id: string, result: Candidate['result'], year: number, path: string[] = BC5, plies = 60): Candidate {
  const ucis = [...path, ...Array.from({ length: plies - path.length }, () => 'a2a3')]
  return { id, white: `White ${id}`, black: `Black ${id}`, year, result, sans: ucis.map(() => 'a3'), ucis }
}
const ids = (games: { id: string }[]) => games.map((g) => g.id)

describe('pickModelGames: 1–3 model games per opening', () => {
  it('prefers games your side won, then draws, and never one it lost', () => {
    const picked = pickModelGames([game('lost', '0-1', 2024), game('drawn', '1/2-1/2', 2024), game('won', '1-0', 2010)], OPENING)
    expect(ids(picked)).toEqual(['won', 'drawn'])
  })

  it('reads the result from your side: as Black, 0-1 is a win', () => {
    const black = { side: 'black' as const, trunk: ['e2e4', 'c7c5'], chapters: [] }
    const path = ['e2e4', 'c7c5', 'g1f3']
    const picked = pickModelGames([game('white-won', '1-0', 2024, path), game('black-won', '0-1', 2000, path)], black)
    expect(ids(picked)).toEqual(['black-won'])
  })

  it('drops games off the trunk and games under 25 moves', () => {
    const transposed = game('transposed', '1-0', 2024, ['g1f3', 'b8c6', 'e2e4', 'e7e5', 'f1c4', 'f8c5'])
    const short = game('short', '1-0', 2024, BC5, 48) // 24 moves
    const enough = game('enough', '1-0', 2000, BC5, 49) // White's 25th move is its last
    expect(ids(pickModelGames([transposed, short, enough], OPENING))).toEqual(['enough'])
  })

  it('prefers later years, and keeps at most 3', () => {
    const games = [2001, 2019, 2005, 2023, 2010].map((y) => game(`y${y}`, '1-0', y))
    expect(ids(pickModelGames(games, OPENING))).toEqual(['y2023', 'y2019', 'y2010'])
  })

  it('spreads over chapters before taking a second game from one', () => {
    const games = [game('bc5-a', '1-0', 2023), game('bc5-b', '1-0', 2022), game('bc5-c', '1-0', 2021), game('nf6', '1-0', 1999, NF6)]
    expect(ids(pickModelGames(games, OPENING))).toEqual(['bc5-a', 'nf6', 'bc5-b'])
  })

  it('takes a win in a chapter already picked over a draw in a new one', () => {
    const games = [game('bc5-a', '1-0', 2023), game('bc5-b', '1-0', 2000), game('nf6-draw', '1/2-1/2', 2024, NF6)]
    expect(ids(pickModelGames(games, OPENING))).toEqual(['bc5-a', 'bc5-b', 'nf6-draw'])
  })

  it('takes a second game between the same players in the same year only after every other (they would read alike)', () => {
    const rematch = (id: string, year: number, white: string, black: string) => ({ ...game(id, '1-0', year), white, black })
    const games = [
      rematch('first', 2020, 'Nepomniachtchi, I..', 'Carlsen, M..'),
      rematch('second', 2020, 'Nepomniachtchi, Ian', 'Carlsen, Magnus'),
      rematch('other', 2019, 'Caruana, F.', 'Carlsen, M.'),
      rematch('next-year', 2021, 'Nepomniachtchi, I.', 'Carlsen, M.'),
    ]
    expect(ids(pickModelGames(games, OPENING))).toEqual(['next-year', 'first', 'other'])
    expect(ids(pickModelGames(games.slice(0, 2), OPENING)), 'still taken when nothing else is left').toEqual(['first', 'second'])
  })

  it('lists each game once, and gives the committed fields only (no UCI)', () => {
    const picked = pickModelGames([game('a', '1-0', 2020), game('a', '1-0', 2020)], OPENING)
    expect(picked).toHaveLength(1)
    expect(picked[0]).not.toHaveProperty('ucis')
    expect(Object.keys(picked[0]).sort()).toEqual(['black', 'id', 'result', 'sans', 'white', 'year'])
  })

  it('picks none when no game qualifies', () => {
    expect(pickModelGames([game('lost', '0-1', 2024)], OPENING)).toEqual([])
  })
})
