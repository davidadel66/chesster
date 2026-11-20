import { bandLineKeys, learnerMoveKey } from '../tree/annotations'
import { oneTree } from '../tree/types'
import type { OpeningTree } from '../tree/types'

/** The tree's lines and the keys of your moves on each (pure), shared by the step rule and the chapters. */

/** One line of the tree: its leaf, its weight (`pathShare`) and the keys of your moves along it, trunk included. */
export interface Line {
  leafId: string
  weight: number
  keys: string[]
}

/** Every childless node as a line, depth-first in `children` order. A root-only band is one line: the band line. */
export function linesOf(tree: OpeningTree): Line[] {
  const band = oneTree(tree)
  const bandLine = bandLineKeys(tree, band)
  const root = band.nodes[band.rootId]
  if (root.children.length === 0) return [{ leafId: band.rootId, weight: 1, keys: bandLine }]
  const out: Line[] = []
  const visit = (id: string, before: string[]) => {
    const node = band.nodes[id]
    const own = learnerMoveKey(band, node)
    const keys = own === null || before.includes(own) ? before : [...before, own]
    if (node.children.length === 0) out.push({ leafId: id, weight: node.pathShare, keys })
    for (const c of node.children) visit(c, keys)
  }
  for (const c of root.children) visit(c, bandLine)
  return out
}

/** `linesOf` per tree, so picking (once per line) and the chapters replay the tree's moves only once. */
const linesCache = new WeakMap<OpeningTree, Line[]>()

export function cachedLinesOf(tree: OpeningTree): Line[] {
  let lines = linesCache.get(tree)
  if (lines === undefined) linesCache.set(tree, (lines = linesOf(tree)))
  return lines
}
