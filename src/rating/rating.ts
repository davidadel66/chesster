import { isGameSpeed } from '../progress/progress'
import type { GameSpeed, GameSummary, ImportSource } from '../progress/progress'
import { toLichessScale } from './convert'

/** The speed choice looks this many days back first. */
export const RATING_WINDOW_DAYS = 90
/** The bot's rating when you have none (one-tree spec "Bots at your rating"). */
export const DEFAULT_BOT_RATING = 1100

const DAY_MS = 86_400_000

/** The speed played most among `games`; a tie goes to the speed of the newest of them. Null with none. */
function mostPlayedSpeed(games: { speed: GameSpeed; at: number }[]): GameSpeed | null {
  const counts = new Map<GameSpeed, { n: number; newest: number }>()
  for (const g of games) {
    const c = counts.get(g.speed) ?? { n: 0, newest: -Infinity }
    counts.set(g.speed, { n: c.n + 1, newest: Math.max(c.newest, g.at) })
  }
  let best: GameSpeed | null = null
  for (const [speed, c] of counts) {
    const b = best === null ? undefined : counts.get(best)
    if (b === undefined || c.n > b.n || (c.n === b.n && c.newest > b.newest)) best = speed
  }
  return best
}

/**
 * Your rating on Lichess's scale (one-tree spec "Bots at your rating"), from your imported games (never bot
 * games) in blitz, rapid or classical with your own rating: Lichess when you have any such Lichess game, else
 * Chess.com; the speed played most in the last 90 days (a tie to the newest game's speed; none in 90 days: over
 * all of them); that speed's newest game's rating, converted. Null without an eligible game.
 */
export function yourRating(games: Iterable<GameSummary>, now: number): number | null {
  const eligible: { site: ImportSource; speed: GameSpeed; at: number; value: number }[] = []
  for (const g of games) {
    if (g.source === 'bot' || !isGameSpeed(g.speed)) continue
    const played = g.ratings?.[g.side]
    if (typeof played !== 'number' || !Number.isFinite(played)) continue
    const value = toLichessScale(g.source, g.speed, played)
    if (value !== null) eligible.push({ site: g.source, speed: g.speed, at: g.playedAt, value })
  }
  const site: ImportSource = eligible.some((g) => g.site === 'lichess') ? 'lichess' : 'chesscom'
  const onSite = eligible.filter((g) => g.site === site)
  const recent = onSite.filter((g) => g.at >= now - RATING_WINDOW_DAYS * DAY_MS)
  const speed = mostPlayedSpeed(recent.length > 0 ? recent : onSite)
  if (speed === null) return null
  const newest = onSite.filter((g) => g.speed === speed).reduce((a, b) => (b.at > a.at ? b : a))
  return newest.value
}

/** The bot's rating: yours rounded to the nearest 50, or `DEFAULT_BOT_RATING` without one. */
export const botRatingFor = (yours: number | null): number => (yours === null ? DEFAULT_BOT_RATING : Math.round(yours / 50) * 50)
