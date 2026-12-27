import { moveState } from '../progress/progress'
import type { Progress } from '../progress/progress'
import { moveLabel } from '../tree/format'
import { oneTree } from '../tree/types'
import type { BandTree, OpeningTree, TreeNode } from '../tree/types'
import type { Chapter } from './chapters'
import { cachedLinesOf } from './lines'
import type { Line } from './lines'
import { practiceName, positionName } from './names'
import { planRows } from './plan'
import type { PlanRow } from './plan'
import type { PlanEntry } from './session'

/**
 * Pure chapter-tree projection and 2D SVG map layout for Practice.
 *
 * Projects one chapter's subtree into a collapsed, spoiler-free hierarchy:
 * - Single-child chains below the chapter root (e.g. `5…Nxd5 → 6…Kxf7`) collapse into one node.
 * - Only opponent moves are exposed (never `learnerMove`).
 * - Opening labels show only the new variation segment introduced at that node.
 * - Combines session plan state with stored progress so every line in the chapter is visible.
 */

export type ChapterLeafStatus = 'now' | 'clean' | 'slipped' | 'next' | 'learned' | 'new'

export interface ChapterTreeNode {
  /** Deepest TreeNode.id in this collapsed chain (for leaves, the leafId). */
  nodeId: string
  /** All TreeNode.ids collapsed into this node, top-to-bottom (length 1 when uncollapsed). */
  chainIds: string[]
  /** Opponent move labels along this node's chain (e.g. ["5…Nxd5", "6…Kxf7"]). Never includes learner moves. */
  moves: string[]
  /** Joined opponent move labels (e.g. "5…Nxd5 · 6…Kxf7"). */
  moveLabel: string
  /** Minimal delta variation name introduced here (e.g. "Fried Liver Attack"), or null if unchanged from parent. */
  name: string | null
  /** Full display name for leaves (e.g. "Colman Variation") or position title for branches (for tooltips/a11y). */
  fullName: string
  /** Share of parent's games for the first opponent move in this chain (0..1). */
  share: number
  /** Cumulative path share from root to the end of this chain (0..1). */
  pathShare: number
  /** Collapsed depth (0 = chapter root, 1 = direct child of chapter root, ...). */
  depth: number
  /** Leaf id when this node is a leaf; null for internal branch nodes. */
  leafId: string | null
  /** Combined session + progress status for leaves; null for internal branch nodes. */
  status: ChapterLeafStatus | null
  /** True when this leaf slipped in the current session and its retry is still waiting or active. */
  again: boolean
  /** Descendant leaves (including self if leaf) that are done (clean this session, or already learned outside plan). */
  doneCount: number
  /** Total descendant leaves (1 for a leaf). */
  totalCount: number
  /** True if this node is the active leaf or an ancestor of the active leaf. */
  hasActive: boolean
  /** True if this node is the active subtree scope (`scopeNodeId`). */
  isScoped: boolean
  /** True if this node lies at or inside the active subtree scope (or when no scope is active). */
  inScope: boolean
  /** Child nodes in popularity order (empty for leaves). */
  children: ChapterTreeNode[]
}

export interface ChapterTreeData {
  chapter: Chapter
  root: ChapterTreeNode
  /** Total rows below the chapter root (branches + leaves), for smart default expansion (e.g. <= 24). */
  rowCount: number
  /** Total leaves in this chapter. */
  leafCount: number
  /** The node currently targeted by `scopeNodeId`, or null when unscoped (or outside this chapter). */
  scopedNode: ChapterTreeNode | null
}

export interface BuildChapterTreeArgs {
  tree: OpeningTree
  chapter: Chapter
  progress: Progress
  plan: PlanEntry[]
  activeLeafId: string | null
  scopeNodeId?: string | null
  now?: number
}

const segments = (name: string): string[] => name.split(': ').flatMap((part) => part.split(', '))

function deltaName(
  openingName: string | null,
  parentSegs: string[],
  isBranch: boolean,
  skipNames: ReadonlySet<string>,
): { name: string | null; nextSegs: string[] } {
  if (openingName === null) return { name: null, nextSegs: parentSegs }
  const segs = segments(openingName)
  let shared = 0
  while (shared < segs.length && shared < parentSegs.length && segs[shared] === parentSegs[shared]) shared++
  const added = segs.slice(shared).filter((s) => !skipNames.has(s))
  if (added.length === 0) return { name: null, nextSegs: segs }
  const picked = isBranch && added.length > 1 ? added[0] : added[added.length - 1]
  return { name: picked, nextSegs: segs }
}

function leafStatus(
  leafId: string,
  line: Line | undefined,
  progress: Progress,
  rowsByLeaf: ReadonlyMap<string, PlanRow>,
  activeLeafId: string | null,
): { status: ChapterLeafStatus; again: boolean } {
  const row = rowsByLeaf.get(leafId)
  if (leafId === activeLeafId || row?.state === 'now') {
    return { status: 'now', again: row?.again ?? false }
  }
  if (row !== undefined) {
    if (row.state === 'clean') return { status: 'clean', again: false }
    if (row.state === 'slipped') return { status: 'slipped', again: row.again }
    return { status: 'next', again: row.again }
  }
  const learned = line !== undefined && line.keys.every((k) => moveState(progress, k) !== 'new')
  return { status: learned ? 'learned' : 'new', again: false }
}

function oppMoveLabel(band: BandTree, node: TreeNode): string {
  const parentPly = node.parentId === null ? 0 : band.nodes[node.parentId].ply
  return moveLabel(parentPly, node.opponentMove?.san ?? '')
}

/**
 * Builds the collapsed, zero-spoiler tree for `chapter`, combining current session `plan` state with
 * `progress` and optional subtree `scopeNodeId`.
 */
export function buildChapterTree({
  tree,
  chapter,
  progress,
  plan,
  activeLeafId,
  scopeNodeId = null,
}: BuildChapterTreeArgs): ChapterTreeData {
  const band = oneTree(tree)
  const linesByLeaf = new Map(cachedLinesOf(tree).map((l) => [l.leafId, l]))
  const rowsByLeaf = new Map(planRows(plan).map((r) => [r.leafId, r]))
  const rootNode = band.nodes[chapter.nodeId]
  const skipNames = new Set<string>([tree.name, chapter.name])
  const chapterRootOpening = rootNode.opening?.name ?? band.nodes[band.rootId].opening?.name ?? null
  const chapterRootSegs = chapterRootOpening ? segments(chapterRootOpening) : []

  // First check whether scopeNodeId actually lies within this chapter (ignoring root/other chapters).
  const scopeActive =
    scopeNodeId !== null &&
    scopeNodeId !== chapter.nodeId &&
    Object.hasOwn(band.nodes, scopeNodeId) &&
    (() => {
      for (let id: string | null = scopeNodeId; id !== null; id = band.nodes[id].parentId) {
        if (id === chapter.nodeId) return true
      }
      return false
    })()

  let rowCount = 0
  let scopedNode: ChapterTreeNode | null = null

  const buildChild = (
    startId: string,
    depth: number,
    parentSegs: string[],
    ancestorInScope: boolean,
  ): ChapterTreeNode => {
    const chain: TreeNode[] = []
    let cur = band.nodes[startId]
    chain.push(cur)
    while (cur.children.length === 1) {
      cur = band.nodes[cur.children[0]]
      chain.push(cur)
    }

    rowCount++
    const chainIds = chain.map((n) => n.id)
    const moves = chain.map((n) => oppMoveLabel(band, n))
    const label = moves.join(' · ')
    const isLeaf = cur.children.length === 0
    const isScoped = scopeActive && scopeNodeId !== null && chainIds.includes(scopeNodeId)
    const inScope = !scopeActive || ancestorInScope || isScoped

    // Deepest opening along the collapsed chain for computing delta variation name.
    let chainOpening: string | null = null
    for (let i = chain.length - 1; i >= 0; i--) {
      if (chain[i].opening?.name) {
        chainOpening = chain[i].opening!.name
        break
      }
    }
    const { name, nextSegs } = deltaName(chainOpening, parentSegs, !isLeaf, skipNames)

    if (isLeaf) {
      const { status, again } = leafStatus(cur.id, linesByLeaf.get(cur.id), progress, rowsByLeaf, activeLeafId)
      const done = status === 'clean' || status === 'learned' ? 1 : 0
      const fullName = practiceName(tree, cur.id)?.display ?? tree.name
      const leafNode: ChapterTreeNode = {
        nodeId: cur.id,
        chainIds,
        moves,
        moveLabel: label,
        name,
        fullName,
        share: chain[0].opponentMove?.share ?? 0,
        pathShare: cur.pathShare,
        depth,
        leafId: cur.id,
        status,
        again,
        doneCount: done,
        totalCount: 1,
        hasActive: status === 'now',
        isScoped,
        inScope,
        children: [],
      }
      if (isScoped) scopedNode = leafNode
      return leafNode
    }

    const children = cur.children.map((cid) => buildChild(cid, depth + 1, nextSegs, inScope))
    const doneCount = children.reduce((sum, c) => sum + c.doneCount, 0)
    const totalCount = children.reduce((sum, c) => sum + c.totalCount, 0)
    const hasActive = children.some((c) => c.hasActive)
    const fullName = name ?? positionName(tree, cur.id).title

    const branchNode: ChapterTreeNode = {
      nodeId: cur.id,
      chainIds,
      moves,
      moveLabel: label,
      name,
      fullName,
      share: chain[0].opponentMove?.share ?? 0,
      pathShare: cur.pathShare,
      depth,
      leafId: null,
      status: null,
      again: false,
      doneCount,
      totalCount,
      hasActive,
      isScoped,
      inScope,
      children,
    }
    if (isScoped) scopedNode = branchNode
    return branchNode
  }

  // Handle degenerate leaf chapter (chapter root itself has no children).
  if (rootNode.children.length === 0) {
    const { status, again } = leafStatus(rootNode.id, linesByLeaf.get(rootNode.id), progress, rowsByLeaf, activeLeafId)
    const done = status === 'clean' || status === 'learned' ? 1 : 0
    const root: ChapterTreeNode = {
      nodeId: rootNode.id,
      chainIds: [rootNode.id],
      moves: [chapter.reply],
      moveLabel: chapter.reply,
      name: chapter.name,
      fullName: practiceName(tree, rootNode.id)?.display ?? chapter.name,
      share: chapter.share,
      pathShare: rootNode.pathShare,
      depth: 0,
      leafId: rootNode.id,
      status,
      again,
      doneCount: done,
      totalCount: 1,
      hasActive: status === 'now',
      isScoped: false,
      inScope: true,
      children: [],
    }
    return { chapter, root, rowCount: 0, leafCount: 1, scopedNode: null }
  }

  const children = rootNode.children.map((cid) => buildChild(cid, 1, chapterRootSegs, false))
  const doneCount = children.reduce((sum, c) => sum + c.doneCount, 0)
  const totalCount = children.reduce((sum, c) => sum + c.totalCount, 0)
  const hasActive = children.some((c) => c.hasActive)

  const root: ChapterTreeNode = {
    nodeId: rootNode.id,
    chainIds: [rootNode.id],
    moves: [chapter.reply],
    moveLabel: chapter.reply,
    name: chapter.name,
    fullName: chapter.name,
    share: chapter.share,
    pathShare: rootNode.pathShare,
    depth: 0,
    leafId: null,
    status: null,
    again: false,
    doneCount,
    totalCount,
    hasActive,
    isScoped: false,
    inScope: !scopeActive,
    children,
  }

  return { chapter, root, rowCount, leafCount: totalCount, scopedNode }
}

// ---------------------------------------------------------------------------
// 2D L→R SVG Tree Map Layout (for ChapterMapDialog)
// ---------------------------------------------------------------------------

export interface ChapterMapGeometry {
  padX: number
  padY: number
  colGap: number
  nodeH: number
  rowPitch: number
  groupGap: number
  minNodeW: number
  maxNodeW: number
}

export const DEFAULT_MAP_GEOMETRY: ChapterMapGeometry = {
  padX: 16,
  padY: 16,
  colGap: 32,
  nodeH: 36,
  rowPitch: 42,
  groupGap: 10,
  minNodeW: 88,
  maxNodeW: 192,
}

export interface ChapterMapNode {
  node: ChapterTreeNode
  x: number
  y: number
  w: number
  h: number
}

export interface ChapterMapEdge {
  from: string
  to: string
  /** SVG cubic-bezier path `d` from parent's right centre to child's left centre. */
  path: string
  /** True when the edge lies on the active line's path (`to.hasActive`). */
  active: boolean
  /** True when `to` is inside the active subtree scope. */
  inScope: boolean
  /** True when every leaf under `to` is done. */
  done: boolean
}

export interface ChapterMapLayout {
  width: number
  height: number
  nodes: ChapterMapNode[]
  edges: ChapterMapEdge[]
}

/** Deterministic pixel width estimate for a 2-line node pill (moveLabel + badge on line 1, optional name on line 2). */
function estimateWidth(node: ChapterTreeNode, g: ChapterMapGeometry): number {
  const badgeChars = node.leafId === null ? `${node.doneCount}/${node.totalCount}`.length + 2 : 0
  const topPx = 28 + (node.moveLabel.length + badgeChars) * 7.2
  const subPx = node.name ? 28 + node.name.length * 6.4 : 0
  return Math.max(g.minNodeW, Math.min(g.maxNodeW, Math.ceil(Math.max(topPx, subPx))))
}

/** Horizontal-tangent cubic-bezier connector matching `src/landing/treeLayout.ts`. */
function connector(x1: number, y1: number, x2: number, y2: number): string {
  if (Math.abs(y1 - y2) < 0.5) return `M${x1} ${y1} L${x2} ${y2}`
  const mx = (x1 + x2) / 2
  return `M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`
}

/**
 * Computes a clean, non-overlapping left-to-right 2D tree layout for `root` (arbitrary depth),
 * suitable for rendering a crisp pure-SVG chapter diagram in `ChapterMapDialog`.
 */
export function layoutChapterMap(
  root: ChapterTreeNode,
  geometry: Partial<ChapterMapGeometry> = {},
): ChapterMapLayout {
  const g: ChapterMapGeometry = { ...DEFAULT_MAP_GEOMETRY, ...geometry }

  // 1. Measure column widths per depth so columns never overlap horizontally.
  const widths = new Map<ChapterTreeNode, number>()
  const colMaxW: number[] = []
  const measure = (n: ChapterTreeNode) => {
    const w = estimateWidth(n, g)
    widths.set(n, w)
    colMaxW[n.depth] = Math.max(colMaxW[n.depth] ?? 0, w)
    for (const c of n.children) measure(c)
  }
  measure(root)

  const colX: number[] = []
  let xCursor = g.padX
  for (let d = 0; d < colMaxW.length; d++) {
    colX[d] = xCursor
    xCursor += colMaxW[d] + g.colGap
  }

  // 2. Assign leaf y-coordinates top-to-bottom, centering each branch over its children.
  const nodes: ChapterMapNode[] = []
  const byNode = new Map<ChapterTreeNode, ChapterMapNode>()
  let yCursor = g.padY
  let placedFirstLeaf = false
  let prevWasBranch = false

  const place = (n: ChapterTreeNode): ChapterMapNode => {
    const x = colX[n.depth]
    const w = widths.get(n) ?? g.minNodeW
    if (n.children.length === 0) {
      if (placedFirstLeaf) yCursor += g.rowPitch
      placedFirstLeaf = true
      const placed: ChapterMapNode = { node: n, x, y: yCursor, w, h: g.nodeH }
      nodes.push(placed)
      byNode.set(n, placed)
      return placed
    }

    const childPlaced: ChapterMapNode[] = []
    for (let i = 0; i < n.children.length; i++) {
      const child = n.children[i]
      const childIsBranch = child.children.length > 0
      if (i > 0 && (prevWasBranch || childIsBranch)) {
        yCursor += g.groupGap
      }
      const p = place(child)
      childPlaced.push(p)
      prevWasBranch = childIsBranch
    }
    const y = (childPlaced[0].y + childPlaced[childPlaced.length - 1].y) / 2
    const placed: ChapterMapNode = { node: n, x, y, w, h: g.nodeH }
    nodes.push(placed)
    byNode.set(n, placed)
    return placed
  }

  place(root)

  // Order nodes top-to-bottom / parent-before-child (root first) for deterministic SVG paint & tab order.
  const ordered: ChapterMapNode[] = []
  const collect = (n: ChapterTreeNode) => {
    const p = byNode.get(n)
    if (p) ordered.push(p)
    for (const c of n.children) collect(c)
  }
  collect(root)

  // 3. Build cubic-bezier edges from each parent's right centre to each child's left centre.
  const edges: ChapterMapEdge[] = []
  const link = (parent: ChapterTreeNode) => {
    const from = byNode.get(parent)!
    const y1 = from.y + from.h / 2
    const x1 = from.x + from.w
    for (const child of parent.children) {
      const to = byNode.get(child)!
      const y2 = to.y + to.h / 2
      const x2 = to.x
      edges.push({
        from: parent.nodeId,
        to: child.nodeId,
        path: connector(x1, y1, x2, y2),
        active: child.hasActive,
        inScope: child.inScope,
        done: child.totalCount > 0 && child.doneCount === child.totalCount,
      })
      link(child)
    }
  }
  link(root)

  const width = Math.max(...ordered.map((n) => n.x + n.w)) + g.padX
  const height = Math.max(...ordered.map((n) => n.y + n.h)) + g.padY

  return { width, height, nodes: ordered, edges }
}
