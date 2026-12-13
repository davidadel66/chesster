import { bandLineKeys, learnerMoveKey } from '../tree/annotations'
import { oneTree } from '../tree/types'
import type { OpeningTree } from '../tree/types'

/** The tree's lines and the keys of your moves on each (pure), shared by the step rule and the chapters. */

/**
 * One line of the tree: its leaf, its weight (`pathShare`), the keys of your moves along it, trunk included, and
 * beside each key how often its position is reached (`shares`: the `pathShare` of the node it is played at; 1 for
 * the band line's), which is how the New tier puts the main line first.
 */
export interface Line {
  leafId: string
  weight: number
  keys: string[]
  shares: number[]
}

/** Every childless node as a line, depth-first in `children` order. A root-only band is one line: the band line. */
export function linesOf(tree: OpeningTree): Line[] {
  const band = oneTree(tree)
  const bandLine = bandLineKeys(tree, band)
  const bandShares = bandLine.map(() => 1)
  const root = band.nodes[band.rootId]
  if (root.children.length === 0) return [{ leafId: band.rootId, weight: 1, keys: bandLine, shares: bandShares }]
  const out: Line[] = []
  const visit = (id: string, before: string[], beforeShares: number[]) => {
    const node = band.nodes[id]
    const own = learnerMoveKey(band, node)
    const added = own !== null && !before.includes(own)
    const keys = added ? [...before, own] : before
    const shares = added ? [...beforeShares, node.pathShare] : beforeShares
    if (node.children.length === 0) out.push({ leafId: id, weight: node.pathShare, keys, shares })
    for (const c of node.children) visit(c, keys, shares)
  }
  for (const c of root.children) visit(c, bandLine, bandShares)
  return out
}

/** `linesOf` per tree, so picking (once per line) and the chapters replay the tree's moves only once. */
const linesCache = new WeakMap<OpeningTree, Line[]>()

export function cachedLinesOf(tree: OpeningTree): Line[] {
  let lines = linesCache.get(tree)
  if (lines === undefined) linesCache.set(tree, (lines = linesOf(tree)))
  return lines
}
