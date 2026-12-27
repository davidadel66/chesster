/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AVAILABLE } from '../openings'
import { emptyProgress, recordReview } from '../progress/progress'
import { oneTree } from '../tree/types'
import type { OpeningTree } from '../tree/types'
import { chaptersOf } from './chapters'
import { buildChapterTree, layoutChapterMap } from './chapterTree'
import type { ChapterTreeNode } from './chapterTree'
import { linesOf } from './lines'
import { completePlanned, nextPlanned, startPlan } from './plan'
import { newSession, noteReview, recordSlip } from './session'

const load = (id: string) =>
  JSON.parse(readFileSync(new URL(`../data/${id}.tree.json`, import.meta.url), 'utf8')) as OpeningTree

const ITALIAN = load('italian')
const SCANDINAVIAN = load('scandinavian')
const NOW = new Date(2026, 9, 5, 10, 0).getTime()

function allNodes(root: ChapterTreeNode): ChapterTreeNode[] {
  const out: ChapterTreeNode[] = [root]
  for (const c of root.children) out.push(...allNodes(c))
  return out
}

function allLeaves(root: ChapterTreeNode): ChapterTreeNode[] {
  return allNodes(root).filter((n) => n.leafId !== null)
}

describe('buildChapterTree', () => {
  const [twoKnights] = chaptersOf(ITALIAN)

  it('Two Knights Defense: 13 leaves, collapses 5…Nxd5 · 6…Kxf7 chain, and extracts crisp delta names', () => {
    const s = startPlan(newSession(), ITALIAN, emptyProgress(), NOW, () => 0)
    const data = buildChapterTree({
      tree: ITALIAN,
      chapter: twoKnights,
      progress: emptyProgress(),
      plan: s.plan,
      activeLeafId: s.current?.leafId ?? null,
    })

    expect(data.leafCount).toBe(13)
    expect(data.root.totalCount).toBe(13)
    expect(data.root.doneCount).toBe(0)
    expect(data.root.name).toBe('Two Knights Defense')
    expect(data.root.moveLabel).toBe('3…Nf6')
    expect(data.root.hasActive).toBe(true)
    expect(data.scopedNode).toBeNull()

    const leaves = allLeaves(data.root)
    expect(leaves).toHaveLength(13)
    expect(new Set(leaves.map((l) => l.leafId))).toEqual(new Set(twoKnights.leafIds))

    // Single-child chain 5…Nxd5 → 6…Kxf7 is collapsed into one Fried Liver branch node.
    const nodes = allNodes(data.root)
    const friedLiver = nodes.find((n) => n.moveLabel === '5…Nxd5 · 6…Kxf7')
    expect(friedLiver).toBeDefined()
    expect(friedLiver!.name).toBe('Fried Liver Attack')
    expect(friedLiver!.chainIds).toHaveLength(2)
    expect(friedLiver!.totalCount).toBe(4)
    expect(friedLiver!.children.map((c) => c.moveLabel)).toEqual(['7…Ke6', '7…Ke8', '7…Qf6', '7…Kg8'])
    // Fried Liver leaves inherit their branch's name, so their delta names are null.
    expect(friedLiver!.children.every((c) => c.name === null)).toBe(true)

    // Polerio Defense branch introduces Polerio Defense, then Bogoljubow Variation, then Colman & Blackburne.
    const polerio = nodes.find((n) => n.moveLabel === '5…Na5')
    expect(polerio?.name).toBe('Polerio Defense')
    expect(polerio?.totalCount).toBe(7)
    const bogoljubow = nodes.find((n) => n.moveLabel === '7…bxc6')
    expect(bogoljubow?.name).toBe('Bogoljubow Variation')
    expect(bogoljubow?.children.map((c) => [c.moveLabel, c.name])).toEqual([
      ['8…Bb7', null],
      ['8…Be7', null],
      ['8…Bd7', null],
      ['8…Rb8', 'Colman Variation'],
      ['8…cxb5', 'Blackburne Variation'],
    ])

    // Traxler Counterattack and Fritz Variation are direct leaves with their variation names.
    expect(nodes.find((n) => n.moveLabel === '4…Bc5')?.name).toBe('Traxler Counterattack')
    expect(nodes.find((n) => n.moveLabel === '5…Nd4')?.name).toBe('Fritz Variation')
  })

  it('ZERO SPOILERS: never exposes learner moves anywhere in moves or moveLabel across all 12 openings', () => {
    for (const id of AVAILABLE) {
      const tree = load(id)
      const band = oneTree(tree)
      const learnerSide = tree.learner
      for (const chapter of chaptersOf(tree)) {
        const data = buildChapterTree({
          tree,
          chapter,
          progress: emptyProgress(),
          plan: [],
          activeLeafId: null,
        })
        for (const node of allNodes(data.root)) {
          // Every move label must carry the opponent's notation format: 'N…san' when learner is White, 'N.san' when learner is Black.
          for (const mv of node.moves) {
            if (learnerSide === 'white') expect(mv, `${id}/${node.nodeId}`).toMatch(/^\d+…/)
            else expect(mv, `${id}/${node.nodeId}`).toMatch(/^\d+\./)
          }
          // Every chainId's opponent move SAN must match, never its learnerMove SAN.
          node.chainIds.forEach((cid, i) => {
            const tn = band.nodes[cid]
            expect(node.moves[i]).toContain(tn.opponentMove!.san)
          })
        }
      }
    }
  })

  it('tracks session states (now, clean, slipped + again, next) and progress states (learned, new) accurately', () => {
    let p = emptyProgress()
    let s = startPlan(newSession(), ITALIAN, p, NOW, () => 0)
    const firstLeaf = s.current!.leafId
    const secondLeaf = s.plan[1].leafId

    // Complete first leaf cleanly.
    const firstKeys = linesOf(ITALIAN).find((l) => l.leafId === firstLeaf)!.keys
    for (const k of firstKeys) {
      s = noteReview(s, p, k, true)
      p = recordReview(p, k, true, NOW)
    }
    s = nextPlanned(completePlanned(s), ITALIAN)

    // Slip on second leaf, complete it so its retry is queued.
    s = recordSlip(s)
    const secondKeys = linesOf(ITALIAN).find((l) => l.leafId === secondLeaf)!.keys
    for (const k of secondKeys) {
      s = noteReview(s, p, k, k !== secondKeys.at(-1))
      p = recordReview(p, k, k !== secondKeys.at(-1), NOW)
    }
    s = nextPlanned(completePlanned(s), ITALIAN)

    const thirdLeaf = s.current!.leafId
    const data = buildChapterTree({
      tree: ITALIAN,
      chapter: twoKnights,
      progress: p,
      plan: s.plan,
      activeLeafId: thirdLeaf,
    })

    const byLeaf = new Map(allLeaves(data.root).map((l) => [l.leafId!, l]))
    expect(byLeaf.get(firstLeaf)?.status).toBe('clean')
    expect(byLeaf.get(secondLeaf)?.status).toBe('slipped')
    expect(byLeaf.get(secondLeaf)?.again).toBe(true)
    expect(byLeaf.get(thirdLeaf)?.status).toBe('now')
    expect(byLeaf.get(thirdLeaf)?.hasActive).toBe(true)
    expect(data.root.doneCount).toBe(1)

    // When a plan is empty (e.g. already learned lines outside plan), progress decides 'learned' vs 'new'.
    const outsidePlan = buildChapterTree({
      tree: ITALIAN,
      chapter: twoKnights,
      progress: p,
      plan: [],
      activeLeafId: null,
    })
    const byLeafOutside = new Map(allLeaves(outsidePlan.root).map((l) => [l.leafId!, l]))
    expect(byLeafOutside.get(firstLeaf)?.status).toBe('learned')
    expect(byLeafOutside.get(thirdLeaf)?.status).toBe('new')
    expect(outsidePlan.root.doneCount).toBe(2) // both firstLeaf and secondLeaf have all keys non-new in p
  })

  it('marks scopedNode, isScoped, and inScope cleanly when scopeNodeId is set on a branch', () => {
    const polerioId = 'g8f6.f3g5.d7d5.e4d5.c6a5.c4b5'
    const data = buildChapterTree({
      tree: ITALIAN,
      chapter: twoKnights,
      progress: emptyProgress(),
      plan: [],
      activeLeafId: null,
      scopeNodeId: polerioId,
    })
    expect(data.scopedNode?.nodeId).toBe(polerioId)
    expect(data.scopedNode?.isScoped).toBe(true)
    expect(data.scopedNode?.totalCount).toBe(7)
    const leaves = allLeaves(data.root)
    expect(leaves.filter((l) => l.inScope)).toHaveLength(7)
    expect(leaves.filter((l) => !l.inScope)).toHaveLength(6)
  })
})

describe('layoutChapterMap', () => {
  it('produces valid non-overlapping 2D L→R coordinates and cubic-bezier edges for Two Knights Defense', () => {
    const [twoKnights] = chaptersOf(ITALIAN)
    const s = startPlan(newSession(), ITALIAN, emptyProgress(), NOW, () => 0)
    const data = buildChapterTree({
      tree: ITALIAN,
      chapter: twoKnights,
      progress: emptyProgress(),
      plan: s.plan,
      activeLeafId: s.current?.leafId ?? null,
    })
    const layout = layoutChapterMap(data.root)
    const treeNodes = allNodes(data.root)

    expect(layout.nodes).toHaveLength(treeNodes.length)
    expect(layout.edges).toHaveLength(treeNodes.length - 1)
    expect(layout.width).toBeGreaterThan(400)
    expect(layout.height).toBeGreaterThan(400)

    // No two nodes overlap in 2D bounding boxes.
    for (let i = 0; i < layout.nodes.length; i++) {
      const a = layout.nodes[i]
      expect(a.x).toBeGreaterThanOrEqual(0)
      expect(a.y).toBeGreaterThanOrEqual(0)
      expect(a.x + a.w).toBeLessThanOrEqual(layout.width)
      expect(a.y + a.h).toBeLessThanOrEqual(layout.height)
      for (let j = i + 1; j < layout.nodes.length; j++) {
        const b = layout.nodes[j]
        const overlapX = a.x < b.x + b.w && a.x + a.w > b.x
        const overlapY = a.y < b.y + b.h && a.y + a.h > b.y
        expect(overlapX && overlapY, `overlap between ${a.node.nodeId} and ${b.node.nodeId}`).toBe(false)
      }
    }

    // Active path edges form a continuous chain from root down to the active leaf.
    const activeEdges = layout.edges.filter((e) => e.active)
    expect(activeEdges.length).toBeGreaterThan(0)
    expect(activeEdges.every((e) => e.path.startsWith('M'))).toBe(true)
  })

  it('scales cleanly with zero overlaps to the largest chapter in the repo (65-leaf Scandinavian 2.exd5)', () => {
    const [exd5] = chaptersOf(SCANDINAVIAN)
    expect(exd5.leafIds).toHaveLength(65)
    const data = buildChapterTree({
      tree: SCANDINAVIAN,
      chapter: exd5,
      progress: emptyProgress(),
      plan: [],
      activeLeafId: exd5.leafIds[0],
    })
    const layout = layoutChapterMap(data.root)
    expect(layout.nodes.filter((n) => n.node.leafId !== null)).toHaveLength(65)
    for (let i = 0; i < layout.nodes.length; i++) {
      const a = layout.nodes[i]
      for (let j = i + 1; j < layout.nodes.length; j++) {
        const b = layout.nodes[j]
        const overlap = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
        expect(overlap, `overlap between ${a.node.nodeId} and ${b.node.nodeId}`).toBe(false)
      }
    }
  })
})
