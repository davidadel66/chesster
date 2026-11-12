/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { DEFAULT_BAND, ITALIAN, OPENINGS, RUY_LOPEZ } from '../openings'
import { positionKey } from '../tree/annotations'
import { lineMoves } from '../tree/format'
import type { OpeningTree } from '../tree/types'
import { matchGame, openingOf } from './match'
import type { PlayedGame } from './match'

const readTree = (id: string): OpeningTree =>
  JSON.parse(readFileSync(new URL(`../data/${id}.tree.json`, import.meta.url), 'utf8')) as OpeningTree
const italian = readTree('italian')
const sicilian = readTree('sicilian')

const game = (moves: string[], side: 'white' | 'black' = 'white', rating: number | null = 1500): PlayedGame => ({
  id: 'g1',
  playedAt: 1_700_000_000_000,
  side,
  rating,
  moves,
  result: 'win',
})

/** A line of the Italian at 1400–1600 to `leafId`, as UCI, and the leaf's path of taught moves. */
const bandOf = (tree: OpeningTree, id: string) => tree.bands.find((b) => b.bandId === id)!
const lineUci = (tree: OpeningTree, bandId: string, nodeId: string) =>
  lineMoves(tree, bandOf(tree, bandId), nodeId).map((m) => m.uci)

/** A leaf of the band with at least two taught moves after the trunk and a child-bearing parent. */
function deepLeaf(tree: OpeningTree, bandId: string): string {
  const band = bandOf(tree, bandId)
  const leaves = Object.values(band.nodes).filter((n) => n.children.length === 0 && n.learnerMove && n.depth >= 2)
  return leaves.sort((a, b) => b.depth - a.depth)[0].id
}

describe('openingOf', () => {
  it('finds the opening whose trunk the game reaches, the longest trunk winning', () => {
    expect(openingOf(game(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6']), OPENINGS)?.id).toBe('italian')
    expect(openingOf(game(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6']), OPENINGS)?.id).toBe('ruy-lopez')
    // 1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4: the Scotch (7 plies) over the King's Pawn Game as White (none: it's Black's)
    expect(openingOf(game(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'd2d4', 'e5d4', 'f3d4']), OPENINGS)?.id).toBe('scotch')
  })

  it('matches by position, so a different move order into the trunk still counts', () => {
    // 1.e4 e5 2.Bc4 Nc6 3.Nf3 reaches the Italian's trunk position.
    expect(openingOf(game(['e2e4', 'e7e5', 'f1c4', 'b8c6', 'g1f3', 'g8f6']), [ITALIAN, RUY_LOPEZ])?.id).toBe('italian')
  })

  it('matches only openings you play as the game side, and needs the whole trunk', () => {
    expect(openingOf(game(['e2e4', 'c7c5', 'g1f3'], 'black'), OPENINGS)?.id).toBe('sicilian')
    expect(openingOf(game(['e2e4', 'c7c5', 'g1f3'], 'white'), OPENINGS)).toBeNull()
    expect(openingOf(game(['e2e4', 'e7e5', 'g1f3', 'b8c6']), [ITALIAN])).toBeNull()
    expect(openingOf(game(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4']), [ITALIAN])?.id, 'exactly the trunk counts').toBe('italian')
  })
})

describe('matchGame', () => {
  it('carries the speed, clock and ratings into the summary; a game without them (a bot game) gets nulls', () => {
    const moves = lineUci(italian, '1400-1600', deepLeaf(italian, '1400-1600'))
    const s = matchGame({ ...game(moves), speed: 'blitz', clock: '180+2', ratings: { white: 1500, black: 1620 } }, italian, 'lichess')
    expect(s).toMatchObject({ speed: 'blitz', clock: '180+2', ratings: { white: 1500, black: 1620 } })
    expect(matchGame(game(moves), italian, 'bot')).toMatchObject({ speed: null, clock: null, ratings: { white: null, black: null } })
  })

  it('a game that follows a whole line stays in book until the line ends', () => {
    const leaf = deepLeaf(italian, '1400-1600')
    const moves = lineUci(italian, '1400-1600', leaf)
    const s = matchGame(game([...moves, 'a7a6', 'a2a3'], 'white', 1500), italian, 'lichess')
    expect(s.openingId).toBe('italian')
    expect(s.bandId).toBe('1400-1600')
    expect(s.leftFirst).toBe('line-ended')
    expect(s.atKey).toBeNull()
    expect(s.inBookPlies).toBeGreaterThanOrEqual(moves.length - 1)
    expect(s.needed.length).toBeGreaterThan(0)
    expect(s.needed[0].label).toBe('1.e4')
    expect(s.needed.every((m) => m.key.includes('|'))).toBe(true)
  })

  it('a game that ends in book is line-ended at its last ply', () => {
    const s = matchGame(game(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6']), italian, 'lichess')
    expect(s.leftFirst).toBe('line-ended')
    expect(s.inBookPlies).toBe(6)
  })

  it('you left: the taught move, what you played, the key and the node', () => {
    // After the first reply at 1400–1600 the tree teaches a move; 4.a3 is not it.
    const band = bandOf(italian, '1400-1600')
    const first = band.nodes[band.nodes.root.children[0]]
    const before = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', first.opponentMove!.uci]
    expect(first.learnerMove!.uci).not.toBe('a2a3')
    const s = matchGame(game([...before, 'a2a3', 'a7a6']), italian, 'lichess')
    expect(s.leftFirst).toBe('you')
    expect(s.inBookPlies).toBe(6)
    expect(s.atPly).toBe(6)
    expect(s.playedSan).toBe('a3')
    const node = first
    expect(s.taughtSan).toBe(node.learnerMove?.san)
    expect(s.nodeId).toBe(first.id)
    const chess = new Chess()
    for (const u of before) chess.move({ from: u.slice(0, 2), to: u.slice(2, 4) })
    expect(s.atKey).toBe(positionKey(chess.fen()))
    expect(s.needed.at(-1)?.key).toBe(`${positionKey(chess.fen())}|${node.learnerMove?.uci}`)
  })

  it('the opponent left: a reply the tree does not keep', () => {
    const s = matchGame(game(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'a7a5', 'd2d4']), italian, 'lichess')
    expect(s.leftFirst).toBe('opponent')
    expect(s.inBookPlies).toBe(5)
    expect(s.atPly).toBe(5)
    expect(s.playedSan).toBe('a5')
    expect(s.taughtSan).toBeNull()
    expect(s.nodeId).toBe('root')
    // Your trunk moves were needed; nothing after the root.
    expect(s.needed.map((m) => m.label)).toEqual(['1.e4', '2.Nf3', '3.Bc4'])
  })

  it('a trunk move of yours played differently is you leaving inside the trunk', () => {
    // The game reached the Italian trunk position by another order, so 2.Bc4 instead of 2.Nf3 is not "leaving":
    // positions are what count, and the walk starts after the trunk.
    const s = matchGame(game(['e2e4', 'e7e5', 'f1c4', 'b8c6', 'g1f3', 'g8f6', 'd2d3', 'f8c5']), italian, 'lichess')
    expect(s.leftFirst).not.toBe('opponent')
    expect(s.inBookPlies).toBeGreaterThanOrEqual(6)
  })

  it('as Black in the Sicilian, the root has no move of yours; White leaving off-tree is the opponent', () => {
    const band = bandOf(sicilian, '1400-1600')
    const reply = band.nodes[band.nodes.root.children[0]]
    const s = matchGame(game(['e2e4', 'c7c5', reply.opponentMove!.uci, reply.learnerMove!.uci, 'a2a3'], 'black', 1500), sicilian, 'lichess')
    expect(s.side).toBe('black')
    expect(s.needed[0].label).toBe('1…c5')
    expect(s.needed[1].label).toBe(`2…${reply.learnerMove!.san}`)
    expect(s.inBookPlies).toBeGreaterThanOrEqual(4)
    const off = matchGame(game(['e2e4', 'c7c5', 'h2h4', 'd7d5'], 'black', 1500), sicilian, 'lichess')
    expect(off.leftFirst).toBe('opponent')
    expect(off.inBookPlies).toBe(2)
    expect(off.playedSan).toBe('h4')
  })

  it('uses the level of your rating in the game, falling back to the default', () => {
    expect(matchGame(game(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6'], 'white', 1200), italian, 'lichess').bandId).toBe('1200-1400')
    expect(matchGame(game(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6'], 'white', null), italian, 'bot').bandId).toBe(DEFAULT_BAND)
  })

  it('converts a Chess.com rating to Lichess’s scale first, by the game’s speed', () => {
    const moves = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6']
    // Chess.com rapid 1100 ≈ Lichess 1504; the same number on Lichess is 1000–1200.
    expect(matchGame({ ...game(moves, 'white', 1100), speed: 'rapid' }, italian, 'chesscom').bandId).toBe('1400-1600')
    expect(matchGame({ ...game(moves, 'white', 1100), speed: 'rapid' }, italian, 'lichess').bandId).toBe('1000-1200')
    // Chess.com blitz 800 ≈ 1293, rapid 1500 ≈ 1800.
    expect(matchGame({ ...game(moves, 'white', 800), speed: 'blitz' }, italian, 'chesscom').bandId).toBe('1200-1400')
    expect(matchGame({ ...game(moves, 'white', 1500), speed: 'rapid' }, italian, 'chesscom').bandId).toBe('1800plus')
    // The site's own numbers are kept in the summary.
    expect(matchGame({ ...game(moves, 'white', 1100), speed: 'rapid', ratings: { white: 1100, black: 1150 } }, italian, 'chesscom').ratings).toEqual({ white: 1100, black: 1150 })
  })

  it('matches a bot game at the bot’s own level, unconverted', () => {
    const moves = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6']
    expect(matchGame(game(moves, 'white', 1100), italian, 'bot').bandId).toBe('1000-1200')
    expect(matchGame(game(moves, 'white', 1500), italian, 'bot').bandId).toBe('1400-1600')
    expect(matchGame(game(moves, 'white', 2000), italian, 'bot').bandId).toBe('1800plus')
  })
})
