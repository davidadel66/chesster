/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AVAILABLE, OPENINGS } from '../openings'
import type { OpeningId } from '../openings'
import type { GameSummary } from '../progress/progress'
import type { OpeningTree } from '../tree/types'
import { gameId, pgnToUci, toSiteGame as fromChesscom } from './chesscom'
import type { ChesscomGameJson } from './chesscom'
import { matchAll } from './import'
import { sanToUci, toSiteGame as fromLichess } from './lichess'
import type { LichessGameJson } from './lichess'
import { matchGame, openingOf, treeIndex, walkCount, walkGame } from './match'
import type { SiteGame } from './match'

/**
 * The one-replay walk against master's matcher (fast-sync 01). `walk.golden.json` is a sample of the bench's
 * seeded fixture (scripts/sync-fixture.ts): 35 games in both sites' shapes, with the summaries master's
 * `openingOf` + `matchGame` gave them before the walk existed (null: in no opening). It follows the committed
 * trees: after a `build-tree` run that changes a line these games follow, check the differences are the
 * trees' and write it again with `npm run bench-sync -- --write-golden`.
 */
const golden = JSON.parse(readFileSync(new URL('./__fixtures__/walk.golden.json', import.meta.url), 'utf8')) as {
  username: string
  chesscom: ChesscomGameJson[]
  lichess: LichessGameJson[]
  summaries: Record<string, GameSummary | null>
}
const trees = new Map<OpeningId, OpeningTree>()
const readTree = (id: OpeningId): OpeningTree => {
  let tree = trees.get(id)
  if (!tree) trees.set(id, (tree = JSON.parse(readFileSync(new URL(`../data/${id}.tree.json`, import.meta.url), 'utf8')) as OpeningTree))
  return tree
}
const loadTree = (id: OpeningId) => Promise.resolve(readTree(id))
const available = OPENINGS.filter((o) => (AVAILABLE as readonly string[]).includes(o.id))
const asStored = (summaries: Record<string, GameSummary | null>) => JSON.parse(JSON.stringify(summaries)) as unknown

const games = (): { chesscom: SiteGame[]; lichess: SiteGame[] } => ({
  chesscom: golden.chesscom.map((r) => fromChesscom(r, golden.username)!),
  lichess: golden.lichess.map((r) => fromLichess(r, golden.username)!),
})

describe('the one-replay walk', () => {
  it('the sample covers both sites, both sides, games in and out of the openings', () => {
    const all = Object.values(golden.summaries)
    expect(all.length).toBeGreaterThanOrEqual(30)
    expect(golden.chesscom.length).toBeGreaterThan(10)
    expect(golden.lichess.length).toBeGreaterThan(10)
    expect(all.filter((s) => s === null).length).toBeGreaterThan(10)
    for (const source of ['chesscom', 'lichess']) {
      for (const side of ['white', 'black']) expect(all.some((s) => s?.source === source && s.side === side), `${source} as ${side}`).toBe(true)
    }
    expect(new Set(all.map((s) => s?.leftFirst))).toEqual(new Set([undefined, 'you', 'opponent', 'line-ended']))
  })

  it('gives every sample game the summary master’s matcher gave it', async () => {
    const { chesscom, lichess } = games()
    const found: Record<string, GameSummary | null> = {}
    for (const g of [...chesscom, ...lichess]) found[g.id] = null
    Object.assign(found, (await matchAll(chesscom, loadTree, 'chesscom')).games, (await matchAll(lichess, loadTree, 'lichess')).games)
    expect(asStored(found)).toStrictEqual(golden.summaries)
  })

  it('openingOf and matchGame, on moves already replayed, still give the same summaries', () => {
    const found: Record<string, GameSummary | null> = {}
    const match = (g: SiteGame, moves: string[], source: 'chesscom' | 'lichess') => {
      const opening = openingOf({ side: g.side, moves }, available)
      found[g.id] = opening && matchGame({ ...g, moves }, readTree(opening.id), source)
    }
    const { chesscom, lichess } = games()
    chesscom.forEach((g, i) => match(g, pgnToUci(golden.chesscom[i].pgn!), 'chesscom'))
    lichess.forEach((g) => match(g, sanToUci(g.sans), 'lichess'))
    expect(asStored(found)).toStrictEqual(golden.summaries)
  })

  it('plays a game in no opening only to the longest trunk, and a matched game once', () => {
    const longest = Math.max(...available.map((o) => o.trunk.length))
    const { chesscom } = games()
    const out = chesscom.find((g) => golden.summaries[g.id] === null)!
    const inBook = chesscom.find((g) => golden.summaries[g.id] !== null)!
    expect(out.sans.length).toBeGreaterThan(longest)

    let before = walkCount.plies
    expect(walkGame(out, available)).toBeNull()
    expect(walkCount.plies - before).toBeLessThanOrEqual(longest)

    before = walkCount.plies
    const walk = walkGame(inBook, available)!
    const summary = walk.summary(readTree(walk.opening.id), 'chesscom')!
    expect(walkCount.plies - before).toBe(inBook.sans.length)
    expect(summary.moves).toHaveLength(inBook.sans.length)
  })

  it('builds a tree’s index once', () => {
    const tree = readTree('italian')
    const index = treeIndex(tree)
    const { chesscom, lichess } = games()
    for (const g of [...chesscom, ...lichess]) walkGame(g, available)?.summary(readTree(walkGame(g, available)!.opening.id), 'lichess')
    expect(treeIndex(tree)).toBe(index)
  })

  it('a Chess.com game with a move that cannot be played is no game; a Lichess game stops there', () => {
    const sans = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'Qxh7', 'a6']
    const game: SiteGame = { id: 'x', playedAt: 1, side: 'white', rating: null, sans, result: 'win' }
    const italian = readTree('italian')
    expect(walkGame({ ...game, whole: true }, available)!.summary(italian, 'chesscom')).toBeNull()
    expect(walkGame(game, available)!.summary(italian, 'lichess')!.moves).toEqual(sanToUci(sans.slice(0, 8)))
    expect(gameId('https://www.chess.com/game/live/7')).toBe('chesscom-7')
  })
})
