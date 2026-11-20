import { isDue, moveState } from '../progress/progress'
import { chosenChapter } from '../progress/progress'
import type { Progress } from '../progress/progress'
import { bandLineKeys } from '../tree/annotations'
import { moveLabel } from '../tree/format'
import { oneTree } from '../tree/types'
import type { OpeningTree } from '../tree/types'
import { familyName } from './names'
import { linesOf } from './session'
import type { Line } from './session'

/**
 * Chapters (practice-chapters decisions.md; CONTEXT.md "Chapter"): Practice learns an opening one branch at a
 * time. A chapter is one of the opponent's first replies after the band line (the root's children), with every
 * line through it; chapters are learned most played first. Every function is pure.
 */
export interface Chapter {
  id: string // the reply in standard UCI ('g8f6'): what a pick stores, steady across rebuilds that change your move after it
  nodeId: string // the reply's node, a root child ('g8f6.f3g5')
  reply: string // "3…Nf6"
  name: string // "Two Knights Defense"; the reply when the position has no name of its own, both when two chapters share one
  share: number // the reply's share of the root position's games
  leafIds: string[] // its lines, depth-first in `children` order
  keys: string[] // your moves on its lines beyond the band line (the band line's are in every chapter)
}

const cache = new WeakMap<OpeningTree, { chapters: Chapter[]; byLeaf: Map<string, string>; lines: Map<string, Line> }>()

function derive(tree: OpeningTree) {
  const hit = cache.get(tree)
  if (hit) return hit
  const band = oneTree(tree)
  const root = band.nodes[band.rootId]
  const lines = new Map(linesOf(tree).map((l) => [l.leafId, l]))
  const shared = new Set(bandLineKeys(tree, band))
  // Most played first: by share, then by games (the tree's `children` order already is, by games).
  const replies = [...root.children].sort((a, b) => {
    const [x, y] = [band.nodes[a], band.nodes[b]]
    return (y.opponentMove?.share ?? 0) - (x.opponentMove?.share ?? 0) || y.games - x.games
  })
  const byLeaf = new Map<string, string>()
  const draft = replies.map((nodeId) => {
    const node = band.nodes[nodeId]
    const id = node.opponentMove?.uci ?? nodeId
    const leafIds: string[] = []
    const visit = (n: string) => {
      const { children } = band.nodes[n]
      if (children.length === 0) leafIds.push(n)
      for (const c of children) visit(c)
    }
    visit(nodeId)
    for (const leafId of leafIds) byLeaf.set(leafId, id)
    const keys = [...new Set(leafIds.flatMap((l) => lines.get(l)?.keys ?? []))].filter((k) => !shared.has(k))
    const reply = moveLabel(root.ply, node.opponentMove?.san ?? '')
    return { id, nodeId, reply, family: familyName(tree, nodeId), share: node.opponentMove?.share ?? 0, leafIds, keys }
  })
  const chapters = draft.map(({ family, ...c }): Chapter => {
    const twin = family !== null && draft.some((d) => d.id !== c.id && d.family === family)
    return { ...c, name: family === null ? c.reply : twin ? `${family} · ${c.reply}` : family }
  })
  const out = { chapters, byLeaf, lines }
  cache.set(tree, out)
  return out
}

/** The tree's chapters, most played first; none when the root has no replies. Memoised per tree. */
export const chaptersOf = (tree: OpeningTree): Chapter[] => derive(tree).chapters

/** The id of the chapter a line (its leaf id) is in; null for a line the tree lacks or a root-only tree. */
export const chapterOf = (tree: OpeningTree, leafId: string): string | null => derive(tree).byLeaf.get(leafId) ?? null

/** A line is learned once none of your moves on it is New (Learning is enough). */
const lineLearned = (line: Line | undefined, progress: Progress): boolean =>
  line !== undefined && line.keys.every((k) => moveState(progress, k) !== 'new')

/** One chapter's progress: its lines learned of all, its own moves due, and whether it is learned (every line). */
export interface ChapterStatus {
  chapter: Chapter
  learned: number
  total: number
  due: number
  done: boolean
}

export function chapterStatus(tree: OpeningTree, progress: Progress, now: number): ChapterStatus[] {
  const { chapters, lines } = derive(tree)
  return chapters.map((chapter) => {
    const learned = chapter.leafIds.filter((l) => lineLearned(lines.get(l), progress)).length
    const due = chapter.keys.filter((k) => isDue(progress, k, now)).length
    return { chapter, learned, total: chapter.leafIds.length, due, done: learned === chapter.leafIds.length }
  })
}

const isLearned = (tree: OpeningTree, progress: Progress, chapter: Chapter): boolean => {
  const { lines } = derive(tree)
  return chapter.leafIds.every((l) => lineLearned(lines.get(l), progress))
}

/**
 * The chapter new lines come from: the one you picked (learned or not), else the first not learned, most
 * played first; null when every chapter is learned and none is picked, or the tree has none.
 */
export function currentChapter(tree: OpeningTree, progress: Progress): string | null {
  const chapters = chaptersOf(tree)
  const picked = chosenChapter(progress, tree.openingId)
  if (picked !== null && chapters.some((c) => c.id === picked)) return picked
  return chapters.find((c) => !isLearned(tree, progress, c))?.id ?? null
}

/** "Next chapter": the first chapter not learned after `from`, wrapping round; null when none is left. */
export function nextChapter(tree: OpeningTree, progress: Progress, from: string): string | null {
  const chapters = chaptersOf(tree)
  const at = chapters.findIndex((c) => c.id === from)
  const order = [...chapters.slice(at + 1), ...chapters.slice(0, at + 1)]
  return order.find((c) => c.id !== from && !isLearned(tree, progress, c))?.id ?? null
}
