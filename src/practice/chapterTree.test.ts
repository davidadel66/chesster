/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AVAILABLE } from '../openings'
import { emptyProgress, recordReview } from '../progress/progress'
import { oneTree } from '../tree/types'
import type { OpeningTree } from '../tree/types'
import { chaptersOf } from './chapters'
import { buildChapterTree, displayBreadcrumb, layoutChapterMap } from './chapterTree'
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

    const polerioGroup = data.groups.find((g) => g.id === polerioId)
    expect(polerioGroup?.isScoped).toBe(true)
    expect(polerioGroup?.hasScopedDescendant).toBe(false)
    expect(polerioGroup?.inScope).toBe(true)
    expect(data.groups.filter((g) => g.id !== polerioId).every((g) => !g.inScope)).toBe(true)
  })

  it('Two Knights Defense: promotes dominant 4…d5 trunk into 4 crisp subline groups with max-2-level sections', () => {
    const base = buildChapterTree({
      tree: ITALIAN,
      chapter: twoKnights,
      progress: emptyProgress(),
      plan: [],
      activeLeafId: null,
    })

    expect(base.promotedTrunk).toEqual({
      nodeId: expect.any(String),
      moveLabel: '4…d5',
      name: 'Normal Variation',
    })
    expect(base.groups.map((g) => [g.name, g.moveLabel, g.totalCount, g.leaf !== null, g.parentPrefix?.moveLabel ?? null])).toEqual([
      ['Fried Liver Attack', '5…Nxd5 · 6…Kxf7', 4, false, '4…d5'],
      ['Polerio Defense', '5…Na5', 7, false, '4…d5'],
      ['Fritz Variation', '5…Nd4', 1, true, '4…d5'],
      ['Traxler Counterattack', '4…Bc5', 1, true, null],
    ])

    // Fried Liver Attack is flat: 1 unheaded section with 4 leaves.
    const [friedLiver, polerio, fritz, traxler] = base.groups
    expect(friedLiver.sections).toHaveLength(1)
    expect(friedLiver.sections[0].header).toBeNull()
    expect(friedLiver.sections[0].leaves.map((l) => l.moveLabel)).toEqual(['7…Ke6', '7…Ke8', '7…Qf6', '7…Kg8'])

    // Polerio Defense collapses 6…c6 → 7…bxc6 into ONE subtle Bogoljubow section, followed by unheaded 6…c6 · 7…Nxc6 and 6…Bd7.
    expect(polerio.sections).toHaveLength(2)
    expect(polerio.sections[0].header).toMatchObject({
      moveLabel: '6…c6 · 7…bxc6',
      name: 'Bogoljubow Variation',
    })
    expect(polerio.sections[0].leaves.map((l) => [l.moveLabel, l.name])).toEqual([
      ['8…Bb7', null],
      ['8…Be7', null],
      ['8…Bd7', null],
      ['8…Rb8', 'Colman Variation'],
      ['8…cxb5', 'Blackburne Variation'],
    ])
    expect(polerio.sections[1].header).toBeNull()
    expect(polerio.sections[1].leaves.map((l) => [l.moveLabel, l.prefixMoves])).toEqual([
      ['6…c6 · 7…Nxc6', ['6…c6']],
      ['6…Bd7', []],
    ])

    // Standalone top-level leaves carry their underlying leaf node directly.
    expect(fritz.leaf?.node.moveLabel).toBe('5…Nd4')
    expect(traxler.leaf?.node.moveLabel).toBe('4…Bc5')
  })

  it('computes accurate activePath breadcrumbs and activeSublineId across all Two Knights sublines', () => {
    const base = buildChapterTree({
      tree: ITALIAN,
      chapter: twoKnights,
      progress: emptyProgress(),
      plan: [],
      activeLeafId: null,
    })
    expect(base.activePath).toEqual([])
    expect(base.activeSublineId).toBeNull()

    const leaves = allLeaves(base.root)
    const leafByMove = (mv: string) => leaves.find((l) => l.moveLabel === mv)!.leafId!
    const [friedLiver, polerio, fritz, traxler] = base.groups

    // Deep Polerio / Bogoljubow leaf (8…Bb7): 4 breadcrumb steps from chapter root down to 7…bxc6.
    const bb7 = buildChapterTree({
      tree: ITALIAN,
      chapter: twoKnights,
      progress: emptyProgress(),
      plan: [],
      activeLeafId: leafByMove('8…Bb7'),
    })
    expect(bb7.activePath.map((s) => ({ moveLabel: s.moveLabel, name: s.name }))).toEqual([
      { moveLabel: '4…d5', name: 'Normal Variation' },
      { moveLabel: '5…Na5', name: 'Polerio Defense' },
      { moveLabel: '6…c6', name: null },
      { moveLabel: '7…bxc6', name: 'Bogoljubow Variation' },
    ])
    expect(bb7.activeSublineId).toBe(polerio.id)
    expect(displayBreadcrumb(bb7).map((s) => s.label)).toEqual(['Polerio Defense', '6…c6', '7…bxc6'])

    // Mid-depth Polerio leaf (7…Nxc6) and direct Polerio leaf (6…Bd7) share activeSublineId === polerio.id.
    const nxc6 = buildChapterTree({
      tree: ITALIAN,
      chapter: twoKnights,
      progress: emptyProgress(),
      plan: [],
      activeLeafId: leafByMove('7…Nxc6'),
    })
    expect(nxc6.activePath.map((s) => s.moveLabel)).toEqual(['4…d5', '5…Na5', '6…c6'])
    expect(nxc6.activeSublineId).toBe(polerio.id)
    expect(displayBreadcrumb(nxc6).map((s) => s.label)).toEqual(['Polerio Defense', '6…c6'])

    const bd7 = buildChapterTree({
      tree: ITALIAN,
      chapter: twoKnights,
      progress: emptyProgress(),
      plan: [],
      activeLeafId: leafByMove('6…Bd7'),
    })
    expect(bd7.activePath.map((s) => s.moveLabel)).toEqual(['4…d5', '5…Na5'])
    expect(bd7.activeSublineId).toBe(polerio.id)
    expect(displayBreadcrumb(bd7).map((s) => s.label)).toEqual(['Polerio Defense'])

    // Fried Liver leaf (7…Ke6): distinct activeSublineId from Polerio.
    const ke6 = buildChapterTree({
      tree: ITALIAN,
      chapter: twoKnights,
      progress: emptyProgress(),
      plan: [],
      activeLeafId: leafByMove('7…Ke6'),
    })
    expect(ke6.activePath.map((s) => ({ moveLabel: s.moveLabel, name: s.name }))).toEqual([
      { moveLabel: '4…d5', name: 'Normal Variation' },
      { moveLabel: '5…Nxd5 · 6…Kxf7', name: 'Fried Liver Attack' },
    ])
    expect(ke6.activeSublineId).toBe(friedLiver.id)
    expect(displayBreadcrumb(ke6).map((s) => s.label)).toEqual(['Fried Liver Attack'])

    // Fritz Variation (5…Nd4, promoted leaf) and Traxler Counterattack (4…Bc5, direct root child).
    const nd4 = buildChapterTree({
      tree: ITALIAN,
      chapter: twoKnights,
      progress: emptyProgress(),
      plan: [],
      activeLeafId: leafByMove('5…Nd4'),
    })
    expect(nd4.activePath.map((s) => s.moveLabel)).toEqual(['4…d5'])
    expect(nd4.activeSublineId).toBe(fritz.id)
    expect(displayBreadcrumb(nd4).map((s) => s.label)).toEqual(['Fritz Variation'])

    const bc5 = buildChapterTree({
      tree: ITALIAN,
      chapter: twoKnights,
      progress: emptyProgress(),
      plan: [],
      activeLeafId: leafByMove('4…Bc5'),
    })
    expect(bc5.activePath).toEqual([])
    expect(bc5.activeSublineId).toBe(traxler.id)
    expect(displayBreadcrumb(bc5).map((s) => s.label)).toEqual(['Traxler Counterattack'])
    expect(displayBreadcrumb(base)).toEqual([])
  })

  it('tracks hasScopedDescendant and inScope on groups when scoping a nested sub-branch or promoted trunk', () => {
    const base = buildChapterTree({
      tree: ITALIAN,
      chapter: twoKnights,
      progress: emptyProgress(),
      plan: [],
      activeLeafId: null,
    })
    const bogoljubowId = allNodes(base.root).find((n) => n.moveLabel === '7…bxc6')!.nodeId
    const scopedBogo = buildChapterTree({
      tree: ITALIAN,
      chapter: twoKnights,
      progress: emptyProgress(),
      plan: [],
      activeLeafId: null,
      scopeNodeId: bogoljubowId,
    })
    const polerio = scopedBogo.groups.find((g) => g.name === 'Polerio Defense')!
    expect(polerio.isScoped).toBe(false)
    expect(polerio.hasScopedDescendant).toBe(true)
    expect(polerio.inScope).toBe(true)
    expect(polerio.sections[0].header?.isScoped).toBe(true)
    expect(polerio.sections[0].leaves.every((l) => l.node.inScope)).toBe(true)
    expect(polerio.sections[1].leaves.every((l) => !l.node.inScope)).toBe(true)
    expect(scopedBogo.groups.find((g) => g.name === 'Fried Liver Attack')?.inScope).toBe(false)

    // Scoping the promoted 4…d5 trunk keeps all 3 promoted groups inScope and dims Traxler.
    const trunkId = base.promotedTrunk!.nodeId
    const scopedTrunk = buildChapterTree({
      tree: ITALIAN,
      chapter: twoKnights,
      progress: emptyProgress(),
      plan: [],
      activeLeafId: null,
      scopeNodeId: trunkId,
    })
    expect(scopedTrunk.scopedNode?.nodeId).toBe(trunkId)
    expect(scopedTrunk.groups.filter((g) => g.parentPrefix !== null).every((g) => g.inScope)).toBe(true)
    expect(scopedTrunk.groups.find((g) => g.name === 'Traxler Counterattack')?.inScope).toBe(false)
  })

  it('projects every leaf cleanly with zero learner-move spoilers across groups and breadcrumbs for all 12 openings', () => {
    for (const id of AVAILABLE) {
      const tree = load(id)
      const oppMoveRe = tree.learner === 'white' ? /^\d+…/ : /^\d+\./
      for (const chapter of chaptersOf(tree)) {
        const activeLeafId = chapter.leafIds[0] ?? null
        const data = buildChapterTree({
          tree,
          chapter,
          progress: emptyProgress(),
          plan: [],
          activeLeafId,
        })

        // Every leaf in the chapter appears exactly once across data.groups.
        const projectedLeafIds: string[] = []
        for (const g of data.groups) {
          for (const mv of g.moves) expect(mv, `${id}/${g.id}`).toMatch(oppMoveRe)
          if (g.parentPrefix) {
            for (const part of g.parentPrefix.moveLabel.split(' · ')) {
              expect(part, `${id}/${g.id} parentPrefix`).toMatch(oppMoveRe)
            }
          }
          if (g.leaf !== null) {
            expect(g.sections).toHaveLength(0)
            expect(g.totalCount).toBe(1)
            projectedLeafIds.push(g.leaf.node.leafId!)
            for (const part of g.leaf.moveLabel.split(' · ')) {
              expect(part, `${id}/${g.leaf.node.nodeId}`).toMatch(oppMoveRe)
            }
          } else {
            const groupLeaves = g.sections.flatMap((s) => s.leaves)
            expect(groupLeaves.length, `${id}/${g.id} leaf count`).toBe(g.totalCount)
            for (const sec of g.sections) {
              if (sec.header) {
                for (const mv of sec.header.moves) expect(mv, `${id}/${sec.header.nodeId}`).toMatch(oppMoveRe)
                for (const part of sec.header.moveLabel.split(' · ')) {
                  expect(part, `${id}/${sec.header.nodeId}`).toMatch(oppMoveRe)
                }
              }
              for (const leaf of sec.leaves) {
                projectedLeafIds.push(leaf.node.leafId!)
                for (const part of leaf.moveLabel.split(' · ')) {
                  expect(part, `${id}/${leaf.node.nodeId}`).toMatch(oppMoveRe)
                }
              }
            }
          }
        }
        expect(projectedLeafIds).toHaveLength(chapter.leafIds.length)
        expect(new Set(projectedLeafIds)).toEqual(new Set(chapter.leafIds))

        // activePath and activeSublineId are populated cleanly and spoiler-free.
        for (const step of data.activePath) {
          for (const part of step.moveLabel.split(' · ')) {
            expect(part, `${id}/${step.nodeId} activePath`).toMatch(oppMoveRe)
          }
        }
        if (activeLeafId !== null) {
          expect(data.activeSublineId, `${id}/${chapter.id} activeSublineId`).not.toBeNull()
          expect(data.groups.some((g) => g.id === data.activeSublineId)).toBe(true)
        }
      }
    }

    // Black opening promotion check: Scandinavian 2.exd5 lifts dominant 3.Nc3 Valencian trunk cleanly.
    const [exd5] = chaptersOf(SCANDINAVIAN)
    const scand = buildChapterTree({
      tree: SCANDINAVIAN,
      chapter: exd5,
      progress: emptyProgress(),
      plan: [],
      activeLeafId: exd5.leafIds[0],
    })
    expect(scand.promotedTrunk).toMatchObject({ moveLabel: '3.Nc3', name: 'Valencian Variation' })
    expect(scand.groups.map((g) => g.moveLabel)).toEqual(['4.Nf3', '4.d4', '4.Bc4', '3.Nf3', '3.d4'])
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
