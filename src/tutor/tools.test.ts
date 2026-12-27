import { describe, expect, it, vi } from 'vitest'
import italianEvals from '../data/italian.evals.json'
import italianNotes from '../data/italian.notes.json'
import italianTree from '../data/italian.tree.json'
import type { PositionAnalysis } from '../game/engine'
import { ITALIAN } from '../openings'
import { buildChapterTree } from '../practice/chapterTree'
import { chaptersOf } from '../practice/chapters'
import { emptyProgress } from '../progress/progress'
import { lineMoves } from '../tree/format'
import { oneTree } from '../tree/types'
import { buildTutorContext, redactTreeNodeId } from './context'
import {
  TUTOR_TOOL_SPECS,
  createTutorToolExecutor,
  toolStatusLabel,
} from './tools'
import type { AnalysePositionFn, BoardDirective } from './tools'

const BAND = oneTree(italianTree)
const TWO_KNIGHTS = chaptersOf(italianTree).find((c) => c.id === 'g8f6')!
const BB7_LEAF = 'g8f6.f3g5.d7d5.e4d5.c6a5.c4b5.c7c6.d5c6.b7c6.d1f3.c8b7.b5a4'
const RB8_LEAF = 'g8f6.f3g5.d7d5.e4d5.c6a5.c4b5.c7c6.d5c6.b7c6.d1f3.a8b8.b5d3'
const BXC6_BRANCH = 'g8f6.f3g5.d7d5.e4d5.c6a5.c4b5.c7c6.d5c6.b7c6.d1f3'

const BB7_LINE = lineMoves(italianTree, BAND, BB7_LEAF)
const BEFORE_BA4_UCIS = BB7_LINE.slice(0, -1).map((m) => m.uci)

function makeMockAnalyser(overrides?: Record<string, PositionAnalysis>): AnalysePositionFn {
  return vi.fn(async (fen: string): Promise<PositionAnalysis> => {
    if (overrides && overrides[fen]) return overrides[fen]
    // Return a legal 1-move PV using chess.js dynamically via deterministic fallback score
    const { Chess } = await import('chess.js')
    const chess = new Chess(fen)
    const first = chess.moves({ verbose: true })[0]
    if (!first) return { lines: [] }
    return {
      lines: [
        {
          pvUci: [first.from + first.to + (first.promotion ?? '')],
          pvSan: [first.san],
          scoreCp: 35,
          depth: 13,
        },
      ],
    }
  })
}

describe('TUTOR_TOOL_SPECS & toolStatusLabel', () => {
  it('exposes all 9 expected tool schemas including teach_on_board', () => {
    const names = TUTOR_TOOL_SPECS.map((s) => s.function.name)
    expect(names).toEqual([
      'inspect_position',
      'evaluate_move',
      'compare_moves',
      'compare_siblings',
      'get_chapter_overview',
      'draw_board_marks',
      'demonstrate_line',
      'teach_on_board',
      'navigate_practice',
    ])
  })

  it('produces concise ephemeral status whispers for the Coach Orb', () => {
    expect(toolStatusLabel('evaluate_move', { move: 'Ba4' })).toBe('Checking Ba4 with Stockfish…')
    expect(toolStatusLabel('compare_moves', { moves: ['Ba4', 'Bd3'] })).toBe('Comparing Ba4 vs Bd3…')
    expect(toolStatusLabel('compare_siblings')).toBe('Comparing sibling lines…')
    expect(toolStatusLabel('draw_board_marks')).toBe('Drawing board highlights…')
    expect(toolStatusLabel('demonstrate_line')).toBe('Preparing board demonstration…')
    expect(toolStatusLabel('teach_on_board')).toBe('Preparing whiteboard…')
  })
})

describe('createTutorToolExecutor', () => {
  it('inspect_position reports exact pieces, material, captures, checks, and attacked pieces', async () => {
    const ctx = buildTutorContext({
      mode: 'explore',
      config: ITALIAN,
      tree: italianTree,
      notes: italianNotes,
      evals: italianEvals,
      movesUci: BEFORE_BA4_UCIS,
      activeNodeId: BB7_LEAF,
    })
    const exec = createTutorToolExecutor({
      getContext: () => ctx,
      tree: italianTree,
      evals: italianEvals,
      notes: italianNotes,
      analysePosition: makeMockAnalyser(),
    })

    const out = JSON.parse(await exec.execute('inspect_position', {}))
    expect(out.turn).toBe('white')
    expect(out.pieces.white.bishop).toContain('b5')
    expect(out.pieces.black.bishop).toContain('b7')
    expect(out.legalMovesSan).toContain('Ba4')
    expect(out.legalMovesSan).toContain('Bd3')
    // White's b5 bishop is attacked by Black's c6 pawn!
    expect(out.tacticalTargets.sideToMoveAttacked.some((t: { square: string }) => t.square === 'b5')).toBe(true)
  })

  it('evaluate_move validates SAN/UCI, returns Stockfish eval & counter-line, and guards repertoire when answerHidden=true', async () => {
    const hiddenCtx = buildTutorContext({
      mode: 'practice',
      config: ITALIAN,
      tree: italianTree,
      notes: italianNotes,
      evals: italianEvals,
      movesUci: BEFORE_BA4_UCIS,
      activeNodeId: BB7_LEAF,
      answerHidden: true,
      expectedMoveUci: 'b5a4',
    })
    const analysePosition = makeMockAnalyser()
    const exec = createTutorToolExecutor({
      getContext: () => hiddenCtx,
      tree: italianTree,
      evals: italianEvals,
      notes: italianNotes,
      analysePosition,
    })

    // Evaluate a blunder move (9.Bc4) while answerHidden=true: must NOT leak Ba4!
    const raw = await exec.execute('evaluate_move', { move: '9.Bc4' })
    expect(raw).not.toContain('Ba4')
    expect(raw).not.toContain('b5a4')
    const parsed = JSON.parse(raw)
    expect(parsed.ok).toBe(true)
    expect(parsed.moveSan).toBe('Bc4')
    expect(parsed.moveUci).toBe('b5c4')
    expect(parsed.matchesRepertoire).toBeNull()
    expect(parsed.repertoireGuarded).toBe(true)
    expect(parsed.bestCounterLineSan.length).toBeGreaterThan(0)
    expect(parsed.costVerdict.kind).toBe('pawns')

    // Reject illegal move cleanly
    const illegal = JSON.parse(await exec.execute('evaluate_move', { move: 'Qh8' }))
    expect(illegal.ok).toBe(false)
    expect(illegal.error).toMatch(/Illegal move/)
  })

  it('compare_moves ranks candidate moves best-to-worst for the mover and attaches notes when not hidden', async () => {
    const ctx = buildTutorContext({
      mode: 'explore',
      config: ITALIAN,
      tree: italianTree,
      notes: italianNotes,
      evals: italianEvals,
      movesUci: BEFORE_BA4_UCIS,
      activeNodeId: BB7_LEAF,
    })
    const { fenAfter } = await import('../tree/format')
    const afterBc4 = fenAfter(ctx.position.fen, 'b5c4')
    const afterBd3 = fenAfter(ctx.position.fen, 'b5d3')
    const exec = createTutorToolExecutor({
      getContext: () => ctx,
      tree: italianTree,
      evals: italianEvals,
      notes: italianNotes,
      analysePosition: makeMockAnalyser({
        [afterBc4]: { lines: [{ pvUci: ['a5c4'], pvSan: ['Nxc4'], scoreCp: -540, depth: 13 }] },
        [afterBd3]: { lines: [{ pvUci: ['c6c5'], pvSan: ['c5'], scoreCp: 20, depth: 13 }] },
      }),
    })

    const res = JSON.parse(await exec.execute('compare_moves', { moves: ['Bc4', 'Ba4', 'Bd3'] }))
    expect(res.ok).toBe(true)
    expect(res.rankedMoves).toHaveLength(3)
    expect(res.rankedMoves.map((m: { moveSan: string }) => m.moveSan)).toEqual(['Ba4', 'Bd3', 'Bc4'])
    expect(res.rankedMoves[0].matchesRepertoire).toBe(true)
    expect(res.rankedMoves[0].note).toBeTruthy()
  })

  it('compare_siblings cross-evaluates swapping 9.Ba4 and 9.Bd3 between 8…Bb7 and 8…Rb8', async () => {
    const ctx = buildTutorContext({
      mode: 'explore',
      config: ITALIAN,
      tree: italianTree,
      notes: italianNotes,
      evals: italianEvals,
      movesUci: BEFORE_BA4_UCIS,
      activeNodeId: BB7_LEAF,
    })
    const analysePosition = makeMockAnalyser()
    const exec = createTutorToolExecutor({
      getContext: () => ctx,
      tree: italianTree,
      evals: italianEvals,
      notes: italianNotes,
      analysePosition,
    })

    const res = JSON.parse(await exec.execute('compare_siblings', { branchA: '8…Bb7', branchB: 'Colman' }))
    expect(res.ok).toBe(true)
    expect(res.branchA.opponentMoveSan).toBe('Bb7')
    expect(res.branchA.replySan).toBe('Ba4')
    expect(res.branchB.opponentMoveSan).toBe('Rb8')
    expect(res.branchB.replySan).toBe('Bd3')

    // Cross-evaluation proves swapping replies in both directions!
    expect(res.crossEvaluation).not.toBeNull()
    expect(res.crossEvaluation.ifPlayingBranchBReplyInBranchA).toMatchObject({
      opponentMove: '8…Bb7',
      taughtReplySan: 'Ba4',
      swappedReplySan: 'Bd3',
      swappedLegal: true,
    })
    expect(res.crossEvaluation.ifPlayingBranchBReplyInBranchA.swappedRefutationSan.length).toBeGreaterThan(0)
    expect(res.crossEvaluation.ifPlayingBranchAReplyInBranchB).toMatchObject({
      opponentMove: '8…Rb8',
      taughtReplySan: 'Bd3',
      swappedReplySan: 'Ba4',
      swappedLegal: true,
    })
    expect(analysePosition).toHaveBeenCalled()
  })

  it('compare_siblings never leaks hidden replies or cross-evals when answerHidden=true', async () => {
    const hiddenCtx = buildTutorContext({
      mode: 'practice',
      config: ITALIAN,
      tree: italianTree,
      notes: italianNotes,
      evals: italianEvals,
      movesUci: BEFORE_BA4_UCIS,
      activeNodeId: BB7_LEAF,
      answerHidden: true,
    })
    const exec = createTutorToolExecutor({
      getContext: () => hiddenCtx,
      tree: italianTree,
      evals: italianEvals,
      notes: italianNotes,
      analysePosition: makeMockAnalyser(),
    })

    const raw = await exec.execute('compare_siblings', { branchA: 'Bb7', branchB: 'Rb8' })
    expect(raw).not.toContain('Ba4')
    expect(raw).not.toContain('b5a4')
    const res = JSON.parse(raw)
    expect(res.branchA.replyHidden).toBe(true)
    expect(res.branchA.replySan).toBeNull()
    expect(res.crossEvaluation).toBeNull()
  })

  it('get_chapter_overview returns spoiler-free sub-branches with redacted nodeIds when answerHidden=true', async () => {
    const progress = emptyProgress()
    const chapterTree = buildChapterTree({
      tree: italianTree,
      chapter: TWO_KNIGHTS,
      progress,
      plan: [],
      activeLeafId: BB7_LEAF,
    })
    const hiddenCtx = buildTutorContext({
      mode: 'practice',
      config: ITALIAN,
      tree: italianTree,
      notes: italianNotes,
      movesUci: BEFORE_BA4_UCIS,
      activeNodeId: BB7_LEAF,
      answerHidden: true,
      chapterTree,
    })
    const exec = createTutorToolExecutor({
      getContext: () => hiddenCtx,
      tree: italianTree,
      evals: italianEvals,
      notes: italianNotes,
      analysePosition: makeMockAnalyser(),
      getChapterTree: () => chapterTree,
    })

    const raw = await exec.execute('get_chapter_overview', {})
    expect(raw).not.toContain('b5a4')
    const res = JSON.parse(raw)
    expect(res.ok).toBe(true)
    expect(res.chapter.name).toBe('Two Knights Defense')
    expect(res.subBranches.length).toBe(2)
  })

  it('draw_board_marks validates squares, enforces max 5 arrows / 6 squares, and emits marks directive', async () => {
    const directives: BoardDirective[] = []
    const ctx = buildTutorContext({
      mode: 'explore',
      config: ITALIAN,
      tree: italianTree,
      notes: italianNotes,
      movesUci: BEFORE_BA4_UCIS,
    })
    const exec = createTutorToolExecutor({
      getContext: () => ctx,
      tree: italianTree,
      evals: italianEvals,
      notes: italianNotes,
      analysePosition: makeMockAnalyser(),
      onDirective: (d) => directives.push(d),
    })

    // Reject invalid square
    const bad = JSON.parse(
      await exec.execute('draw_board_marks', { arrows: [{ from: 'z9', to: 'a4', tone: 'good' }] }),
    )
    expect(bad.ok).toBe(false)
    expect(directives).toHaveLength(0)

    // Cap at 5 arrows and 6 squares
    const ok = JSON.parse(
      await exec.execute('draw_board_marks', {
        arrows: [
          { from: 'b5', to: 'a4', tone: 'good' },
          { from: 'b5', to: 'd3', tone: 'warn' },
          { from: 'f3', to: 'c6', tone: 'accent' },
          { from: 'b7', to: 'f3', tone: 'danger' },
          { from: 'c6', to: 'b5', tone: 'danger' },
          { from: 'e1', to: 'g1', tone: 'good' },
        ],
        squares: [
          { square: 'a4', tone: 'good' },
          { square: 'b5', tone: 'warn' },
          { square: 'c6', tone: 'accent' },
          { square: 'b7', tone: 'danger' },
          { square: 'f3', tone: 'accent' },
          { square: 'a8', tone: 'danger' },
          { square: 'e4', tone: 'good' },
        ],
      }),
    )
    expect(ok.ok).toBe(true)
    expect(ok.arrowsDrawn).toBe(5)
    expect(ok.squaresHighlighted).toBe(6)
    expect(directives).toHaveLength(1)
    expect(directives[0].type).toBe('marks')
    if (directives[0].type === 'marks') {
      expect(directives[0].arrows).toHaveLength(5)
      expect(directives[0].squares).toHaveLength(6)
    }
  })

  it('demonstrate_line verifies every move sequentially via chess.js and never emits illegal demos', async () => {
    const directives: BoardDirective[] = []
    const ctx = buildTutorContext({
      mode: 'explore',
      config: ITALIAN,
      tree: italianTree,
      notes: italianNotes,
      movesUci: BEFORE_BA4_UCIS,
    })
    const exec = createTutorToolExecutor({
      getContext: () => ctx,
      tree: italianTree,
      evals: italianEvals,
      notes: italianNotes,
      analysePosition: makeMockAnalyser(),
      onDirective: (d) => directives.push(d),
    })

    // Illegal 2nd move must reject and emit nothing
    const bad = JSON.parse(
      await exec.execute('demonstrate_line', {
        moves: ['Ba4', 'Qxh1'],
        caption: 'Invalid sequence',
      }),
    )
    expect(bad.ok).toBe(false)
    expect(bad.failedAtIndex).toBe(1)
    expect(bad.validPrefixSan).toEqual(['Ba4'])
    expect(directives).toHaveLength(0)

    // Legal demo emits verified FEN frames
    const good = JSON.parse(
      await exec.execute('demonstrate_line', {
        moves: ['Bd3', 'c5', 'Qxb7'],
        caption: 'Why Bd3 allows c5 hitting the queen',
      }),
    )
    expect(good.ok).toBe(true)
    expect(good.movesSan).toEqual(['Bd3', 'c5', 'Qxb7'])
    expect(directives).toHaveLength(1)
    expect(directives[0].type).toBe('demo')
    if (directives[0].type === 'demo') {
      expect(directives[0].moves).toHaveLength(3)
      expect(directives[0].moves[0].uci).toBe('b5d3')
      expect(directives[0].moves[1].uci).toBe('c6c5')
    }
  })

  it('navigate_practice validates chapter membership, resolves redacted nodeIds, and emits canonical nodeIds', async () => {
    const directives: BoardDirective[] = []
    const progress = emptyProgress()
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
      movesUci: BEFORE_BA4_UCIS,
      activeNodeId: BB7_LEAF,
      answerHidden: true,
      chapterTree,
    })
    const exec = createTutorToolExecutor({
      getContext: () => ctx,
      tree: italianTree,
      evals: italianEvals,
      notes: italianNotes,
      analysePosition: makeMockAnalyser(),
      getChapterTree: () => chapterTree,
      onDirective: (d) => directives.push(d),
    })

    // Reject jumping directly to an internal branch node
    const badJump = JSON.parse(
      await exec.execute('navigate_practice', { action: 'jump_line', nodeId: BXC6_BRANCH }),
    )
    expect(badJump.ok).toBe(false)

    // Scope to branch succeeds
    const scoped = JSON.parse(
      await exec.execute('navigate_practice', { action: 'scope_branch', nodeId: BXC6_BRANCH }),
    )
    expect(scoped.ok).toBe(true)

    // Jump using a redacted nodeId resolves to canonical TreeNode.id in the directive!
    const redactedRb8 = redactTreeNodeId(BAND, RB8_LEAF)
    const jumped = JSON.parse(
      await exec.execute('navigate_practice', { action: 'jump_line', nodeId: redactedRb8 }),
    )
    expect(jumped.ok).toBe(true)

    // Clear scope succeeds
    const cleared = JSON.parse(await exec.execute('navigate_practice', { action: 'clear_scope' }))
    expect(cleared.ok).toBe(true)

    expect(directives).toEqual([
      { type: 'navigate', action: 'scope_branch', nodeId: BXC6_BRANCH },
      { type: 'navigate', action: 'jump_line', nodeId: RB8_LEAF },
      { type: 'navigate', action: 'clear_scope' },
    ])
  })

  it('prevents spoiler leaks in get_chapter_overview, evaluate_move (1 ply earlier), and demonstrate_line when answerHidden=true', async () => {
    const directives: BoardDirective[] = []
    const friedLiverChainId = 'g8f6.f3g5.d7d5.e4d5.f6d5.g5f7.e8f7.d1f3'
    const nxd5NodeId = 'g8f6.f3g5.d7d5.e4d5.f6d5.g5f7'
    const nxd5Line = lineMoves(italianTree, BAND, nxd5NodeId)
    const beforeNxf7Ucis = nxd5Line.slice(0, -1).map((m) => m.uci)
    const onePlyEarlierFen = nxd5Line[nxd5Line.length - 3].fen // right before 5…Nxd5

    const chapterTree = buildChapterTree({
      tree: italianTree,
      chapter: TWO_KNIGHTS,
      progress: emptyProgress(),
      plan: [],
      activeLeafId: `${friedLiverChainId}.f7e6.b1c3`,
    })
    const hiddenCtx = buildTutorContext({
      mode: 'practice',
      config: ITALIAN,
      tree: italianTree,
      notes: italianNotes,
      evals: italianEvals,
      movesUci: beforeNxf7Ucis,
      activeNodeId: `${friedLiverChainId}.f7e6.b1c3`,
      answerHidden: true,
      expectedMoveUci: 'g5f7',
      chapterTree,
    })

    const exec = createTutorToolExecutor({
      getContext: () => hiddenCtx,
      tree: italianTree,
      evals: italianEvals,
      notes: italianNotes,
      analysePosition: makeMockAnalyser({
        [hiddenCtx.position.fen]: {
          lines: [{ pvUci: ['g5f7', 'e8f7'], pvSan: ['Nxf7', 'Kxf7'], scoreCp: 85, depth: 13 }],
        },
      }),
      getChapterTree: () => chapterTree,
      onDirective: (d) => directives.push(d),
    })

    // 1. get_chapter_overview must NOT leak g5f7, 6…Kxf7, e8f7, or 7…Ke6
    const overviewRaw = await exec.execute('get_chapter_overview', {})
    expect(overviewRaw).not.toContain('g5f7')
    expect(overviewRaw).not.toContain('Kxf7')
    expect(overviewRaw).not.toContain('e8f7')
    expect(overviewRaw).not.toContain('Ke6')
    expect(overviewRaw).not.toContain('d1f3')

    // 2. evaluate_move on 1 ply earlier (5…Nxd5 landing on hiddenCtx.position.fen) must guard bestCounterLine & repertoire!
    const evalEarlierRaw = await exec.execute('evaluate_move', {
      fen: onePlyEarlierFen,
      move: 'Nxd5',
    })
    expect(evalEarlierRaw).not.toContain('Nxf7')
    expect(evalEarlierRaw).not.toContain('g5f7')
    const evalEarlier = JSON.parse(evalEarlierRaw)
    expect(evalEarlier.ok).toBe(true)
    expect(evalEarlier.counterLineGuarded).toBe(true)
    expect(evalEarlier.bestCounterLineSan).toEqual([])
    expect(evalEarlier.repertoireGuarded).toBe(true)

    // 3. demonstrate_line must block playing hidden 6.Nxf7 (from current FEN OR starting 1 ply earlier)
    const blockedDirect = JSON.parse(
      await exec.execute('demonstrate_line', { moves: ['Nxf7', 'Kxf7'], caption: 'Spoiler' }),
    )
    expect(blockedDirect.ok).toBe(false)

    const blockedEarlier = JSON.parse(
      await exec.execute('demonstrate_line', {
        startFen: onePlyEarlierFen,
        moves: ['Nxd5', 'Nxf7', 'Kxf7'],
        caption: 'Spoiler from 1 ply back',
      }),
    )
    expect(blockedEarlier.ok).toBe(false)
    expect(directives).toHaveLength(0)

    // Non-spoiler alternative candidate demo (e.g. 6.d4) still succeeds!
    const allowedAlt = JSON.parse(
      await exec.execute('demonstrate_line', { moves: ['d4'], caption: 'Alternative center push' }),
    )
    expect(allowedAlt.ok).toBe(true)
    expect(directives).toHaveLength(1)
  })

  it('distinguishes uppercase Bishop B from lowercase b-pawn in SAN and rejects uppercase UCI like B5a6', async () => {
    // White pawn on b4 can legally capture c5 (bxc5), and b5 pawn can capture a6 (bxa6 = UCI b5a6).
    // White Bishop on h1 (light square) cannot reach dark square c5 (Bxc5 illegal) nor a6 (B5a6 illegal).
    const testFen = '4k3/8/p7/1Pp5/1P6/8/8/4K2B w - - 0 1'
    const ctx = buildTutorContext({
      mode: 'explore',
      config: ITALIAN,
      tree: italianTree,
      notes: italianNotes,
      movesUci: [],
    })
    const exec = createTutorToolExecutor({
      getContext: () => ctx,
      tree: italianTree,
      evals: italianEvals,
      notes: italianNotes,
      analysePosition: makeMockAnalyser(),
    })

    // Illegal Bishop capture Bxc5 must NOT silently fold into legal pawn capture bxc5!
    const illegalBishop = JSON.parse(
      await exec.execute('evaluate_move', { fen: testFen, move: 'Bxc5' }),
    )
    expect(illegalBishop.ok).toBe(false)

    // Uppercase "B5a6" must NOT match UCI "b5a6" to play the b5 pawn capture!
    const illegalRankBishop = JSON.parse(
      await exec.execute('evaluate_move', { fen: testFen, move: 'B5a6' }),
    )
    expect(illegalRankBishop.ok).toBe(false)

    // True lowercase pawn capture "bxc5" and true lowercase UCI "b5a6" both work cleanly!
    const legalPawnSan = JSON.parse(
      await exec.execute('evaluate_move', { fen: testFen, move: 'bxc5' }),
    )
    expect(legalPawnSan.ok).toBe(true)
    expect(legalPawnSan.moveUci).toBe('b4c5')

    const legalPawnUci = JSON.parse(
      await exec.execute('evaluate_move', { fen: testFen, move: 'b5a6' }),
    )
    expect(legalPawnUci.ok).toBe(true)
    expect(legalPawnUci.moveSan).toBe('bxa6')
  })

  it('teach_on_board validates sequential moves, rewinds on resetToStart, validates/caps marks, and emits whiteboard directive', async () => {
    const directives: BoardDirective[] = []
    const ctx = buildTutorContext({
      mode: 'explore',
      config: ITALIAN,
      tree: italianTree,
      notes: italianNotes,
      movesUci: BEFORE_BA4_UCIS,
    })
    const exec = createTutorToolExecutor({
      getContext: () => ctx,
      tree: italianTree,
      evals: italianEvals,
      notes: italianNotes,
      analysePosition: makeMockAnalyser(),
      onDirective: (d) => directives.push(d),
    })

    // 1. Rejects empty beats, invalid arrow coords, and illegal moves without emitting directives
    expect(JSON.parse(await exec.execute('teach_on_board', { beats: [] })).ok).toBe(false)
    expect(
      JSON.parse(
        await exec.execute('teach_on_board', {
          beats: [{ say: 'Bad arrow', arrows: [{ from: 'z9', to: 'a4' }] }],
        }),
      ).ok,
    ).toBe(false)
    const illegalBeat = JSON.parse(
      await exec.execute('teach_on_board', {
        beats: [
          { say: 'First move is legal.', moves: ['Bd3'] },
          { say: 'Second move is illegal.', moves: ['Qxh1'] },
        ],
      }),
    )
    expect(illegalBeat.ok).toBe(false)
    expect(illegalBeat.failedAtBeat).toBe(1)
    expect(illegalBeat.failedAtMoveIndex).toBe(0)
    expect(directives).toHaveLength(0)

    // 2. Sequential beats + resetToStart rewinds board cleanly to compare Bd3 vs Ba4 side-by-side!
    const out = JSON.parse(
      await exec.execute('teach_on_board', {
        beats: [
          {
            say: 'Watch what happens if White retreats the bishop to d3.',
            moves: ['Bd3', 'c5'],
            arrows: [{ from: 'b5', to: 'd3', tone: 'warn' }],
            squares: [{ square: 'c5', tone: 'danger' }],
          },
          {
            say: 'Now Black’s bishop on b7 hits your queen right away.',
            arrows: [
              { from: 'b7', to: 'f3', tone: 'danger' },
              { from: 'c5', to: 'c4', tone: 'warn' },
              { from: 'a5', to: 'c4', tone: 'warn' },
              { from: 'd8', to: 'c7', tone: 'accent' },
              { from: 'f8', to: 'd6', tone: 'accent' },
              { from: 'e8', to: 'g8', tone: 'good' }, // 6th arrow -> capped at 5
            ],
            squares: [{ square: 'f3', tone: 'danger' }],
          },
          {
            say: 'Back at the fork, bishop to a4 keeps the pin on c6.',
            resetToStart: true,
            moves: ['Ba4'],
            arrows: [{ from: 'b5', to: 'a4', tone: 'good' }],
            squares: [{ square: 'c6', tone: 'accent' }],
          },
        ],
      }),
    )

    expect(out.ok).toBe(true)
    expect(out.beatCount).toBe(3)
    expect(out.alreadyNarrated).toBe(true)
    expect(out.summary).toContain('Beat 1:')
    expect(out.truncatedToLimits).toEqual({ maxArrows: 5, maxSquares: 6 })
    expect(directives).toHaveLength(1)
    expect(directives[0].type).toBe('whiteboard')
    if (directives[0].type === 'whiteboard') {
      expect(directives[0].startFen).toBe(ctx.position.fen)
      expect(directives[0].beats).toHaveLength(3)
      // Beat 1 starts at ctx.position.fen and plays Bd3, c5
      expect(directives[0].beats[0].startFen).toBe(ctx.position.fen)
      expect(directives[0].beats[0].moves.map((m) => m.san)).toEqual(['Bd3', 'c5'])
      // Beat 2 continues from after Bd3, c5 and caps arrows at 5
      expect(directives[0].beats[1].startFen).toBe(directives[0].beats[0].moves[1].fen)
      expect(directives[0].beats[1].arrows).toHaveLength(5)
      // Beat 3 resets back to startFen and plays Ba4 cleanly!
      expect(directives[0].beats[2].resetToStart).toBe(true)
      expect(directives[0].beats[2].startFen).toBe(ctx.position.fen)
      expect(directives[0].beats[2].moves.map((m) => m.san)).toEqual(['Ba4'])
    }
  })

  it('teach_on_board enforces strict anti-spoiler guard when answerHidden=true (direct, 1 ply earlier, and after resetToStart)', async () => {
    const directives: BoardDirective[] = []
    const nxd5NodeId = 'g8f6.f3g5.d7d5.e4d5.f6d5.g5f7'
    const nxd5Line = lineMoves(italianTree, BAND, nxd5NodeId)
    const beforeNxf7Ucis = nxd5Line.slice(0, -1).map((m) => m.uci)
    const onePlyEarlierFen = nxd5Line[nxd5Line.length - 3].fen

    const hiddenCtx = buildTutorContext({
      mode: 'practice',
      config: ITALIAN,
      tree: italianTree,
      notes: italianNotes,
      evals: italianEvals,
      movesUci: beforeNxf7Ucis,
      activeNodeId: `${nxd5NodeId}.e8f7.d1f3.f7e6.b1c3`,
      answerHidden: true,
      expectedMoveUci: 'g5f7',
    })

    const exec = createTutorToolExecutor({
      getContext: () => hiddenCtx,
      tree: italianTree,
      evals: italianEvals,
      notes: italianNotes,
      analysePosition: makeMockAnalyser(),
      onDirective: (d) => directives.push(d),
    })

    // 1. Direct hidden answer in beat 1 -> blocked
    const directSpoiler = JSON.parse(
      await exec.execute('teach_on_board', {
        beats: [{ say: 'Sacrifice on f7!', moves: ['Nxf7', 'Kxf7'] }],
      }),
    )
    expect(directSpoiler.ok).toBe(false)

    // 2. Hidden answer reached after resetToStart in beat 2 -> blocked
    const resetSpoiler = JSON.parse(
      await exec.execute('teach_on_board', {
        beats: [
          { say: 'If you push d4 instead.', moves: ['d4'] },
          { say: 'Whereas back at the fork...', resetToStart: true, moves: ['Nxf7'] },
        ],
      }),
    )
    expect(resetSpoiler.ok).toBe(false)
    expect(resetSpoiler.failedAtBeat).toBe(1)

    // 3. Hidden answer reached starting 1 ply earlier -> blocked
    const earlierSpoiler = JSON.parse(
      await exec.execute('teach_on_board', {
        startFen: onePlyEarlierFen,
        beats: [{ say: 'After knight takes d5...', moves: ['Nxd5', 'Nxf7'] }],
      }),
    )
    expect(earlierSpoiler.ok).toBe(false)
    expect(directives).toHaveLength(0)

    // 4. Non-spoiler alternative line still works cleanly!
    const safeAlt = JSON.parse(
      await exec.execute('teach_on_board', {
        beats: [
          {
            say: 'Look at the weak f7 square while d4 fights for the center.',
            moves: ['d4'],
            squares: [{ square: 'f7', tone: 'danger' }],
          },
        ],
      }),
    )
    expect(safeAlt.ok).toBe(true)
    expect(directives).toHaveLength(1)
  })

  it('blocks hidden answer arrows in draw_board_marks & teach_on_board and blocks hidden SAN/spoken moves in beat.say', async () => {
    const directives: BoardDirective[] = []
    const nxd5NodeId = 'g8f6.f3g5.d7d5.e4d5.f6d5.g5f7'
    const nxd5Line = lineMoves(italianTree, BAND, nxd5NodeId)
    const beforeNxf7Ucis = nxd5Line.slice(0, -1).map((m) => m.uci)

    const hiddenNxf7Ctx = buildTutorContext({
      mode: 'practice',
      config: ITALIAN,
      tree: italianTree,
      notes: italianNotes,
      evals: italianEvals,
      movesUci: beforeNxf7Ucis,
      activeNodeId: `${nxd5NodeId}.e8f7.d1f3.f7e6.b1c3`,
      answerHidden: true,
      expectedMoveUci: 'g5f7',
    })

    const execNxf7 = createTutorToolExecutor({
      getContext: () => hiddenNxf7Ctx,
      tree: italianTree,
      evals: italianEvals,
      notes: italianNotes,
      analysePosition: makeMockAnalyser(),
      onDirective: (d) => directives.push(d),
    })

    // 1. draw_board_marks blocks exact hidden answer arrow g5 -> f7
    expect(
      JSON.parse(
        await execNxf7.execute('draw_board_marks', {
          arrows: [{ from: 'g5', to: 'f7', tone: 'good' }],
        }),
      ).ok,
    ).toBe(false)

    // 2. teach_on_board blocks exact hidden answer arrow on hidden position (directly and after resetToStart)
    expect(
      JSON.parse(
        await execNxf7.execute('teach_on_board', {
          beats: [{ say: 'Look at this diagonal.', arrows: [{ from: 'g5', to: 'f7', tone: 'good' }] }],
        }),
      ).ok,
    ).toBe(false)
    expect(
      JSON.parse(
        await execNxf7.execute('teach_on_board', {
          beats: [
            { say: 'Consider pushing d4 first.', moves: ['d4'] },
            { say: 'Back at the fork, watch this.', resetToStart: true, arrows: [{ from: 'g5', to: 'f7' }] },
          ],
        }),
      ).ok,
    ).toBe(false)

    // 3. teach_on_board blocks naming the hidden move in beat.say by SAN, UCI, or spoken forms
    for (const spoilerSay of [
      'Try Nxf7 to rip open the king.',
      'Play g5f7 right away.',
      'Look for knight takes f7 here.',
      'Send the knight to f7 with a fork.',
      'Play knight on g5 to f7.',
    ]) {
      const res = JSON.parse(await execNxf7.execute('teach_on_board', { beats: [{ say: spoilerSay }] }))
      expect(res.ok, `expected spoiler blocked for "${spoilerSay}"`).toBe(false)
    }
    expect(directives).toHaveLength(0)

    // 4. Strategic mentions of f7 and non-answer arrows (e.g. c4 -> f7 bishop pressure) remain allowed!
    expect(
      JSON.parse(
        await execNxf7.execute('draw_board_marks', {
          arrows: [{ from: 'c4', to: 'f7', tone: 'accent' }],
          squares: [{ square: 'f7', tone: 'danger' }],
        }),
      ).ok,
    ).toBe(true)
    expect(
      JSON.parse(
        await execNxf7.execute('teach_on_board', {
          beats: [
            {
              say: 'Your knight on g5 and bishop on c4 both put pressure on the weak f7 square.',
              arrows: [{ from: 'c4', to: 'f7', tone: 'accent' }],
              squares: [{ square: 'f7', tone: 'danger' }],
            },
          ],
        }),
      ).ok,
    ).toBe(true)

    // 5. Bishop move (Ba4) and Castling (O-O) spoken/SAN spoilers are also blocked when answerHidden=true
    const hiddenBa4Ctx = buildTutorContext({
      mode: 'practice',
      config: ITALIAN,
      tree: italianTree,
      notes: italianNotes,
      evals: italianEvals,
      movesUci: BEFORE_BA4_UCIS,
      activeNodeId: BB7_LEAF,
      answerHidden: true,
      expectedMoveUci: 'b5a4',
    })
    const execBa4 = createTutorToolExecutor({
      getContext: () => hiddenBa4Ctx,
      tree: italianTree,
      evals: italianEvals,
      notes: italianNotes,
      analysePosition: makeMockAnalyser(),
    })
    expect(
      JSON.parse(await execBa4.execute('teach_on_board', { beats: [{ say: 'Retreat with Ba4.' }] })).ok,
    ).toBe(false)
    expect(
      JSON.parse(await execBa4.execute('teach_on_board', { beats: [{ say: 'Play bishop to a4 here.' }] })).ok,
    ).toBe(false)
    expect(
      JSON.parse(await execBa4.execute('draw_board_marks', { arrows: [{ from: 'b5', to: 'a4' }] })).ok,
    ).toBe(false)

    // Find a real O-O repertoire move in italianTree to test castling spoken/SAN spoiler blocking
    const castleNode = Object.values(BAND.nodes).find((n) => n.learnerMove?.san === 'O-O')
    expect(castleNode).toBeDefined()
    if (castleNode) {
      const castleLine = lineMoves(italianTree, BAND, castleNode.id)
      const beforeCastleUcis = castleLine.slice(0, -1).map((m) => m.uci)
      const hiddenCastleCtx = buildTutorContext({
        mode: 'practice',
        config: ITALIAN,
        tree: italianTree,
        notes: italianNotes,
        evals: italianEvals,
        movesUci: beforeCastleUcis,
        activeNodeId: castleNode.id,
        answerHidden: true,
        expectedMoveUci: castleNode.learnerMove!.uci,
      })
      const execCastle = createTutorToolExecutor({
        getContext: () => hiddenCastleCtx,
        tree: italianTree,
        evals: italianEvals,
        notes: italianNotes,
        analysePosition: makeMockAnalyser(),
      })
      expect(
        JSON.parse(await execCastle.execute('teach_on_board', { beats: [{ say: 'Just play O-O now.' }] })).ok,
      ).toBe(false)
      expect(
        JSON.parse(await execCastle.execute('teach_on_board', { beats: [{ say: 'White castles kingside here.' }] }))
          .ok,
      ).toBe(false)
      expect(
        JSON.parse(
          await execCastle.execute('draw_board_marks', {
            arrows: [{ from: castleNode.learnerMove!.uci.slice(0, 2), to: castleNode.learnerMove!.uci.slice(2, 4) }],
          }),
        ).ok,
      ).toBe(false)
      // Non-spoiler king safety idea remains allowed!
      expect(
        JSON.parse(
          await execCastle.execute('teach_on_board', {
            beats: [{ say: 'Think about getting your king out of the center safely.' }],
          }),
        ).ok,
      ).toBe(true)
    }
  })
})
