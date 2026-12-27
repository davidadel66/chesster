import { Chess, DEFAULT_POSITION } from 'chess.js'
import type { OpeningConfig, Side } from '../openings'
import { buildChapterTree } from '../practice/chapterTree'
import type { ChapterTreeData, ChapterTreeNode } from '../practice/chapterTree'
import { chapterForNode, chaptersOf, chapterStatus, currentChapter } from '../practice/chapters'
import { costOf, judgeTry, readCost } from '../practice/consequence'
import type { LineFork } from '../practice/fork'
import { givesAway } from '../practice/giveAway'
import { practiceName, positionName } from '../practice/names'
import { emptyProgress, moveState } from '../progress/progress'
import type { Progress } from '../progress/progress'
import { learnerMoveKey, moveKey, positionKey, yourMoveKeys } from '../tree/annotations'
import { bandLine, fenAfter, moveLabel, replayUcis, uciToSan } from '../tree/format'
import { oneTree } from '../tree/types'
import type { BandTree, EvalTable, NoteTable, OpeningTree, TreeNode } from '../tree/types'

export type TutorMode = 'practice' | 'explore'

export interface TutorOpeningContext {
  id: string
  name: string
  side: Side
  summary?: string
}

export interface TutorChapterContext {
  nodeId: string
  name: string
  move: string
  learned: number
  total: number
}

export interface TutorPositionContext {
  fen: string
  ply: number
  livePly: number
  viewingHistory: boolean
  movesSan: string[]
  movesUci: string[]
  turn: Side
  inCheck: boolean
  legalMovesSan: string[]
}

export interface TutorPlayedNote {
  ply: number
  move: string
  note: string
}

export interface TutorExpectedMove {
  san: string
  uci: string
  note: string | null
  cue: string | null
}

export interface TutorLastSlip {
  triedUci: string
  triedSan: string
  costCp?: number
  note?: string
}

export interface TutorForkContext {
  ply: number
  earlierMove: string
  nowMove: string
}

export interface TutorBranchAncestor {
  nodeId: string
  moveLabel: string
  name: string | null
}

export interface TutorSiblingContext {
  nodeId: string
  moveLabel: string
  name: string | null
  doneCount: number
  totalCount: number
  isActive: boolean
  replySan: string | null
  replyNote: string | null
}

export interface TutorRepertoireContext {
  /** Critical anti-spoiler flag: true during Practice when the learner has not answered/revealed the move yet. */
  answerHidden: boolean
  lineName: string | null
  /** Notes from `notes.json` for already-played moves only (filtered against spoilers when `answerHidden`). */
  playedNotes: TutorPlayedNote[]
  /** Note on the current position's last move; always null when `answerHidden === true`. */
  atPositionNote: string | null
  /** Expected repertoire move; ALWAYS null when `answerHidden === true` so the LLM cannot accidentally leak it. */
  expectedMove: TutorExpectedMove | null
  /** Non-spoiler idea cue (e.g. "Bishop: pin the knight"), safe to expose even when `answerHidden === true`. */
  hintCue: string | null
  lastSlip: TutorLastSlip | null
  fork: TutorForkContext | null
  branchAncestry: TutorBranchAncestor[]
  siblings: TutorSiblingContext[]
}

export interface TutorRecentSlip {
  key: string
  san?: string
  slips: number
}

/** Pure, serializable, deterministic snapshot handed to the Voice Chess Coach on every turn. */
export interface TutorContext {
  mode: TutorMode
  opening: TutorOpeningContext
  chapter: TutorChapterContext | null
  position: TutorPositionContext
  repertoire: TutorRepertoireContext
  recentSlips: TutorRecentSlip[]
}

export interface BuildTutorContextArgs {
  mode: TutorMode
  config: OpeningConfig
  tree: OpeningTree
  notes: NoteTable
  evals?: EvalTable
  progress?: Progress
  /** Standard UCI moves played so far from the initial position (up to `livePly`). */
  movesUci: string[]
  /** Optional history cursor (`0..movesUci.length`); null/undefined means live (`movesUci.length`). */
  viewPly?: number | null
  /** Active leaf/branch node id in the tree (e.g. `drill.targetLeafId ?? drill.nodeId` in Practice, `selectedNodeId` in Explore). */
  activeNodeId?: string | null
  /**
   * Anti-spoiler flag: true in Practice when it's the learner's move and the answer has not been played/revealed.
   * Defaults to `false`.
   */
  answerHidden?: boolean
  /** Explicit expected learner move UCI at the current position (inferred from `tree` if omitted). */
  expectedMoveUci?: string | null
  /** Optional precomputed chapter summary (inferred from `tree` + `progress` if omitted). */
  chapter?: TutorChapterContext | null
  /** Optional precomputed chapter tree (built from `tree` + `progress` if omitted). */
  chapterTree?: ChapterTreeData | null
  /** Last legal wrong attempt at the current position in Practice. */
  lastSlip?: {
    triedUci: string
    triedSan?: string
    costCp?: number
    note?: string
  } | null
  /** Active fork against an earlier completed line in Practice. */
  fork?: LineFork | null
  /** Optional in-session slip counts keyed by `moveKey`. */
  sessionSlips?: Record<string, number>
  /** Timestamp (ms) for chapter status calculation; defaults to `Date.now()`. */
  now?: number
}

export interface TreeLocation {
  /** Whether the entire `movesUci` prefix stays inside the repertoire tree. */
  inTree: boolean
  /** Deepest reached `TreeNode.id` (null while still inside the trunk before root). */
  nodeId: string | null
  /** True when `nodeId`'s `learnerMove` has already been played (or at `'root'`). */
  afterLearnerMove: boolean
  /** Next repertoire learner move UCI at this exact position, if it is the learner's turn in-tree. */
  expectedLearnerUci: string | null
  /** Next repertoire learner move SAN at this exact position, if it is the learner's turn in-tree. */
  expectedLearnerSan: string | null
}

/**
 * Walks `tree` along `movesUci` to determine the exact tree node reached at the board's current ply,
 * whether that node's learner reply has already been played, and what the repertoire expects next (if any).
 */
export function resolveTreeLocation(tree: OpeningTree, movesUci: readonly string[]): TreeLocation {
  const band = oneTree(tree)
  const trunk = bandLine(tree, band)

  if (movesUci.length < trunk.length) {
    const matchesTrunk = movesUci.every((u, idx) => u === trunk[idx])
    if (!matchesTrunk) {
      return { inTree: false, nodeId: null, afterLearnerMove: false, expectedLearnerUci: null, expectedLearnerSan: null }
    }
    const turn: Side = movesUci.length % 2 === 0 ? 'white' : 'black'
    const nextUci = turn === tree.learner ? trunk[movesUci.length] : null
    const fen = movesUci.length === 0 ? DEFAULT_POSITION : replayUcis([...movesUci])[movesUci.length - 1].fen
    return {
      inTree: true,
      nodeId: null,
      afterLearnerMove: false,
      expectedLearnerUci: nextUci,
      expectedLearnerSan: nextUci ? safeUciToSan(fen, nextUci) : null,
    }
  }

  for (let i = 0; i < trunk.length; i++) {
    if (movesUci[i] !== trunk[i]) {
      return { inTree: false, nodeId: null, afterLearnerMove: false, expectedLearnerUci: null, expectedLearnerSan: null }
    }
  }

  let cur = band.nodes[band.rootId]
  let i = trunk.length
  let afterLearnerMove = true
  let inTree = true

  while (i < movesUci.length) {
    const uci = movesUci[i]
    const childId = cur.children.find((cid) => band.nodes[cid].opponentMove?.uci === uci)
    if (!childId) {
      inTree = false
      break
    }
    cur = band.nodes[childId]
    i++
    afterLearnerMove = false
    if (i < movesUci.length) {
      if (cur.learnerMove?.uci === movesUci[i]) {
        i++
        afterLearnerMove = true
      } else {
        inTree = false
        break
      }
    }
  }

  const expectedLearnerUci = inTree && !afterLearnerMove && cur.learnerMove ? cur.learnerMove.uci : null
  const expectedLearnerSan = inTree && !afterLearnerMove && cur.learnerMove ? cur.learnerMove.san : null
  return { inTree, nodeId: cur.id, afterLearnerMove, expectedLearnerUci, expectedLearnerSan }
}

function safeUciToSan(fen: string, uci: string): string | null {
  try {
    return uciToSan(fen, uci)
  } catch {
    return null
  }
}

function noteAt(notes: NoteTable, key: string): string | null {
  return Object.hasOwn(notes.notes, key) ? notes.notes[key] : null
}

function cueAt(notes: NoteTable, key: string): string | null {
  return notes.cues && Object.hasOwn(notes.cues, key) ? notes.cues[key] : null
}

function findChapterPath(root: ChapterTreeNode, targetNodeId: string): ChapterTreeNode[] | null {
  if (root.chainIds.includes(targetNodeId) || root.nodeId === targetNodeId) return [root]
  for (const child of root.children) {
    const sub = findChapterPath(child, targetNodeId)
    if (sub) return [root, ...sub]
  }
  return null
}

function resolveChapterTree(
  tree: OpeningTree,
  progress: Progress,
  provided: ChapterTreeData | null | undefined,
  locationNodeId: string | null,
  activeNodeId: string | null | undefined,
): ChapterTreeData | null {
  if (provided) return provided
  const candidateId = locationNodeId && locationNodeId !== 'root' ? locationNodeId : (activeNodeId ?? null)
  const chapterId =
    (candidateId ? chapterForNode(tree, candidateId) : null) ?? currentChapter(tree, progress)
  if (!chapterId) return null
  const chapter = chaptersOf(tree).find((c) => c.id === chapterId)
  if (!chapter) return null
  return buildChapterTree({
    tree,
    chapter,
    progress,
    plan: [],
    activeLeafId: candidateId,
  })
}

function resolveChapterContext(
  tree: OpeningTree,
  progress: Progress,
  provided: TutorChapterContext | null | undefined,
  chapterTree: ChapterTreeData | null,
  now: number,
): TutorChapterContext | null {
  if (provided) return provided
  if (!chapterTree) return null
  const statuses = chapterStatus(tree, progress, now)
  const match = statuses.find((s) => s.chapter.nodeId === chapterTree.chapter.nodeId)
  if (!match) {
    return {
      nodeId: chapterTree.chapter.nodeId,
      name: chapterTree.chapter.name,
      move: chapterTree.chapter.reply,
      learned: chapterTree.root.doneCount,
      total: chapterTree.root.totalCount,
    }
  }
  return {
    nodeId: match.chapter.nodeId,
    name: match.chapter.name,
    move: match.chapter.reply,
    learned: match.learned,
    total: match.total,
  }
}

function buildRecentSlips(
  tree: OpeningTree,
  band: BandTree,
  progress: Progress | undefined,
  sessionSlips: Record<string, number> | undefined,
  hiddenKey: string | null,
  hiddenPosKey: string | null,
): TutorRecentSlip[] {
  const counts = new Map<string, { slips: number; last: number }>()
  const openingKeys = new Set(
    progress?.openingIndex[tree.openingId]?.moves ?? yourMoveKeys(tree, band),
  )

  if (progress) {
    for (const key of openingKeys) {
      if (!Object.hasOwn(progress.moves, key)) continue
      const mem = progress.moves[key]
      if (mem.state === 'learning' && mem.clean === 0) {
        const prev = counts.get(key)
        counts.set(key, { slips: (prev?.slips ?? 0) + 1, last: Math.max(prev?.last ?? 0, mem.last) })
      }
    }

    for (const game of Object.values(progress.games)) {
      if (game.openingId !== tree.openingId || game.leftFirst !== 'you' || !game.atKey) continue
      // Match game trouble spot to a repertoire move key at that position.
      for (const key of openingKeys) {
        if (key.startsWith(`${game.atKey}|`)) {
          const prev = counts.get(key)
          counts.set(key, { slips: (prev?.slips ?? 0) + 1, last: Math.max(prev?.last ?? 0, game.playedAt) })
          break
        }
      }
    }
  }

  if (sessionSlips) {
    for (const [key, n] of Object.entries(sessionSlips)) {
      if (n <= 0) continue
      const prev = counts.get(key)
      counts.set(key, { slips: (prev?.slips ?? 0) + n, last: Number.MAX_SAFE_INTEGER })
    }
  }

  const out: Array<TutorRecentSlip & { last: number }> = []
  for (const [key, info] of counts.entries()) {
    if (hiddenKey !== null && key === hiddenKey) continue
    const sep = key.indexOf('|')
    if (sep === -1) continue
    const pos = key.slice(0, sep)
    const uci = key.slice(sep + 1)
    // Never expose the move at the currently hidden position.
    if (hiddenPosKey !== null && pos === hiddenPosKey) continue
    const san = safeUciToSan(`${pos} 0 1`, uci) ?? undefined
    out.push({ key, ...(san ? { san } : {}), slips: info.slips, last: info.last })
  }

  return out
    .sort((a, b) => b.slips - a.slips || b.last - a.last)
    .slice(0, 5)
    .map(({ key, san, slips }) => ({ key, ...(san !== undefined ? { san } : {}), slips }))
}

function buildLastSlip(
  rawSlip: BuildTutorContextArgs['lastSlip'],
  fen: string,
  expectedUci: string | null,
  side: Side,
  evals: EvalTable | undefined,
  answerHidden: boolean,
  hiddenAsked: { san: string; to: string } | null,
): TutorLastSlip | null {
  if (!rawSlip) return null
  const triedUci = rawSlip.triedUci
  const triedSan = rawSlip.triedSan ?? safeUciToSan(fen, triedUci) ?? triedUci
  let costCp = rawSlip.costCp
  let note = rawSlip.note

  if (evals && (costCp === undefined || note === undefined)) {
    try {
      if (expectedUci) {
        const judged = judgeTry(evals, fen, expectedUci, triedUci, side)
        if (note === undefined && judged) note = judged.text
        if (costCp === undefined) {
          const taughtKey = positionKey(fenAfter(fen, expectedUci))
          const triedKey = positionKey(fenAfter(fen, triedUci))
          const taughtEv = Object.hasOwn(evals.evals, taughtKey) ? evals.evals[taughtKey] : undefined
          const triedEv = Object.hasOwn(evals.evals, triedKey) ? evals.evals[triedKey] : undefined
          if (taughtEv && triedEv) {
            const c = costOf(taughtEv, triedEv, side)
            if (typeof c === 'number') costCp = c
          }
        }
      }
      if (costCp === undefined) {
        const fromCost = readCost(evals.costs, fen, triedUci)
        if (fromCost && fromCost.loss !== null) costCp = fromCost.loss
      }
    } catch {
      // Ignore if triedUci is not legal on the currently viewed history FEN.
    }
  }

  if (answerHidden && note && hiddenAsked && givesAway(note, hiddenAsked)) {
    note = undefined
  }

  return {
    triedUci,
    triedSan,
    ...(costCp !== undefined ? { costCp } : {}),
    ...(note !== undefined ? { note } : {}),
  }
}

/**
 * Redacts a `TreeNode.id` into an opponent-move-only path (`opp:<opp1>.<opp2>...`, or `'root'`)
 * so NO learner move UCI anywhere along the path (including collapsed multi-ply chains) can leak
 * when `answerHidden === true`.
 */
export function redactTreeNodeId(band: BandTree, nodeId: string): string {
  if (nodeId === band.rootId) return band.rootId
  if (!Object.hasOwn(band.nodes, nodeId)) return nodeId
  const oppUcis: string[] = []
  let cur: TreeNode | undefined = band.nodes[nodeId]
  while (cur && cur.parentId !== null) {
    if (cur.opponentMove) oppUcis.unshift(cur.opponentMove.uci)
    cur = band.nodes[cur.parentId]
  }
  return oppUcis.length === 0 ? band.rootId : `opp:${oppUcis.join('.')}`
}

/**
 * Resolves a canonical `TreeNode.id`, an opponent-only redacted id (`opp:...` from `redactTreeNodeId`),
 * or a legacy trailing-suffix-stripped prefix back to the canonical `TreeNode.id` in `band`; null if not found.
 */
export function resolveTreeNodeId(band: BandTree, idOrRedacted: string): string | null {
  if (Object.hasOwn(band.nodes, idOrRedacted)) return idOrRedacted
  if (idOrRedacted.startsWith('opp:')) {
    const rest = idOrRedacted.slice(4)
    if (!rest) return band.rootId
    const oppUcis = rest.split('.')
    let cur = band.nodes[band.rootId]
    for (const uci of oppUcis) {
      const nextId = cur.children.find((cid) => band.nodes[cid].opponentMove?.uci === uci)
      if (!nextId) return null
      cur = band.nodes[nextId]
    }
    return cur.id
  }
  const prefix = `${idOrRedacted}.`
  for (const [id, node] of Object.entries(band.nodes)) {
    if (node.learnerMove && id === `${prefix}${node.learnerMove.uci}`) return id
  }
  return null
}

function givesAwayAny(text: string, targets: readonly { san: string; to: string }[]): boolean {
  return targets.some((t) => givesAway(text, t))
}

/**
 * Builds a pure, deterministic, spoiler-safe `TutorContext` snapshot from current Chesster study state.
 *
 * Anti-spoiler guarantee: when `answerHidden === true`, the expected unplayed move's SAN/UCI/note are
 * completely omitted from `expectedMove`, `atPositionNote`, `playedNotes`, active/unlearned `siblings`,
 * collapsed chain `moveLabel`s, ALL `nodeId`s (`chapter`/`branchAncestry`/`siblings`), `lineName`,
 * and `recentSlips`; only the non-spoiler `hintCue` is included.
 */
export function buildTutorContext(args: BuildTutorContextArgs): TutorContext {
  const {
    mode,
    config,
    tree,
    notes,
    evals,
    movesUci: rawMovesUci,
    viewPly,
    activeNodeId,
    answerHidden: rawAnswerHidden = false,
    expectedMoveUci,
    lastSlip: rawLastSlip,
    fork: rawFork,
    sessionSlips,
    now = Date.now(),
  } = args

  const progress = args.progress ?? emptyProgress()
  const band = oneTree(tree)
  const livePly = rawMovesUci.length
  const ply = viewPly !== undefined && viewPly !== null ? Math.max(0, Math.min(livePly, viewPly)) : livePly
  const viewingHistory = ply < livePly
  const shownUcis = rawMovesUci.slice(0, ply)
  const shownMoves = replayUcis(shownUcis)
  const fen = ply === 0 ? DEFAULT_POSITION : shownMoves[ply - 1].fen
  const chess = new Chess(fen)
  const turn: Side = chess.turn() === 'w' ? 'white' : 'black'
  const answerHidden = mode === 'practice' && rawAnswerHidden

  const location = resolveTreeLocation(tree, shownUcis)

  // Also inspect live position when viewing history so an unanswered live move is guarded too.
  const liveMoves = viewingHistory ? replayUcis(rawMovesUci) : shownMoves
  const liveFen = livePly === 0 ? DEFAULT_POSITION : liveMoves[livePly - 1].fen
  const liveLocation = viewingHistory ? resolveTreeLocation(tree, rawMovesUci) : location
  const liveExpectedUci =
    expectedMoveUci !== undefined ? expectedMoveUci : liveLocation.expectedLearnerUci
  const liveExpectedSan = liveExpectedUci ? safeUciToSan(liveFen, liveExpectedUci) : null
  const liveExpectedKey = liveExpectedUci ? moveKey(liveFen, liveExpectedUci) : null

  // Determine the internal expected move at the shown position (used for anti-spoiler filtering & !answerHidden).
  const resolvedExpectedUci = !viewingHistory ? liveExpectedUci : location.expectedLearnerUci
  const resolvedExpectedSan = resolvedExpectedUci ? safeUciToSan(fen, resolvedExpectedUci) : null
  const resolvedExpectedKey = resolvedExpectedUci ? moveKey(fen, resolvedExpectedUci) : null
  const resolvedExpectedNote = resolvedExpectedKey ? noteAt(notes, resolvedExpectedKey) : null
  const resolvedExpectedCue = resolvedExpectedKey ? cueAt(notes, resolvedExpectedKey) : null

  const hiddenAskedList: Array<{ san: string; to: string }> = []
  if (answerHidden) {
    if (resolvedExpectedUci && resolvedExpectedSan) {
      hiddenAskedList.push({ san: resolvedExpectedSan, to: resolvedExpectedUci.slice(2, 4) })
    }
    if (
      liveExpectedUci &&
      liveExpectedSan &&
      (liveExpectedUci !== resolvedExpectedUci || liveExpectedSan !== resolvedExpectedSan)
    ) {
      hiddenAskedList.push({ san: liveExpectedSan, to: liveExpectedUci.slice(2, 4) })
    }
  }
  const hiddenAsked = hiddenAskedList[0] ?? null

  // Notes for already-played moves only (strictly filtered when answerHidden === true).
  const playedNotes: TutorPlayedNote[] = []
  for (let i = 0; i < shownMoves.length; i++) {
    const fenBefore = i === 0 ? DEFAULT_POSITION : shownMoves[i - 1].fen
    const key = moveKey(fenBefore, shownMoves[i].uci)
    const note = noteAt(notes, key)
    if (!note) continue
    if (answerHidden) {
      const mover: Side = i % 2 === 0 ? 'white' : 'black'
      // Keep the immediately preceding opponent reply's note shut while answering it.
      if (i === shownMoves.length - 1 && mover !== tree.learner) continue
      if (hiddenAskedList.length > 0 && givesAwayAny(note, hiddenAskedList)) continue
    }
    playedNotes.push({
      ply: i + 1,
      move: moveLabel(i, shownMoves[i].san),
      note,
    })
  }

  // Note on the position reached right now (only when !answerHidden).
  let atPositionNote: string | null = null
  if (!answerHidden && shownMoves.length > 0) {
    const lastIdx = shownMoves.length - 1
    const fenBeforeLast = lastIdx === 0 ? DEFAULT_POSITION : shownMoves[lastIdx - 1].fen
    atPositionNote = noteAt(notes, moveKey(fenBeforeLast, shownMoves[lastIdx].uci))
  }

  const expectedMove: TutorExpectedMove | null =
    !answerHidden && resolvedExpectedUci && resolvedExpectedSan
      ? {
          san: resolvedExpectedSan,
          uci: resolvedExpectedUci,
          note: resolvedExpectedNote,
          cue: resolvedExpectedCue,
        }
      : null

  const chapterTree = resolveChapterTree(tree, progress, args.chapterTree, location.nodeId, activeNodeId)
  const rawChapter = resolveChapterContext(tree, progress, args.chapter, chapterTree, now)
  const chapter: TutorChapterContext | null =
    rawChapter && answerHidden
      ? { ...rawChapter, nodeId: redactTreeNodeId(band, rawChapter.nodeId) }
      : rawChapter

  // Branch ancestry and sibling comparison context from ChapterTreeData.
  let branchAncestry: TutorBranchAncestor[] = []
  let siblings: TutorSiblingContext[] = []
  const targetForTree =
    location.nodeId && location.nodeId !== 'root'
      ? location.nodeId
      : !answerHidden && activeNodeId && activeNodeId !== 'root'
        ? activeNodeId
        : null

  if (chapterTree && targetForTree) {
    const path = findChapterPath(chapterTree.root, targetForTree)
    if (path && path.length > 0) {
      const currentCt = path[path.length - 1]
      const parentCt = path.length >= 2 ? path[path.length - 2] : null
      const activeChainIdx = location.nodeId ? currentCt.chainIds.indexOf(location.nodeId) : -1
      const truncateActiveChain =
        answerHidden &&
        location.nodeId !== null &&
        activeChainIdx >= 0 &&
        activeChainIdx < currentCt.chainIds.length - 1

      const safeNodeName = (rawName: string | null): string | null =>
        rawName && answerHidden && hiddenAskedList.length > 0 && givesAwayAny(rawName, hiddenAskedList)
          ? null
          : rawName

      branchAncestry = path.map((n, idx) => {
        const isLast = idx === path.length - 1
        const effectiveId = isLast && truncateActiveChain && location.nodeId ? location.nodeId : n.nodeId
        const effectiveLabel =
          isLast && truncateActiveChain
            ? n.moves.slice(0, activeChainIdx + 1).join(' · ')
            : n.moveLabel
        return {
          nodeId: answerHidden ? redactTreeNodeId(band, effectiveId) : effectiveId,
          moveLabel: effectiveLabel,
          name: safeNodeName(n.name),
        }
      })

      // If sitting at the end of a collapsed branch node (after learnerMove) that has children, show its diverging children;
      // otherwise show the sibling branches competing at the current node's fork (parent's children).
      const atForkPoint =
        location.nodeId === currentCt.nodeId && location.afterLearnerMove && currentCt.children.length > 0
      const siblingNodes = atForkPoint ? currentCt.children : parentCt ? parentCt.children : []

      siblings = siblingNodes.map((sib) => {
        const isActive = !atForkPoint && sib.nodeId === currentCt.nodeId
        const firstNode = band.nodes[sib.chainIds[0]]
        const rawReplySan = firstNode?.learnerMove?.san ?? null
        const replyKey = firstNode ? learnerMoveKey(band, firstNode) : null
        const rawReplyNote = replyKey ? noteAt(notes, replyKey) : null
        const alreadyLearned =
          (replyKey !== null && moveState(progress, replyKey) !== 'new') ||
          (sib.totalCount > 0 && sib.doneCount === sib.totalCount)

        let replySan: string | null = null
        let replyNote: string | null = null
        if (!answerHidden) {
          replySan = rawReplySan
          replyNote = rawReplyNote
        } else if (!isActive && alreadyLearned) {
          // Safe contrast with an already-learned non-active sibling, provided it never names the hidden answer.
          const sameAsHidden =
            rawReplySan !== null &&
            hiddenAskedList.some(
              (h) => rawReplySan.replace(/[+#]+$/, '') === h.san.replace(/[+#]+$/, ''),
            )
          if (!sameAsHidden) {
            replySan = rawReplySan
            replyNote =
              rawReplyNote && (hiddenAskedList.length === 0 || !givesAwayAny(rawReplyNote, hiddenAskedList))
                ? rawReplyNote
                : null
          }
        }

        const effectiveSibId =
          isActive && truncateActiveChain && location.nodeId ? location.nodeId : sib.nodeId
        const effectiveSibLabel =
          isActive && truncateActiveChain
            ? sib.moves.slice(0, activeChainIdx + 1).join(' · ')
            : sib.moveLabel
        const safeNodeId = answerHidden ? redactTreeNodeId(band, effectiveSibId) : effectiveSibId

        return {
          nodeId: safeNodeId,
          moveLabel: effectiveSibLabel,
          name: safeNodeName(sib.name),
          doneCount: sib.doneCount,
          totalCount: sib.totalCount,
          isActive,
          replySan,
          replyNote,
        }
      })
    }
  }

  // Line / variation name (guard against any ECO title naming the hidden move, and never peek ahead to activeNodeId when hidden).
  let lineName: string | null = null
  const nameNodeId =
    location.nodeId && location.nodeId !== 'root'
      ? location.nodeId
      : !answerHidden && activeNodeId && Object.hasOwn(band.nodes, activeNodeId) && activeNodeId !== 'root'
        ? activeNodeId
        : null
  if (nameNodeId) {
    const node = band.nodes[nameNodeId]
    if (node.children.length === 0) {
      lineName = practiceName(tree, nameNodeId)?.display ?? positionName(tree, nameNodeId).title
    } else {
      lineName = positionName(tree, nameNodeId).title
    }
    if (answerHidden && lineName && hiddenAskedList.length > 0 && givesAwayAny(lineName, hiddenAskedList)) {
      const parentId = node.parentId
      const fallback = parentId && parentId !== 'root' ? positionName(tree, parentId).title : chapter?.name ?? null
      lineName = fallback && !givesAwayAny(fallback, hiddenAskedList) ? fallback : null
    }
  }

  const lastSlip = buildLastSlip(rawLastSlip, fen, resolvedExpectedUci, tree.learner, evals, answerHidden, hiddenAsked)

  const fork: TutorForkContext | null = rawFork
    ? { ply: rawFork.ply, earlierMove: rawFork.earlier.label, nowMove: rawFork.now.label }
    : null

  const recentSlips = buildRecentSlips(
    tree,
    band,
    args.progress,
    sessionSlips,
    answerHidden ? (resolvedExpectedKey ?? liveExpectedKey) : null,
    answerHidden ? positionKey(viewingHistory ? liveFen : fen) : null,
  )

  return {
    mode,
    opening: {
      id: config.id,
      name: config.name,
      side: config.learner,
      summary: config.blurb,
    },
    chapter,
    position: {
      fen,
      ply,
      livePly,
      viewingHistory,
      movesSan: shownMoves.map((m) => m.san),
      movesUci: shownUcis,
      turn,
      inCheck: chess.inCheck(),
      legalMovesSan: chess.moves(),
    },
    repertoire: {
      answerHidden,
      lineName,
      playedNotes,
      atPositionNote,
      expectedMove,
      hintCue: resolvedExpectedCue,
      lastSlip,
      fork,
      branchAncestry,
      siblings,
    },
    recentSlips,
  }
}
