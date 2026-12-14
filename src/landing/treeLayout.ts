import type { Branch } from '../tree/stats'

/**
 * The landing §01 diagram (design-v2 §8.7, inventory §2.2; ui-ux 06): the trunk's end on a root board, one card per
 * reply (its mini board with its labels beside it, no box) and the replies after each answer as text labels on the
 * curves. The canvas is the drawing's own extent, so the tree centres in its band; `NARROW_TREE` is the phone
 * geometry (a small root, the trunk's line above the whole tree).
 */
export interface LandingTreeNode {
  id: string
  kind: 'root' | 'card' | 'reply'
  branchIndex: number | null // the card's / reply's branch; null for the root
  childIndex: number | null // the reply's index among its branch's children; null otherwise
  x: number
  y: number
  w: number
  h: number
  hot: boolean // the most played reply (card 0) and its most played follow-up (its first reply)
}

export interface LandingTreeEdge {
  from: string
  to: string
  path: string // SVG `d`, canvas px
  hot: boolean
  strokeWidth: number
}

export interface LandingTreeLayout {
  width: number
  height: number
  trunk: { x: number; y: number } // top-left of the trunk's line ("1.e4 e5 2.Nf3 Nc6 3.Bc4")
  nodes: LandingTreeNode[]
  edges: LandingTreeEdge[]
}

/** The sizes a layout is drawn at (canvas px). BranchTree's CSS sets the label sizes that fit them. */
export interface TreeGeometry {
  root: number // the root board's side
  rootGap: number // the root's right edge → the cards
  card: { board: number; gap: number; text: number } // a card: its board, a gap, then its labels (and share bar)
  cardPitch: number // at least this from one card's top to the next
  replyGap: number // a card's right edge → its replies
  reply: { w: number; h: number; pitch: number } // a reply label's box (an 8px lead, then its text), and the step between two of one card
  groupGap: number // at least this between two cards' reply groups (twice the gap inside one)
  trunk: 'root' | 'top' // the trunk's line: above the root board, or above the whole tree
}

/** The trunk's line: a 12px line and its gap to what is under it. */
export const TRUNK_LINE = 24

export const WIDE_TREE: TreeGeometry = {
  root: 220,
  rootGap: 88,
  card: { board: 76, gap: 12, text: 112 },
  cardPitch: 100,
  replyGap: 40,
  reply: { w: 104, h: 20, pitch: 26 },
  groupGap: 12,
  trunk: 'root',
}

/** Fits a 390px phone's 358px column (scaled by about 4%, so its 12px labels stay above 11px). */
export const NARROW_TREE: TreeGeometry = {
  root: 72,
  rootGap: 32,
  card: { board: 56, gap: 8, text: 88 },
  cardPitch: 80,
  replyGap: 24,
  reply: { w: 94, h: 16, pitch: 20 },
  groupGap: 12,
  trunk: 'top',
}

const STROKE = { card: 1.5, cardHot: 2.5, reply: 1.2 }

/** A horizontal-tangent curve from (x1, y1) to (x2, y2); a straight line when they're level. */
function connector(x1: number, y1: number, x2: number, y2: number): string {
  if (y1 === y2) return `M${x1} ${y1} L${x2} ${y2}`
  const mx = (x1 + x2) / 2
  return `M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`
}

export function layoutLandingTree(branches: Branch[], g: TreeGeometry = WIDE_TREE): LandingTreeLayout {
  const cardW = g.card.board + g.card.gap + g.card.text
  const cardH = g.card.board
  const cardX = g.root + g.rootGap
  const replyX = cardX + cardW + g.replyGap
  /** How tall a card's reply group is. */
  const span = (n: number) => (n === 0 ? 0 : (n - 1) * g.reply.pitch + g.reply.h)

  // Each card's middle: the pitch, or more when two neighbouring reply groups would come closer than groupGap.
  const mids: number[] = []
  for (const [i, b] of branches.entries()) {
    const apart = i === 0 ? 0 : (span(branches[i - 1].children.length) + span(b.children.length)) / 2 + g.groupGap
    mids.push(i === 0 ? cardH / 2 : mids[i - 1] + Math.max(g.cardPitch, apart))
  }

  const centre = branches.length > 0 ? (mids[0] + mids[mids.length - 1]) / 2 : g.root / 2
  const root: LandingTreeNode = { id: 'root', kind: 'root', branchIndex: null, childIndex: null, x: 0, y: centre - g.root / 2, w: g.root, h: g.root, hot: false }
  const nodes: LandingTreeNode[] = [root]
  const links: { from: LandingTreeNode; to: LandingTreeNode }[] = []

  branches.forEach((b, i) => {
    const cy = mids[i]
    const card: LandingTreeNode = { id: `card-${i}`, kind: 'card', branchIndex: i, childIndex: null, x: cardX, y: cy - cardH / 2, w: cardW, h: cardH, hot: i === 0 }
    nodes.push(card)
    links.push({ from: root, to: card })
    const n = b.children.length
    b.children.forEach((_, j) => {
      const ry = cy + (j - (n - 1) / 2) * g.reply.pitch
      const reply: LandingTreeNode = {
        id: `reply-${i}-${j}`,
        kind: 'reply',
        branchIndex: i,
        childIndex: j,
        x: replyX,
        y: ry - g.reply.h / 2,
        w: g.reply.w,
        h: g.reply.h,
        hot: i === 0 && j === 0,
      }
      nodes.push(reply)
      links.push({ from: card, to: reply })
    })
  })

  // The trunk's line, then everything moved down so the topmost thing sits at 0.
  const nodesTop = Math.min(...nodes.map((nd) => nd.y))
  const trunkY = g.trunk === 'root' ? root.y - TRUNK_LINE : nodesTop - TRUNK_LINE
  const top = Math.min(nodesTop, trunkY)
  for (const nd of nodes) nd.y -= top

  const mid = (nd: LandingTreeNode) => nd.y + nd.h / 2
  const edges = links.map(({ from, to }): LandingTreeEdge => {
    const toCard = to.kind === 'card'
    // Card → reply connectors stay grey, even into the hot reply (inventory §2.2).
    const hot = toCard && to.hot
    return {
      from: from.id,
      to: to.id,
      path: connector(from.x + from.w, mid(from), to.x, mid(to)),
      hot,
      strokeWidth: toCard ? (hot ? STROKE.cardHot : STROKE.card) : STROKE.reply,
    }
  })

  return {
    width: Math.max(...nodes.map((nd) => nd.x + nd.w)),
    height: Math.max(...nodes.map((nd) => nd.y + nd.h)),
    trunk: { x: 0, y: trunkY - top },
    nodes,
    edges,
  }
}
