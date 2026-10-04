import { Chess } from 'chess.js'
import type { OpeningBandStats } from '../tree/stats'
import { playUci } from '../tree/format'

export interface StageSize {
  width: number
  height: number
}

export interface LaidNode {
  key: string // 'root', the level-1 san, or `${parentSan}>${san}`
  level: 0 | 1 | 2
  x: number
  y: number
  w: number
  h: number
  boardSize: number | null // null for level-2 pills
  san: string | null
  share: number | null
  reply: string | null
  fen: string
  parentIndex: number | null // level 2: the parent's index in `branches`; null for the root and level 1
}

export interface LaidEdge {
  key: string
  from: string // parent node key
  to: string // child node key
  level: 1 | 2
  path: string
  width: number
  top: boolean // most popular at its level under its parent
}

export interface BranchLayout {
  nodes: LaidNode[]
  edges: LaidEdge[]
  scale: number
  root: LaidNode
}

// Natural sizes (before scaling), spec §4.4.
const ROOT_BOARD = 220
const ROOT_W = 220
const ROOT_H = 244 // board + 24px label row
const L1_BOARD = 120
const L1_W = 148
const L1_H = 190 // 8 padding + 22 label + 120 board + 20 reply + 12 padding, reply or not
const PILL_W = 132
const PILL_H = 26
const L1_X = ROOT_W + 120
const L2_X = L1_X + L1_W + 90
const SUBTREE_GAP = 14
const PILL_GAP = 6
const MARGIN = 20

const pillsHeight = (k: number) => (k === 0 ? 0 : k * PILL_H + (k - 1) * PILL_GAP)
const fmt = (n: number) => String(Math.round(n * 100) / 100)

function fenAfter(fen: string, sans: string[]): string {
  const chess = new Chess(fen)
  for (const san of sans) chess.move(san)
  return chess.fen()
}

/**
 * Tidy two-level tree: root | level-1 cards | level-2 pills, laid out at natural size, then scaled
 * uniformly (≤ 1) and centred in the stage. Natural width/height are the bounding box of every
 * node, the root included (a single branch is 244 tall: the root box is taller than its card).
 */
export function layoutBranches(input: {
  trunk: string[]
  branches: OpeningBandStats['branches']
  stage: StageSize
}): BranchLayout {
  const { trunk, branches, stage } = input
  const trunkChess = new Chess()
  for (const uci of trunk) playUci(trunkChess, uci)
  const rootFen = trunkChess.fen()

  // Natural layout: level-1 subtrees stack from y = 0; each card is centred in its span, its pills on it.
  const cards: LaidNode[] = []
  const pillsOf: LaidNode[][] = [] // pillsOf[i] = the pills of branches[i]
  let cursor = 0
  branches.forEach((b, i) => {
    const span = Math.max(L1_H, pillsHeight(b.children.length))
    const y = cursor + (span - L1_H) / 2
    const fen = fenAfter(rootFen, b.reply === null ? [b.san] : [b.san, b.reply])
    cards.push({ key: b.san, level: 1, x: L1_X, y, w: L1_W, h: L1_H, boardSize: L1_BOARD, san: b.san, share: b.share, reply: b.reply, fen, parentIndex: null })
    const pillsTop = y + L1_H / 2 - pillsHeight(b.children.length) / 2
    pillsOf.push(
      b.children.map((c, j) => ({
        key: `${b.san}>${c.san}`,
        level: 2,
        x: L2_X,
        y: pillsTop + j * (PILL_H + PILL_GAP),
        w: PILL_W,
        h: PILL_H,
        boardSize: null,
        san: c.san,
        share: c.share,
        reply: null,
        fen: fenAfter(fen, [c.san]),
        parentIndex: i,
      })),
    )
    cursor += span + SUBTREE_GAP
  })
  const stackHeight = branches.length === 0 ? 0 : cursor - SUBTREE_GAP
  const root: LaidNode = {
    key: 'root',
    level: 0,
    x: 0,
    y: stackHeight / 2 - ROOT_H / 2, // the 244 box (board + label) is what's centred, not the board
    w: ROOT_W,
    h: ROOT_H,
    boardSize: ROOT_BOARD,
    san: null,
    share: null,
    reply: null,
    fen: rootFen,
    parentIndex: null,
  }
  const nodes = [root, ...cards, ...pillsOf.flat()]

  // Scale to fit, then centre the bounding box in the stage (the scale leaves ≥ MARGIN on each side).
  const minX = Math.min(...nodes.map((n) => n.x))
  const minY = Math.min(...nodes.map((n) => n.y))
  const naturalWidth = Math.max(...nodes.map((n) => n.x + n.w)) - minX
  const naturalHeight = Math.max(...nodes.map((n) => n.y + n.h)) - minY
  const scale = Math.min(1, (stage.width - 2 * MARGIN) / naturalWidth, (stage.height - 2 * MARGIN) / naturalHeight)
  const offsetX = (stage.width - naturalWidth * scale) / 2 - minX * scale
  const offsetY = (stage.height - naturalHeight * scale) / 2 - minY * scale
  for (const n of nodes) {
    n.x = offsetX + n.x * scale
    n.y = offsetY + n.y * scale
    n.w *= scale
    n.h *= scale
    if (n.boardSize !== null) n.boardSize *= scale
  }

  const edge = (from: LaidNode, to: LaidNode, top: boolean): LaidEdge => {
    const x1 = from.x + from.w
    const y1 = from.y + from.h / 2
    const x2 = to.x
    const y2 = to.y + to.h / 2
    const xm = (x1 + x2) / 2
    return {
      key: `${from.key}->${to.key}`,
      from: from.key,
      to: to.key,
      level: to.level as 1 | 2,
      path: `M ${fmt(x1)} ${fmt(y1)} C ${fmt(xm)} ${fmt(y1)}, ${fmt(xm)} ${fmt(y2)}, ${fmt(x2)} ${fmt(y2)}`,
      width: (1.5 + 6 * (to.share ?? 0)) * scale,
      top,
    }
  }
  // Branches are share-ordered, so the first child of each parent is its most popular.
  const edges: LaidEdge[] = [
    ...cards.map((card, i) => edge(root, card, i === 0)),
    ...pillsOf.flatMap((pills, i) => pills.map((pill, j) => edge(cards[i], pill, j === 0))),
  ]

  return { nodes, edges, scale, root }
}
