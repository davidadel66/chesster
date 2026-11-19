/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AVAILABLE, OPENINGS } from '../openings'
import type { OpeningId } from '../openings'
import type { GameSummary } from '../progress/progress'
import type { OpeningTree } from '../tree/types'
import { pgnToUci, toSiteGame as fromChesscom } from './chesscom'
import type { ChesscomGameJson } from './chesscom'
import { matchAll, rematchAll, rereadNeeded } from './import'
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
  })

  describe('the re-match (fast-sync 06)', () => {
    const DAY = 86_400_000
    /** The sample's games as the sync stores them: what the site path gives, through JSON as the table holds it. */
    const siteSummaries = async () => {
      const { chesscom, lichess } = games()
      return {
        chesscom: asStored((await matchAll(chesscom, loadTree, 'chesscom')).games) as Record<string, GameSummary>,
        lichess: asStored((await matchAll(lichess, loadTree, 'lichess')).games) as Record<string, GameSummary>,
      }
    }
    const rows = (summaries: Record<string, GameSummary>) => Object.entries(summaries).map(([id, summary]) => ({ id, summary }))

    it('gives every stored game, from its stored moves alone, the summary the site’s read gives it: nothing to rewrite', async () => {
      const site = await siteSummaries()
      expect(Object.keys(site.chesscom).length + Object.keys(site.lichess).length).toBe(Object.values(golden.summaries).filter((s) => s !== null).length)
      expect(await rematchAll(rows(site.chesscom), loadTree, 'chesscom')).toEqual({})
      expect(await rematchAll(rows(site.lichess), loadTree, 'lichess')).toEqual({})
    })

    it('corrects a stale match (another opening, book depth, exit) to exactly the site read’s summary, whatever the stored key order', async () => {
      const site = await siteSummaries()
      for (const source of ['chesscom', 'lichess'] as const) {
        const stale = rows(site[source]).map(({ id, summary }) => ({
          id,
          // An older matcher's verdict; the game itself (side, moves, result, time, ratings) as stored, keys reversed as jsonb may hand them back.
          summary: Object.fromEntries(
            Object.entries({ ...summary, openingId: 'london', inBookPlies: 1, leftFirst: 'you', atKey: 'x', atPly: 1, playedSan: 'a3', taughtSan: 'a4', nodeId: 'n', needed: [] }).reverse(),
          ) as unknown as GameSummary,
        }))
        const fixed = await rematchAll(stale, loadTree, source)
        expect(asStored(fixed)).toStrictEqual(site[source])
      }
    })

    it('rewrites only the games whose summary differs', async () => {
      const { lichess } = await siteSummaries()
      const [first, ...rest] = rows(lichess)
      const fixed = await rematchAll([{ id: first.id, summary: { ...first.summary, inBookPlies: first.summary.inBookPlies + 1 } }, ...rest], loadTree, 'lichess')
      expect(Object.keys(fixed)).toEqual([first.id])
      expect(fixed[first.id]).toEqual(first.summary)
    })

    it('leaves alone a game that is in no opening now, and one stored without moves', async () => {
      const { lichess } = await siteSummaries()
      const [a, b] = rows(lichess)
      const moved = { id: a.id, summary: { ...a.summary, moves: ['a2a3', 'a7a6', 'b2b3', 'b7b6', 'c2c3', 'c7c6', 'd2d3', 'd7d6', 'e2e3', 'e7e6'] } }
      const { moves: _moves, ...bare } = b.summary
      expect(await rematchAll([moved, { id: b.id, summary: { ...bare, inBookPlies: 1 } }], loadTree, 'lichess')).toEqual({})
    })

    it('loads each opening’s tree once, and only the openings the games are in', async () => {
      const { lichess } = await siteSummaries()
      const loaded: string[] = []
      await rematchAll(rows(lichess), (id) => (loaded.push(id), loadTree(id)), 'lichess')
      expect(loaded.slice().sort()).toEqual([...new Set(Object.values(lichess).map((s) => s.openingId))].sort())
    })

    it('plays a stored game no further than its book', async () => {
      const { lichess } = await siteSummaries()
      const all = rows(lichess)
      const before = walkCount.plies
      await rematchAll(all, loadTree, 'lichess')
      expect(walkCount.plies - before).toBeLessThan(all.reduce((n, g) => n + g.summary.moves!.length, 0) / 2)
    })

    it('the site must be read again only for a stored game without moves inside the first-sync window', () => {
      const now = Date.UTC(2026, 10, 19)
      const game = (playedAt: number, moves?: string[]) => ({ id: 'g', summary: { playedAt, ...(moves ? { moves } : {}) } as GameSummary })
      expect(rereadNeeded([], now)).toBe(false)
      expect(rereadNeeded([game(now - DAY, ['e2e4'])], now)).toBe(false)
      expect(rereadNeeded([game(now - DAY, ['e2e4']), game(now - 364 * DAY)], now)).toBe(true)
      expect(rereadNeeded([game(now - DAY, [])], now), 'no moves at all').toBe(true)
      expect(rereadNeeded([game(now - 366 * DAY)], now), 'older than the window: the site would not send it').toBe(false)
    })
  })
})
