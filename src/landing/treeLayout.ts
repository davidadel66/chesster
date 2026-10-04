import type { Branch } from '../tree/stats'

/**
 * The landing §01 diagram (design-v2 §8.7, inventory §2.2): the trunk's end on a root card, one horizontal card
 * per reply, and a column of pills for the replies after each answer. Fixed geometry on an 880×560 canvas,
 * laid out for the Italian at the default band.
 */
export interface LandingTreeNode {
  id: string
  kind: 'root' | 'card' | 'pill'
  branchIndex: number | null // the card's / pill's branch; null for the root
  childIndex: number | null // the pill's index among its branch's children; null otherwise
  x: number
  y: number
  w: number
  h: number
  hot: boolean // the most played reply (card 0) and its most played follow-up (its first pill)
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
  nodes: LandingTreeNode[]
  edges: LandingTreeEdge[]
}

export const TREE_W = 880
export const TREE_H = 560
export const ROOT_BOX = { x: 0, y: 164, w: 232, h: 232 } // padding 6 around a 220 board
export const CARD_BOX = { x: 320, w: 236, h: 92, pitch: 117 }
export const PILL_BOX = { x: 600, h: 24, pitch: 30, w: 120 }
const STROKE = { card: 1.5, cardHot: 2.5, pill: 1.2 }

/** A horizontal-tangent curve from (x1, y1) to (x2, y2); a straight line when they're level. */
function connector(x1: number, y1: number, x2: number, y2: number): string {
  if (y1 === y2) return `M${x1} ${y1} L${x2} ${y2}`
  const mx = (x1 + x2) / 2
  return `M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`
}

export function layoutLandingTree(branches: Branch[]): LandingTreeLayout {
  const root: LandingTreeNode = { id: 'root', kind: 'root', branchIndex: null, childIndex: null, ...ROOT_BOX, hot: false }
  const rootX = root.x + root.w
  const rootY = root.y + root.h / 2
  const nodes: LandingTreeNode[] = [root]
  const edges: LandingTreeEdge[] = []

  branches.forEach((b, i) => {
    const hot = i === 0
    const card: LandingTreeNode = {
      id: `card-${i}`,
      kind: 'card',
      branchIndex: i,
      childIndex: null,
      x: CARD_BOX.x,
      y: i * CARD_BOX.pitch,
      w: CARD_BOX.w,
      h: CARD_BOX.h,
      hot,
    }
    const cy = card.y + card.h / 2
    nodes.push(card)
    edges.push({ from: root.id, to: card.id, path: connector(rootX, rootY, card.x, cy), hot, strokeWidth: hot ? STROKE.cardHot : STROKE.card })

    const n = b.children.length
    b.children.forEach((_, j) => {
      const py = cy + (j - (n - 1) / 2) * PILL_BOX.pitch
      const pill: LandingTreeNode = {
        id: `pill-${i}-${j}`,
        kind: 'pill',
        branchIndex: i,
        childIndex: j,
        x: PILL_BOX.x,
        y: py - PILL_BOX.h / 2,
        w: PILL_BOX.w,
        h: PILL_BOX.h,
        hot: hot && j === 0,
      }
      nodes.push(pill)
      // Card → pill connectors stay grey, even into the hot pill (inventory §2.2).
      edges.push({ from: card.id, to: pill.id, path: connector(card.x + card.w, cy, pill.x, py), hot: false, strokeWidth: STROKE.pill })
    })
  })

  return { width: TREE_W, height: TREE_H, nodes, edges }
}
