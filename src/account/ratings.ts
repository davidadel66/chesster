import { isGameSpeed } from '../progress/progress'
import type { GameSpeed, GameSummary, ImportSource } from '../progress/progress'

/** A rating chip on the Profile card: the player's rating at a site and speed, as of their newest game there. */
export interface RatingChip {
  site: ImportSource
  speed: GameSpeed
  rating: number
  /** Against the newest game at least `RATING_LOOKBACK_MS` older; null when there is none. */
  change: number | null
  /** The rated games at that site and speed. */
  games: number
}

export const RATING_LOOKBACK_MS = 30 * 86_400_000
const SITES: readonly ImportSource[] = ['lichess', 'chesscom']

/**
 * The Profile card's rating chips, from the stored games' own ratings (no site is asked): one chip per site,
 * for the speed played most there (a tie goes to the speed played last). Games without a speed or the player's
 * rating (bot games, games stored before game analysis) don't count. Lichess first.
 */
export function ratingChips(games: Iterable<GameSummary>): RatingChip[] {
  const rated = new Map<string, { site: ImportSource; speed: GameSpeed; list: { at: number; rating: number }[] }>()
  for (const g of games) {
    if (g.source === 'bot' || !isGameSpeed(g.speed)) continue
    const rating = g.ratings?.[g.side]
    if (typeof rating !== 'number' || !Number.isFinite(rating)) continue
    const key = `${g.source}|${g.speed}`
    const group = rated.get(key) ?? { site: g.source, speed: g.speed, list: [] }
    group.list.push({ at: g.playedAt, rating })
    rated.set(key, group)
  }
  const chips: RatingChip[] = []
  for (const site of SITES) {
    const groups = [...rated.values()].filter((g) => g.site === site)
    for (const g of groups) g.list.sort((a, b) => b.at - a.at)
    const best = groups.sort((a, b) => b.list.length - a.list.length || b.list[0].at - a.list[0].at)[0]
    if (!best) continue
    const [newest] = best.list
    const older = best.list.find((x) => x.at <= newest.at - RATING_LOOKBACK_MS)
    chips.push({ site, speed: best.speed, rating: newest.rating, change: older ? newest.rating - older.rating : null, games: best.list.length })
  }
  return chips
}
