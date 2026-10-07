import type { BandId, Side } from '../openings'
import { moveState } from '../progress/progress'
import type { GameSummary, Progress } from '../progress/progress'

/**
 * The Your games report for one opening as one side (gamification spec "Your games section"): how the games
 * went, how long you stayed in book, where you left it most, and which of your moves those games needed that
 * you haven't practised. Pure.
 */
export interface Hotspot {
  key: string
  nodeId: string | null
  bandId: BandId
  atPly: number
  taughtSan: string
  playedSans: string[] // what you played there instead, most common first
  count: number
  gameIds: string[] // the games that left there, newest first (the popup steps through them)
}

export interface Unpractised {
  key: string
  label: string
  count: number
}

export interface OpeningReport {
  games: number
  wins: number
  draws: number
  losses: number
  score: number // (wins + draws / 2) / games, 0 with no games
  adherence: number // the share of games where you never left the book first
  avgDepth: number // mean plies in book
  offTree: number // the share of games where the opponent played a move the tree doesn't keep
  hotspots: Hotspot[] // by count, then earliest
  unpractised: Unpractised[] // by count
  newest: GameSummary | null
}

const byCount = <T extends { count: number }>(a: T, b: T) => b.count - a.count

/** The opening's games as one side with their ids, newest first. */
export function gamesWithIds(p: Progress, openingId: string, side: Side): { id: string; game: GameSummary }[] {
  return Object.entries(p.games)
    .filter(([, g]) => g.openingId === openingId && g.side === side)
    .map(([id, game]) => ({ id, game }))
    .sort((a, b) => b.game.playedAt - a.game.playedAt)
}

export function openingReport(p: Progress, openingId: string, side: Side): OpeningReport {
  const withIds = gamesWithIds(p, openingId, side)
  const games = withIds.map((x) => x.game)
  const n = games.length
  const wins = games.filter((g) => g.result === 'win').length
  const draws = games.filter((g) => g.result === 'draw').length
  const losses = n - wins - draws
  const stayed = games.filter((g) => g.leftFirst !== 'you').length
  const offTree = games.filter((g) => g.leftFirst === 'opponent').length

  const spots = new Map<string, Hotspot & { plays: Map<string, number> }>()
  for (const { id, game: g } of withIds) {
    if (g.leftFirst !== 'you' || g.atKey === null || g.atPly === null || g.taughtSan === null) continue
    const spot = spots.get(g.atKey) ?? {
      key: g.atKey,
      nodeId: g.nodeId,
      bandId: g.bandId,
      atPly: g.atPly,
      taughtSan: g.taughtSan,
      playedSans: [],
      count: 0,
      gameIds: [],
      plays: new Map<string, number>(),
    }
    spot.count++
    spot.gameIds.push(id)
    if (g.playedSan !== null) spot.plays.set(g.playedSan, (spot.plays.get(g.playedSan) ?? 0) + 1)
    spots.set(g.atKey, spot)
  }
  const hotspots: Hotspot[] = [...spots.values()]
    .map(({ plays, ...spot }) => ({ ...spot, playedSans: [...plays.entries()].sort((a, b) => b[1] - a[1]).map(([san]) => san) }))
    .sort((a, b) => byCount(a, b) || a.atPly - b.atPly)

  const need = new Map<string, Unpractised>()
  for (const g of games) {
    for (const { key, label } of g.needed) {
      if (moveState(p, key) !== 'new') continue
      const u = need.get(key) ?? { key, label, count: 0 }
      u.count++
      need.set(key, u)
    }
  }
  const unpractised = [...need.values()].sort(byCount)

  return {
    games: n,
    wins,
    draws,
    losses,
    score: n === 0 ? 0 : (wins + draws / 2) / n,
    adherence: n === 0 ? 0 : stayed / n,
    avgDepth: n === 0 ? 0 : games.reduce((sum, g) => sum + g.inBookPlies, 0) / n,
    offTree: n === 0 ? 0 : offTree / n,
    hotspots,
    unpractised,
    newest: games[0] ?? null,
  }
}
