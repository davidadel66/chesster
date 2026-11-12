import { BANDS, DEFAULT_BAND } from '../openings'
import type { BandId } from '../openings'

/**
 * The level whose range holds a rating on Lichess's scale; the default level without one (auto-level spec, "The
 * level rule"; ADR 0006). The ranges come from `BANDS`: each runs from its `min` to the next level's.
 */
export function bandForRating(lichessRating: number | null): BandId {
  if (lichessRating === null) return DEFAULT_BAND
  let band = BANDS[0].id
  for (const b of BANDS) if (lichessRating >= b.min) band = b.id
  return band
}
