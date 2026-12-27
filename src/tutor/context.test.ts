import { describe, expect, it } from 'vitest'
import italianEvals from '../data/italian.evals.json'
import italianNotes from '../data/italian.notes.json'
import italianTree from '../data/italian.tree.json'
import { ITALIAN } from '../openings'
import { buildChapterTree } from '../practice/chapterTree'
import { chaptersOf } from '../practice/chapters'
import { lineFork } from '../practice/fork'
import { emptyProgress, recordReview } from '../progress/progress'
import { learnerMoveKey, moveKey } from '../tree/annotations'
import { lineMoves } from '../tree/format'
import { oneTree } from '../tree/types'
import { buildTutorContext, redactTreeNodeId, resolveTreeLocation, resolveTreeNodeId } from './context'

const BAND = oneTree(italianTree)
const TWO_KNIGHTS = chaptersOf(italianTree).find((c) => c.id === 'g8f6')!
const BB7_LEAF = 'g8f6.f3g5.d7d5.e4d5.c6a5.c4b5.c7c6.d5c6.b7c6.d1f3.c8b7.b5a4'
const RB8_LEAF = 'g8f6.f3g5.d7d5.e4d5.c6a5.c4b5.c7c6.d5c6.b7c6.d1f3.a8b8.b5d3'
const BD7_LEAF = 'g8f6.f3g5.d7d5.e4d5.c6a5.c4b5.c7c6.d5c6.b7c6.d1f3.c8d7.b5a4'
const BXC6_NODE = 'g8f6.f3g5.d7d5.e4d5.c6a5.c4b5.c7c6.d5c6.b7c6.d1f3'

const BB7_FULL_LINE = lineMoves(italianTree, BAND, BB7_LEAF)
// 16 plies: up through 8…Bb7, awaiting White's 9.Ba4
const BEFORE_BA4_UCIS = BB7_FULL_LINE.slice(0, -1).map((m) => m.uci)
const BEFORE_BA4_FEN = BB7_FULL_LINE[BB7_FULL_LINE.length - 2].fen
const BA4_UCI = BB7_FULL_LINE[BB7_FULL_LINE.length - 1].uci // 'b5a4'
const BA4_KEY = moveKey(BEFORE_BA4_FEN, BA4_UCI)

describe('resolveTreeLocation', () => {
  it('identifies the exact node and expected learner move right before 9.Ba4', () => {
    const loc = resolveTreeLocation(italianTree, BEFORE_BA4_UCIS)
    expect(loc).toEqual({
      inTree: true,
      nodeId: BB7_LEAF,
      afterLearnerMove: false,
      expectedLearnerUci: 'b5a4',
      expectedLearnerSan: 'Ba4',
    })
  })

  it('marks afterLearnerMove=true once 9.Ba4 has been played', () => {
    const loc = resolveTreeLocation(italianTree, BB7_FULL_LINE.map((m) => m.uci))
    expect(loc).toEqual({
      inTree: true,
      nodeId: BB7_LEAF,
      afterLearnerMove: true,
      expectedLearnerUci: null,
      expectedLearnerSan: null,
    })
  })
})

describe('buildTutorContext', () => {
  it('guarantees ZERO spoiler leaks when answerHidden is true in Practice', () => {
    // Even if the learner previously slipped on 9.Ba4 AND learned 8…Bd7 -> 9.Ba4 (same reply!) and 8…Rb8 -> 9.Bd3
    const now = Date.UTC(2026, 0, 10)
    let progress = emptyProgress()
    progress = recordReview(progress, BA4_KEY, false, now) // slipped on hidden move 9.Ba4!
    const rb8ReplyKey = learnerMoveKey(BAND, BAND.nodes[RB8_LEAF])!
    const bd7ReplyKey = learnerMoveKey(BAND, BAND.nodes[BD7_LEAF])!
    const f3g5Key = learnerMoveKey(BAND, BAND.nodes['g8f6.f3g5'])!
    progress = recordReview(progress, rb8ReplyKey, true, now) // learned 8…Rb8 -> 9.Bd3
    progress = recordReview(progress, bd7ReplyKey, true, now) // learned 8…Bd7 -> 9.Ba4 (same reply as hidden!)
    progress = recordReview(progress, f3g5Key, false, now) // earlier slip on 4.Ng5 (safe to surface)

    const chapterTree = buildChapterTree({
      tree: italianTree,
      chapter: TWO_KNIGHTS,
      progress,
      plan: [],
      activeLeafId: BB7_LEAF,
    })

    const ctx = buildTutorContext({
      mode: 'practice',
      config: ITALIAN,
      tree: italianTree,
      notes: italianNotes,
      evals: italianEvals,
      progress,
      movesUci: BEFORE_BA4_UCIS,
      activeNodeId: BB7_LEAF,
      answerHidden: true,
      expectedMoveUci: BA4_UCI,
      chapterTree,
      lastSlip: { triedUci: 'b5c4' }, // learner tried 9.Bc4 instead of 9.Ba4
      sessionSlips: { [BA4_KEY]: 2, [f3g5Key]: 1 },
      now,
    })

    expect(ctx.mode).toBe('practice')
    expect(ctx.repertoire.answerHidden).toBe(true)
    expect(ctx.repertoire.expectedMove).toBeNull()
    expect(ctx.repertoire.atPositionNote).toBeNull()
    // Non-spoiler idea cue is provided
    expect(ctx.repertoire.hintCue).toBeTruthy()
    expect(ctx.repertoire.hintCue).not.toMatch(/Ba4|b5a4|\ba4\b/i)

    // Active sibling (8…Bb7) must NOT expose replySan, replyNote, or `.b5a4` in nodeId
    const bb7Sibling = ctx.repertoire.siblings.find((s) => s.moveLabel === '8…Bb7')!
    expect(bb7Sibling.isActive).toBe(true)
    expect(bb7Sibling.replySan).toBeNull()
    expect(bb7Sibling.replyNote).toBeNull()
    expect(bb7Sibling.nodeId).not.toContain('b5a4')
    expect(resolveTreeNodeId(BAND, bb7Sibling.nodeId)).toBe(BB7_LEAF)

    // Non-active learned sibling with a DIFFERENT reply (8…Rb8 -> 9.Bd3) CAN safely contrast
    const rb8Sibling = ctx.repertoire.siblings.find((s) => s.moveLabel === '8…Rb8')!
    expect(rb8Sibling.isActive).toBe(false)
    expect(rb8Sibling.replySan).toBe('Bd3')
    expect(rb8Sibling.replyNote).toBeTruthy()

    // Non-active learned sibling with the SAME reply (8…Bd7 -> 9.Ba4) MUST still be redacted!
    const bd7Sibling = ctx.repertoire.siblings.find((s) => s.moveLabel === '8…Bd7')!
    expect(bd7Sibling.replySan).toBeNull()
    expect(bd7Sibling.replyNote).toBeNull()
    expect(bd7Sibling.nodeId).not.toContain('b5a4')
    expect(resolveTreeNodeId(BAND, bd7Sibling.nodeId)).toBe(BD7_LEAF)

    // recentSlips must NOT leak the hidden move BA4_KEY, while still keeping earlier slips like 4.Ng5
    expect(ctx.recentSlips.some((s) => s.key === BA4_KEY)).toBe(false)
    expect(ctx.recentSlips.some((s) => s.key === f3g5Key && s.san === 'Ng5')).toBe(true)

    // lastSlip describes what the learner tried without revealing Ba4
    expect(ctx.repertoire.lastSlip?.triedUci).toBe('b5c4')
    expect(ctx.repertoire.lastSlip?.triedSan).toBe('Bc4')

    // Full serialized payload (excluding objective legalMovesSan) must contain ZERO trace of Ba4 / b5a4
    const spoilerCheckPayload = JSON.stringify({
      repertoire: ctx.repertoire,
      recentSlips: ctx.recentSlips,
      chapter: ctx.chapter,
    })
    expect(spoilerCheckPayload).not.toContain('Ba4')
    expect(spoilerCheckPayload).not.toContain('b5a4')
  })

  it('exposes full repertoire move, notes, branch ancestry, fork, and all siblings when answerHidden is false', () => {
    const fork = lineFork(italianTree, [RB8_LEAF], BB7_LEAF)
    expect(fork).not.toBeNull()

    const ctx = buildTutorContext({
      mode: 'explore',
      config: ITALIAN,
      tree: italianTree,
      notes: italianNotes,
      evals: italianEvals,
      movesUci: BEFORE_BA4_UCIS,
      activeNodeId: BB7_LEAF,
      answerHidden: false,
      fork,
    })

    expect(ctx.repertoire.answerHidden).toBe(false)
    expect(ctx.repertoire.expectedMove).toMatchObject({
      san: 'Ba4',
      uci: 'b5a4',
    })
    expect(ctx.repertoire.expectedMove?.note).toBeTruthy()
    expect(ctx.repertoire.atPositionNote).toBeTruthy()
    expect(ctx.repertoire.playedNotes.length).toBeGreaterThan(5)

    // Rich Two Knights branch ancestry down to 8…Bb7
    expect(ctx.repertoire.branchAncestry.map((a) => a.moveLabel)).toEqual([
      '3…Nf6',
      '4…d5',
      '5…Na5',
      '6…c6',
      '7…bxc6',
      '8…Bb7',
    ])

    // All 5 Bogoljubow siblings have visible replies
    expect(ctx.repertoire.siblings).toHaveLength(5)
    const replyMap = Object.fromEntries(ctx.repertoire.siblings.map((s) => [s.moveLabel, s.replySan]))
    expect(replyMap).toEqual({
      '8…Bb7': 'Ba4',
      '8…Be7': 'Bd3',
      '8…Bd7': 'Ba4',
      '8…Rb8': 'Bd3',
      '8…cxb5': 'Qxa8',
    })

    // Fork details match 8…Rb8 -> 8…Bb7
    expect(ctx.repertoire.fork).toEqual({
      ply: 15,
      earlierMove: '8…Rb8',
      nowMove: '8…Bb7',
    })

    // Chapter summary populated automatically
    expect(ctx.chapter).toMatchObject({
      nodeId: TWO_KNIGHTS.nodeId,
      name: 'Two Knights Defense',
      move: '3…Nf6',
    })
  })

  it('shows diverging children as siblings when sitting right at the fork point (after 8.Qf3)', () => {
    const qf3Ucis = lineMoves(italianTree, BAND, BXC6_NODE).map((m) => m.uci)
    const ctx = buildTutorContext({
      mode: 'explore',
      config: ITALIAN,
      tree: italianTree,
      notes: italianNotes,
      movesUci: qf3Ucis,
      activeNodeId: BXC6_NODE,
    })

    expect(ctx.position.movesSan.at(-1)).toBe('Qf3')
    expect(ctx.repertoire.siblings.map((s) => s.moveLabel)).toEqual([
      '8…Bb7',
      '8…Be7',
      '8…Bd7',
      '8…Rb8',
      '8…cxb5',
    ])
    expect(ctx.repertoire.siblings.every((s) => !s.isActive)).toBe(true)
  })

  it('tracks viewingHistory accurately when stepped back via viewPly and preserves zero-spoiler guarantees', () => {
    const ctx = buildTutorContext({
      mode: 'practice',
      config: ITALIAN,
      tree: italianTree,
      notes: italianNotes,
      movesUci: BEFORE_BA4_UCIS,
      viewPly: 6, // right after 3…Nf6
      activeNodeId: BB7_LEAF,
      answerHidden: true,
      expectedMoveUci: BA4_UCI,
    })

    expect(ctx.position.ply).toBe(6)
    expect(ctx.position.livePly).toBe(BEFORE_BA4_UCIS.length)
    expect(ctx.position.viewingHistory).toBe(true)
    expect(ctx.position.movesSan).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'])
    expect(ctx.position.turn).toBe('white')
    expect(ctx.repertoire.playedNotes.every((n) => n.ply <= 6)).toBe(true)
    expect(ctx.chapter?.nodeId).toBe('opp:g8f6')
    const serialized = JSON.stringify({
      chapter: ctx.chapter,
      repertoire: ctx.repertoire,
      recentSlips: ctx.recentSlips,
    })
    expect(serialized).not.toContain('Ba4')
    expect(serialized).not.toContain('b5a4')
  })

  it('redacts ALL learner UCIs and truncates collapsed multi-ply chains at 5…Nxd5 (hidden 6.Nxf7)', () => {
    const friedLiverChainId = 'g8f6.f3g5.d7d5.e4d5.f6d5.g5f7.e8f7.d1f3'
    const nxd5NodeId = 'g8f6.f3g5.d7d5.e4d5.f6d5.g5f7'
    const redactedChain = redactTreeNodeId(BAND, friedLiverChainId)
    expect(redactedChain).toBe('opp:g8f6.d7d5.f6d5.e8f7')
    expect(resolveTreeNodeId(BAND, redactedChain)).toBe(friedLiverChainId)

    const nxd5Ucis = lineMoves(italianTree, BAND, nxd5NodeId).slice(0, -1).map((m) => m.uci)
    const chapterTree = buildChapterTree({
      tree: italianTree,
      chapter: TWO_KNIGHTS,
      progress: emptyProgress(),
      plan: [],
      activeLeafId: `${friedLiverChainId}.f7e6.b1c3`,
    })

    const ctx = buildTutorContext({
      mode: 'practice',
      config: ITALIAN,
      tree: italianTree,
      notes: italianNotes,
      evals: italianEvals,
      movesUci: nxd5Ucis,
      activeNodeId: `${friedLiverChainId}.f7e6.b1c3`,
      answerHidden: true,
      expectedMoveUci: 'g5f7',
      chapterTree,
    })

    // Chapter nodeId redacted to opponent-only
    expect(ctx.chapter?.nodeId).toBe('opp:g8f6')
    // Active collapsed node truncated to 5…Nxd5 (NEVER "5…Nxd5 · 6…Kxf7")
    const lastAnc = ctx.repertoire.branchAncestry.at(-1)!
    expect(lastAnc.moveLabel).toBe('5…Nxd5')
    expect(lastAnc.nodeId).toBe('opp:g8f6.d7d5.f6d5')
    expect(resolveTreeNodeId(BAND, lastAnc.nodeId)).toBe(nxd5NodeId)

    const activeSib = ctx.repertoire.siblings.find((s) => s.isActive)!
    expect(activeSib.moveLabel).toBe('5…Nxd5')
    expect(activeSib.nodeId).toBe('opp:g8f6.d7d5.f6d5')

    const payload = JSON.stringify({
      chapter: ctx.chapter,
      repertoire: { ...ctx.repertoire, hintCue: null },
      recentSlips: ctx.recentSlips,
    })
    expect(payload).not.toContain('g5f7')
    expect(payload).not.toContain('Nxf7')
    expect(payload).not.toContain('Kxf7')
    expect(payload).not.toContain('e8f7')
    expect(payload).not.toContain('d1f3')
  })
})
