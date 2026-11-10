import type { BandId, Side } from '../openings'
import { moveState } from '../progress/progress'
import type { GameSummary, LeftFirst, Progress } from '../progress/progress'

/**
 * The Your games report (gamification ticket 08): one set of numbers, series and lists over the games you
 * select by opening and side. Pure; the entries are the record's games with their ids.
 */
export interface GameEntry {
  id: string
  game: GameSummary
}

export interface Selection {
  openings: ReadonlySet<string> // opening ids; empty = every opening
  sides: ReadonlySet<Side> // empty = both
}

export const everything: Selection = { openings: new Set(), sides: new Set() }

/** The record's games as entries, newest first. */
export function entriesOf(p: Progress): GameEntry[] {
  return Object.entries(p.games)
    .map(([id, game]) => ({ id, game }))
    .sort((a, b) => b.game.playedAt - a.game.playedAt)
}

export function select(entries: GameEntry[], sel: Selection): GameEntry[] {
  return entries.filter(
    ({ game }) => (sel.openings.size === 0 || sel.openings.has(game.openingId)) && (sel.sides.size === 0 || sel.sides.has(game.side)),
  )
}

/** Per opening (and the side you play it): how many of all your games, and the share, most played first. */
export interface MixEntry {
  openingId: string
  side: Side
  count: number
  share: number
}
export function openingMix(entries: GameEntry[]): MixEntry[] {
  const counts = new Map<string, MixEntry>()
  for (const { game } of entries) {
    const e = counts.get(game.openingId) ?? { openingId: game.openingId, side: game.side, count: 0, share: 0 }
    e.count++
    counts.set(game.openingId, e)
  }
  const total = entries.length
  return [...counts.values()].map((e) => ({ ...e, share: total === 0 ? 0 : e.count / total })).sort((a, b) => b.count - a.count)
}

export interface Kpis {
  games: number
  wins: number
  draws: number
  losses: number
  score: number
  adherence: number // share of games where you never left first
  avgDepth: number // mean plies in book
  offTree: number // share where the opponent left
}
const scoreOf = (games: GameSummary[]): number => {
  if (games.length === 0) return 0
  const points = games.reduce((s, g) => s + (g.result === 'win' ? 1 : g.result === 'draw' ? 0.5 : 0), 0)
  return points / games.length
}
export function kpis(entries: GameEntry[]): Kpis {
  const games = entries.map((e) => e.game)
  const n = games.length
  return {
    games: n,
    wins: games.filter((g) => g.result === 'win').length,
    draws: games.filter((g) => g.result === 'draw').length,
    losses: games.filter((g) => g.result === 'loss').length,
    score: scoreOf(games),
    adherence: n === 0 ? 0 : games.filter((g) => g.leftFirst !== 'you').length / n,
    avgDepth: n === 0 ? 0 : games.reduce((s, g) => s + g.inBookPlies, 0) / n,
    offTree: n === 0 ? 0 : games.filter((g) => g.leftFirst === 'opponent').length / n,
  }
}

/** One bar per game, oldest first: how far it stayed in book and who left (the chart "Where the book ended"). */
export interface DepthPoint {
  id: string
  playedAt: number
  plies: number
  leftFirst: LeftFirst
  result: GameSummary['result']
  openingId: string
}
export function depthSeries(entries: GameEntry[]): DepthPoint[] {
  return entries
    .map(({ id, game }) => ({ id, playedAt: game.playedAt, plies: game.inBookPlies, leftFirst: game.leftFirst, result: game.result, openingId: game.openingId }))
    .sort((a, b) => a.playedAt - b.playedAt)
}

/** Your score when you stayed in book (the opponent left, or the line ended) against when you left first. */
export interface ScoreSplit {
  stayed: { games: number; score: number }
  left: { games: number; score: number }
}
export function scoreSplit(entries: GameEntry[]): ScoreSplit {
  const games = entries.map((e) => e.game)
  const stayed = games.filter((g) => g.leftFirst !== 'you')
  const left = games.filter((g) => g.leftFirst === 'you')
  return { stayed: { games: stayed.length, score: scoreOf(stayed) }, left: { games: left.length, score: scoreOf(left) } }
}

/** The most played opening of the selection with its own numbers; null with no games. */
export function topOpening(entries: GameEntry[]): (MixEntry & Kpis) | null {
  const mix = openingMix(entries)
  if (mix.length === 0) return null
  const top = mix[0]
  return { ...top, ...kpis(entries.filter((e) => e.game.openingId === top.openingId)) }
}

const byCount = <T extends { count: number }>(a: T, b: T) => b.count - a.count

/** A position where you left the book, across the games that left there (gamification "Your games section"). */
export interface Hotspot {
  key: string
  openingId: string
  nodeId: string | null
  bandId: BandId
  atPly: number
  taughtSan: string
  playedSans: string[] // what you played there instead, most common first
  count: number
  gameIds: string[] // the games that left there, in the entries' order (newest first; the popup steps through them)
}

/** A move your games needed that you haven't practised (still New), with how many games needed it. */
export interface Unpractised {
  key: string
  label: string
  count: number
}

/** Hotspots over the selection, per opening and position: by count, then earliest. */
export function hotspotsOf(entries: GameEntry[]): Hotspot[] {
  const spots = new Map<string, Hotspot & { plays: Map<string, number> }>()
  for (const { id, game: g } of entries) {
    if (g.leftFirst !== 'you' || g.atKey === null || g.atPly === null || g.taughtSan === null) continue
    const k = `${g.openingId}|${g.atKey}`
    const spot = spots.get(k) ?? {
      key: g.atKey,
      openingId: g.openingId,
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
    spots.set(k, spot)
  }
  return [...spots.values()]
    .map(({ plays, ...spot }) => ({ ...spot, playedSans: [...plays.entries()].sort((a, b) => b[1] - a[1]).map(([san]) => san) }))
    .sort((a, b) => byCount(a, b) || a.atPly - b.atPly)
}

/** The moves the selected games needed that are still New, by how many games needed them. */
export function unpractisedOf(p: Progress, entries: GameEntry[]): Unpractised[] {
  const need = new Map<string, Unpractised>()
  for (const { game } of entries) {
    for (const { key, label } of game.needed) {
      if (moveState(p, key) !== 'new') continue
      const u = need.get(key) ?? { key, label, count: 0 }
      u.count++
      need.set(key, u)
    }
  }
  return [...need.values()].sort(byCount)
}
