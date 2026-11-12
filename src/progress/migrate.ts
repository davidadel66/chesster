import { mapLegacy } from '../openings'
import type { BandId, LegacyBandId } from '../openings'
import { punishKeys, yourMoveKeys } from '../tree/annotations'
import type { OpeningTree } from '../tree/types'
import { mastery, setLevelIndex } from './progress'
import type { Progress } from './progress'

/**
 * The switch-over to six levels (auto-level 06, spec "Phase 2", carry-over; ADR 0007). Your moves need nothing:
 * they are keyed by position and move, never by level. The reader (`parseProgress`) holds a phase-1 record's
 * retired-level entries in `legacy`; this pass, run once by `Root` when your Auto level is known, maps them.
 * Pure.
 */

export { mapLegacyGame } from './progress'

/** The openings with held index or punish-index entries, whose trees the pass needs. */
export function heldOpenings(p: Progress): string[] {
  if (p.legacy === undefined) return []
  return [...new Set([...Object.keys(p.legacy.index), ...Object.keys(p.legacy.punishIndex)])]
}

/**
 * Maps every held entry with `mapLegacy` against your Auto level (`auto`): for each held opening and retired
 * level, the index and punish index of the mapped level are written from its tree (`trees`; an opening without
 * one is dropped), and that level is marked celebrated if it is already all Known (so no stale toast); a held
 * set level becomes the mapped level. Clears the holding field. The same record when nothing is held.
 */
export function resolveLegacy(p: Progress, auto: BandId, trees: Readonly<Record<string, OpeningTree>>): Progress {
  const held = p.legacy
  if (held === undefined) return p
  let next: Progress = { ...p }
  delete next.legacy
  for (const id of heldOpenings(p)) {
    const tree = Object.hasOwn(trees, id) ? trees[id] : undefined
    if (tree === undefined) continue
    const levels = new Set([...Object.keys(held.index[id] ?? {}), ...Object.keys(held.punishIndex[id] ?? {})] as LegacyBandId[])
    for (const level of levels) {
      const bandId = mapLegacy(level, auto)
      const band = tree.bands.find((b) => b.bandId === bandId)
      if (band === undefined) continue
      next = setLevelIndex(next, id, bandId, yourMoveKeys(tree, band), punishKeys(band))
      const { known, total } = mastery(next, id, bandId)
      const done = Object.hasOwn(next.celebrated.mastered, id) ? next.celebrated.mastered[id] : []
      if (total > 0 && known === total && !done.includes(bandId)) {
        next = { ...next, celebrated: { ...next.celebrated, mastered: { ...next.celebrated.mastered, [id]: [...done, bandId] } } }
      }
    }
  }
  if (held.set !== null) next = { ...next, level: { ...next.level, set: mapLegacy(held.set, auto) } }
  return next
}
