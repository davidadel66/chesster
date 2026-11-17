import type { GameSpeed } from '../progress/progress'

/**
 * A rating on Lichess's scale (auto-level spec, "The conversion"; kept by one-tree for the bot's rating): the
 * bot's UCI_Elo is set from Lichess ratings, so a Chess.com rating is converted first (`yourRating`).
 *
 * Source: ChessGoals' rating comparison, updated July 2026 (https://chessgoals.com/rating-comparison/), an
 * equipercentile matching of players with accounts on both sites (RD < 150); method at
 * https://chessgoals.com/rating-comparison-explained/. The linear fits read off its tables:
 *   Lichess rapid ≈ 0.74 · Chess.com rapid + 690
 *   Lichess blitz ≈ 0.66 · Chess.com blitz + 765
 * Chess.com daily and classical use the rapid fit (ChessGoals has no classical pool to compare; daily is the
 * nearest by time per move). Bullet doesn't count for the openings studied here, so it gives none.
 *
 * Uncertainty: about ±70–130 Lichess points above Chess.com ~800, about ±150 below it, where the data is thin
 * (Lichess starts players at 1500, Chess.com as low as 400). Refining the fit is a change to this module and its
 * tests only; bump CONVERSION_VERSION with it.
 */
export const CONVERSION_VERSION = 'chessgoals-2026-07'

export type RatingSite = 'lichess' | 'chesscom'
/** The speeds the app imports (`GameSpeed`), plus the two the sites have that it doesn't. */
export type RatingSpeed = GameSpeed | 'bullet' | 'daily'

const rapid = (r: number) => 0.74 * r + 690
const FITS: Record<Exclude<RatingSpeed, 'bullet'>, (r: number) => number> = {
  blitz: (r) => 0.66 * r + 765,
  rapid,
  classical: rapid,
  daily: rapid,
}

/** A site's rating at a speed, on Lichess's scale, rounded to the point; none for bullet. */
export function toLichessScale(site: RatingSite, speed: RatingSpeed, rating: number): number | null {
  if (speed === 'bullet') return null
  if (site === 'lichess') return rating
  return Math.round(FITS[speed](rating))
}
