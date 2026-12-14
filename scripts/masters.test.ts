import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { MastersFile, OpeningTree } from '../src/tree/types'
import {
  PGN,
  TOP_GAMES,
  candidateFromPgn,
  classicalOverTheBoard,
  enoughModelGames,
  mastersPgnUrl,
  mastersUrl,
  normalName,
  pickModelGames,
  pickOpening,
  positionsToAsk,
  wonResult,
} from './masters'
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

  it('marks it classical over the board only when its tags say so (this one: chess.com, online)', () => {
    expect(candidateFromPgn('SirnWkMC', CARLSEN_NAKAMURA_PGN).classical).toBe(false)
    const candidates = CARLSEN_NAKAMURA_PGN.replace('Chessable Masters Winners', 'Candidates Tournament').replace('chess.com INT', 'Ekaterinburg')
    expect(candidateFromPgn('SirnWkMC', candidates).classical).toBe(true)
  })

  it('writes each player the one way the name table says', () => {
    const pgn = CARLSEN_NAKAMURA_PGN.replace('Carlsen, M.', 'So, W..').replace('Nakamura, Hi', 'Ding, Liren')
    const game = candidateFromPgn('SirnWkMC', pgn)
    expect([game.white, game.black]).toEqual(['So, W.', 'Ding Liren'])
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
function game(id: string, result: Candidate['result'], year: number, path: string[] = BC5, plies = 60, classical = true): Candidate {
  const ucis = [...path, ...Array.from({ length: plies - path.length }, () => 'a2a3')]
  return { id, white: `White ${id}`, black: `Black ${id}`, year, result, sans: ucis.map(() => 'a3'), ucis, classical }
}
const online = (id: string, result: Candidate['result'], year: number, path: string[] = BC5) => game(id, result, year, path, 60, false)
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

  it('takes classical over-the-board games first, wins then draws, and falls back on the rest the same way', () => {
    const games = [online('online-win', '1-0', 2025), game('classical-draw', '1/2-1/2', 2001), game('classical-win', '1-0', 1990), online('online-draw', '1/2-1/2', 2025)]
    expect(ids(pickModelGames(games, OPENING))).toEqual(['classical-win', 'classical-draw', 'online-win'])
    expect(ids(pickModelGames(games.filter((g) => g.id !== 'classical-draw'), OPENING))).toEqual(['classical-win', 'online-win', 'online-draw'])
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

describe('the build’s smaller rules', () => {
  it('wonResult: the result your side wins', () => {
    expect(wonResult('white')).toBe('1-0')
    expect(wonResult('black')).toBe('0-1')
  })

  it('classicalOverTheBoard: not online, no faster format named, and an event to read', () => {
    const yes: [string, string | undefined][] = [
      ['76th Tata Steel Masters', 'Wijk aan Zee NED'],
      ['Candidates Tournament', 'Ekaterinburg'],
      ['12th Norway Chess 2024', 'Stavanger NOR'],
      ['FIDE World Cup 2023', undefined],
      ['FIDE Grand Prix Tbilisi 2015', 'Tbilisi GEO'],
      ['Botvinnik Memorial m 2001', 'Moscow RUS'],
      ['Croatia GCT 2019', 'Zagreb CRO'],
      ['Grand Slam Final 5th', 'Bilbao ESP'],
    ]
    const no: [string | undefined, string | undefined][] = [
      ['Chessable Masters Winners', 'chess.com INT'],
      ['Opera Euro Rapid KO 2021', 'chess24.com INT'],
      ['Saint Louis Blitz 2017', 'Saint Louis USA'],
      ['World Rapid 2024', 'New York USA'],
      ['WCh Rapid TB 2018', 'London ENG'],
      ['12th Norway Armageddon 2024', 'Stavanger NOR'],
      ['chess.com Speed 1m+1spm 2017', undefined],
      ['SpeedChess Final 2024', 'Paris FRA'],
      ['Tata Steel India Rapid', 'Kolkata IND'],
      ['Norway Chess Blitz', 'Stavanger NOR'],
      ['Global Chess League 2023', 'Dubai UAE'],
      ['TechM GCL 2024', 'London ENG'],
      ['Clutch Chess: Champions', 'Saint Louis USA'],
      ['Titled Tuesday', 'lichess.org'],
      ["Botvinnik Memorial m 5' 2001", 'Moscow RUS'],
      ["Botvinnik Memorial m 25'", 'Moscow RUS'],
      ['Casino Bern 15+10', 'Bern SUI'],
      ['Zurich CC 60min', 'Zurich SUI'],
      ['Oslo Esports Cup 2022', 'Oslo NOR'],
      ['FTX Crypto Cup 2022', 'Miami USA'],
      ['CCT Final RR 2024', 'Oslo NOR'],
      ['Carlsen-Ding Showdown G20', 'Saint Louis USA'],
      ['Keres Memorial rap', 'Tallinn EST'],
      ['5th Asian Indoor 2017', 'Ashgabat TKM'],
      ['WC44/ct/2', 'ICCF'],
      ['FICGS__CHESS__WCH_CANDIDATES_FINAL__000', 'FICGS'],
      [undefined, 'Wijk aan Zee NED'],
    ]
    for (const [event, site] of yes) expect(classicalOverTheBoard(event, site), event).toBe(true)
    for (const [event, site] of no) expect(classicalOverTheBoard(event, site), event ?? 'no event').toBe(false)
  })

  it('normalName: a surname-first player written whole, whatever the source’s form; stray dots tidied; the rest as given', () => {
    expect(normalName('Ding, Liren')).toBe('Ding Liren')
    expect(normalName('Ding Liren')).toBe('Ding Liren')
    expect(normalName('Ding, L.')).toBe('Ding Liren')
    expect(normalName('Wei, Yi')).toBe('Wei Yi')
    expect(normalName('Yu, Yangyi')).toBe('Yu Yangyi')
    expect(normalName('So, W..')).toBe('So, W.')
    expect(normalName(' Carlsen,  Magnus ')).toBe('Carlsen, Magnus')
    expect(normalName('Nakamura, Hi')).toBe('Nakamura, Hi')
    expect(normalName('Dingle, L.')).toBe('Dingle, L.')
  })

  it('mastersUrl / mastersPgnUrl: the masters explorer at a position, with 15 top games and no moves; a game’s PGN', () => {
    const u = new URL(mastersUrl(['e2e4', 'e7e5']))
    expect(`${u.origin}${u.pathname}`).toBe('https://explorer.lichess.org/masters')
    expect(Object.fromEntries(u.searchParams)).toEqual({ play: 'e2e4,e7e5', moves: '0', topGames: '15' })
    expect(mastersPgnUrl('uJ9AIo6J')).toBe('https://explorer.lichess.org/masters/pgn/uJ9AIo6J')
  })

  it('TOP_GAMES / PGN: the readers accept what the explorer answers and refuse anything else', () => {
    const top = { white: 1, draws: 2, black: 3, moves: [], topGames: [{ id: 'a', winner: 'white' }, { id: 'b', winner: null }] }
    expect(TOP_GAMES.parse(JSON.stringify(top))).toEqual([{ id: 'a', winner: 'white' }, { id: 'b', winner: null }])
    expect(TOP_GAMES.parse(JSON.stringify({ moves: [] })), 'no top games at a rare position').toEqual([])
    expect(TOP_GAMES.parse('<html></html>')).toBeUndefined()
    expect(TOP_GAMES.parse(JSON.stringify({ topGames: [{ winner: 'white' }] })), 'a game without an id').toBeUndefined()
    expect(PGN.parse(CARLSEN_NAKAMURA_PGN)).toBe(CARLSEN_NAKAMURA_PGN)
    expect(PGN.parse('')).toBeUndefined()
    expect(PGN.parse('<html>Not found</html>')).toBeUndefined()
  })
})

describe('what the build asks, and when it stops', () => {
  const ITALIAN = JSON.parse(readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree
  const italian = pickOpening(ITALIAN, 'white')

  it('pickOpening: your side, the trunk, and each chapter’s path (the trunk through the opponent’s reply)', () => {
    expect(italian.side).toBe('white')
    expect(italian.trunk).toEqual(TRUNK)
    expect(italian.chapters).toEqual([NF6, BC5, [...TRUNK, 'h7h6'], [...TRUNK, 'd7d6']])
  })

  it('positionsToAsk: the trunk, then every chapter, then the main line, each once', () => {
    const asked = positionsToAsk(ITALIAN)
    expect(asked.slice(0, 5)).toEqual([TRUNK, ...italian.chapters])
    expect(asked[5]).toEqual([...NF6, 'f3g5'])
    expect(asked).toHaveLength(8)
    expect(new Set(asked.map((p) => p.join())).size).toBe(asked.length)
  })

  it('enoughModelGames: three classical wins over three chapters stop it; anything less asks on', () => {
    const H6 = [...TRUNK, 'h7h6']
    const spread = [game('a', '1-0', 2020, BC5), game('b', '1-0', 2020, NF6), game('c', '1-0', 2020, H6)]
    expect(enoughModelGames(spread, italian)).toBe(true)
    expect(enoughModelGames(spread.slice(0, 2), italian), 'two games').toBe(false)
    expect(enoughModelGames([...spread.slice(0, 2), game('c', '1-0', 2020, BC5)], italian), 'one chapter twice').toBe(false)
    expect(enoughModelGames([...spread.slice(0, 2), game('c', '1/2-1/2', 2020, H6)], italian), 'a draw').toBe(false)
    expect(enoughModelGames([...spread.slice(0, 2), online('c', '1-0', 2020, H6)], italian), 'an online game').toBe(false)
    const twoChapters = { ...italian, chapters: [BC5, NF6] }
    expect(enoughModelGames([game('a', '1-0', 2020, BC5), game('b', '1-0', 2020, NF6), game('c', '1-0', 2019, BC5)], twoChapters), 'every chapter covered').toBe(true)
  })
})

describe('the committed masters files', () => {
  const DATA = new URL('../src/data/', import.meta.url)
  const files = readdirSync(DATA).filter((f) => f.endsWith('.masters.json'))

  it.each(files)('%s: every player written as the name table writes them', (file) => {
    const { games } = JSON.parse(readFileSync(new URL(file, DATA), 'utf8')) as MastersFile
    for (const g of games) for (const name of [g.white, g.black]) expect(normalName(name), `${g.id}: ${name}`).toBe(name)
  })
})
