import { AVAILABLE, OPENINGS } from '../openings'
import type { OpeningConfig, OpeningId, Side } from '../openings'
import { moveLabel } from '../tree/format'
import type { OpeningBandStats, OpeningsStatsFile } from '../tree/stats'

/** The gallery's screens on one side: that side's AVAILABLE openings that have stats, in OPENINGS order. */
export function galleryList(
  side: Side,
  statsOpenings: OpeningsStatsFile['openings'],
  openings: OpeningConfig[] = OPENINGS,
  available: OpeningId[] = AVAILABLE,
): OpeningConfig[] {
  return openings.filter((o) => o.learner === side && available.includes(o.id) && statsOpenings[o.id] !== undefined)
}

/**
 * The band line from a level's stats (the gallery has stats but no tree): the trunk, plus your first move
 * (`rootLearnerUci`) when the level has one. Standard UCI from the initial position.
 */
export function statsBandLine(trunk: string[], stats: Pick<OpeningBandStats, 'rootLearnerUci'>): string[] {
  return stats.rootLearnerUci ? [...trunk, stats.rootLearnerUci] : [...trunk]
}

/** Your first move at this level, numbered after the trunk ("3…Bc5"); null when the level has none (White). */
export function firstMoveLabel(trunk: string[], stats: Pick<OpeningBandStats, 'rootLearnerSan'>): string | null {
  return stats.rootLearnerSan ? moveLabel(trunk.length, stats.rootLearnerSan) : null
}

/** The study CTA: "Study the Italian Game →" as White, "Study the Italian Game as Black →" as Black. */
export function ctaText(config: Pick<OpeningConfig, 'name' | 'learner'>): string {
  return config.learner === 'black' ? `Study the ${config.name} as Black →` : `Study the ${config.name} →`
}
