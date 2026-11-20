import { lineMoves, moveLabel } from '../tree/format'
import { oneTree } from '../tree/types'
import type { BandTree, Mistake, OpeningTree } from '../tree/types'
import { punishById } from './punish'

/**
 * Line names (practice-fork spec "1. Line names"): what a line is called in Practice, from the tree's own
 * opening names only. Never an invented name. Every function is pure.
 */
export interface PositionName {
  full: string // "Italian Game: Two Knights Defense, Fried Liver Attack"
  context: string | null // "Two Knights Defense": the family, shown small beside the title
  title: string // "Fried Liver Attack"
}
export interface LineName extends PositionName {
  replies: string[] // ["7…Ke6"]: the opponent's replies that set it apart from lines with the same title, in move order
}

const segments = (name: string): string[] => name.split(': ').flatMap((part) => part.split(', '))

/** The deepest opening name on `nodeId`'s path, whole and split into what the page does not already say. */
function nameParts(tree: OpeningTree, nodeId: string): { full: string; rest: string[] } {
  const band = oneTree(tree)
  const rootName = band.nodes[band.rootId].opening?.name
  let full: string | undefined
  for (let id: string | null = nodeId; id !== null && !full; id = band.nodes[id].parentId) full = band.nodes[id].opening?.name
  full ||= tree.name
  const rest = segments(full)
  for (const shared of rootName ? segments(rootName) : []) {
    if (rest[0] !== shared) break
    rest.shift()
  }
  if (rest[0] === tree.name) rest.shift()
  return { full, rest }
}

/** The name of the position at `nodeId`: the deepest opening name on its path, without what the page already says. */
export function positionName(tree: OpeningTree, nodeId: string): PositionName {
  const { full, rest } = nameParts(tree, nodeId)
  return { full, context: rest.at(-2) ?? null, title: rest.at(-1) ?? tree.name }
}

/**
 * The broadest name the position at `nodeId` has beyond the root's ("Two Knights Defense" for "Italian Game:
 * Two Knights Defense, Knight Attack"); null when it has none of its own. What a chapter is called.
 */
export function familyName(tree: OpeningTree, nodeId: string): string | null {
  return nameParts(tree, nodeId).rest[0] ?? null
}

function leafIds(band: BandTree): string[] {
  const out: string[] = []
  const visit = (id: string) => {
    const { children } = band.nodes[id]
    if (children.length === 0) out.push(id)
    for (const c of children) visit(c)
  }
  visit(band.rootId)
  return out
}

function sharedPlies(a: string[], b: string[]): number {
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  return i
}

const cache = new WeakMap<OpeningTree, Map<string, LineName>>()

/** The name of every line of the tree, by leaf id (depth-first in `children` order, like `linesOf`). Memoised per tree. */
export function lineNames(tree: OpeningTree): Map<string, LineName> {
  const cached = cache.get(tree)
  if (cached) return cached
  const band = oneTree(tree)
  const lines = leafIds(band).map((leafId) => {
    const moves = lineMoves(tree, band, leafId)
    return { leafId, name: positionName(tree, leafId), ucis: moves.map((m) => m.uci), sans: moves.map((m) => m.san) }
  })
  const names = new Map<string, LineName>()
  for (const me of lines) {
    // Deepest divergence first: the reply where the closest same-titled line parts, then among the lines
    // that play that same move at that ply (by its SAN, which is what the label shows), and so on until none is left.
    let twins = lines.filter((l) => l !== me && l.name.title === me.name.title)
    const plies: number[] = []
    while (twins.length > 0) {
      const at = Math.max(...twins.map((t) => sharedPlies(me.ucis, t.ucis)))
      if (at >= me.ucis.length) break // the same moves twice: nothing left to tell them apart
      plies.unshift(at)
      twins = twins.filter((t) => t.sans[at] === me.sans[at])
    }
    names.set(me.leafId, { ...me.name, replies: plies.map((ply) => moveLabel(ply, me.sans[ply])) })
  }
  cache.set(tree, names)
  return names
}

/** "Fried Liver Attack · 7…Ke6" */
export const displayName = (name: LineName): string => [name.title, ...name.replies].join(' · ')

/** A punish's name: the position's title, then the mistake ("Two Knights Defense · 4…Bc5?"). */
export function punishName(tree: OpeningTree, nodeId: string, mistake: Pick<Mistake, 'san'>): PositionName & { display: string; replies: string[] } {
  const name = positionName(tree, nodeId)
  const replies = [`${moveLabel(oneTree(tree).nodes[nodeId].ply, mistake.san)}?`]
  return { ...name, replies, display: [name.title, ...replies].join(' · ') }
}

/** What Practice calls the line or punish in hand: `display` is `title` and `replies` joined with " · ". */
export interface PracticeName {
  display: string
  context: string | null
  title: string
  replies: string[]
}

/** The name of the line (its leaf id) or the punish (its id); null for an unknown id. */
export function practiceName(tree: OpeningTree, kind: 'lines' | 'punish', id: string): PracticeName | null {
  if (kind === 'punish') {
    const punish = punishById(tree, id)
    if (punish === null) return null
    const { display, context, title, replies } = punishName(tree, punish.nodeId, punish.mistake)
    return { display, context, title, replies }
  }
  const name = lineNames(tree).get(id)
  return name ? { display: displayName(name), context: name.context, title: name.title, replies: name.replies } : null
}
