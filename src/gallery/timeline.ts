export type GalleryPhase = 'board3d' | 'flatten' | 'branch1' | 'branch2' | 'done'

/** Absolute times (ms from mount) of every gallery event. */
export interface GalleryTimeline {
  moveStarts: number[]
  flattenAt: number
  branch1At: number
  branch2At: number
  doneAt: number
}

export const INTRO_MS = 600
export const MOVE_MS = 700
export const MOVE_GAP_MS = 250
export const FLATTEN_MS = 900
export const BRANCH_MS = 1300
export const STAGGER_MS = 120
export const DRAW_MS = 600

export function galleryTimeline(trunkLength: number): GalleryTimeline {
  const step = MOVE_MS + MOVE_GAP_MS
  const moveStarts = Array.from({ length: trunkLength }, (_, i) => INTRO_MS + i * step)
  // = moveStarts[last] + MOVE_MS + MOVE_GAP_MS, and still defined for an empty trunk.
  const flattenAt = INTRO_MS + trunkLength * step
  const branch1At = flattenAt + FLATTEN_MS
  const branch2At = branch1At + BRANCH_MS
  return { moveStarts, flattenAt, branch1At, branch2At, doneAt: branch2At + BRANCH_MS }
}

/** The phase at time `t`; an exact boundary belongs to the later phase. */
export function phaseAt(t: number, tl: GalleryTimeline): GalleryPhase {
  if (t < tl.flattenAt) return 'board3d'
  if (t < tl.branch1At) return 'flatten'
  if (t < tl.branch2At) return 'branch1'
  if (t < tl.doneAt) return 'branch2'
  return 'done'
}

/** How many trunk moves have started by time `t`. */
export function movesPlayedAt(t: number, tl: GalleryTimeline): number {
  return tl.moveStarts.filter((s) => s <= t).length
}
