import { Position } from '@xyflow/react'
import type { Edge, Node } from '@xyflow/react'
import type { BandTree, TreeNode } from './tree/types'

export const NODE_WIDTH = 168
export const NODE_HEIGHT = 216
export const RANK_GAP = 80 // horizontal gap between depths
export const SLOT_GAP = 24 // vertical gap between leaf slots

/** Top-to-bottom cards (the study tree, design-v2): an 80px mini board, a label row and a reply row. */
export const TB_NODE_WIDTH = 96
export const TB_NODE_HEIGHT = 124
export const TB_RANK_GAP = 56 // vertical gap between depths
export const TB_SLOT_GAP = 12 // horizontal gap between leaf slots

/** 'LR': depth runs left→right (the original layout); 'TB': top→bottom, the axes swapped. */
export type LayoutDirection = 'LR' | 'TB'

/** How a tree card stands to the selected node (see `focusLayout` in treeFocus.ts). */
export type FocusLevel = 'path' | 'option' | 'faded'

export type PositionNodeData = {
  treeNode: TreeNode
  expanded: boolean
  focus?: FocusLevel // set by focusLayout
  hovered?: boolean // the reply chip under the pointer is this card's
}
export type PositionFlowNode = Node<PositionNodeData, 'position'>

/**
 * Tidy tree over the visible nodes. 'LR': x by depth; visible leaves (including collapsed internal nodes)
 * take consecutive y slots in DFS order; each parent sits midway between its first and last child.
 * 'TB' is the same with the axes swapped (y by depth, x slots) and its own card size, handles on the
 * top and bottom, and plain bezier edges. Nodes come back in DFS (pre-)order, root first.
 *
 * Visibility: with `expanded` omitted every node is visible. Otherwise the root is always visible and
 * any other node is visible iff its parent is visible and the parent's id is in `expanded`.
 */
export function layoutBand(
  band: BandTree,
  expanded?: ReadonlySet<string>,
  direction: LayoutDirection = 'LR',
): { nodes: PositionFlowNode[]; edges: Edge[] } {
  const tb = direction === 'TB'
  const width = tb ? TB_NODE_WIDTH : NODE_WIDTH
  const height = tb ? TB_NODE_HEIGHT : NODE_HEIGHT
  const rankPitch = tb ? TB_NODE_HEIGHT + TB_RANK_GAP : NODE_WIDTH + RANK_GAP // along the depth axis
  const slotPitch = tb ? TB_NODE_WIDTH + TB_SLOT_GAP : NODE_HEIGHT + SLOT_GAP // across it
  const nodes: PositionFlowNode[] = []
  const edges: Edge[] = []
  let nextSlot = 0

  /** Places `id` and its visible subtree; returns its coordinate across the depth axis. */
  const visit = (id: string): number => {
    const treeNode = band.nodes[id]
    const showChildren = treeNode.children.length > 0 && (expanded === undefined || expanded.has(id))
    const depthAt = treeNode.depth * rankPitch
    const flowNode: PositionFlowNode = {
      id,
      type: 'position',
      position: tb ? { x: 0, y: depthAt } : { x: depthAt, y: 0 },
      data: { treeNode, expanded: showChildren },
      width,
      height,
      sourcePosition: tb ? Position.Bottom : Position.Right,
      targetPosition: tb ? Position.Top : Position.Left,
    }
    nodes.push(flowNode)

    let across: number
    if (!showChildren) {
      across = nextSlot++ * slotPitch
    } else {
      const childAcross = treeNode.children.map((childId) => {
        const share = band.nodes[childId].opponentMove?.share ?? 0
        edges.push(
          tb
            ? { id: `${id}->${childId}`, source: id, target: childId, type: 'default', data: { share } }
            : {
                id: `${id}->${childId}`,
                source: id,
                target: childId,
                type: 'smoothstep',
                data: { share },
                style: { strokeWidth: 1 + 5 * share },
              },
        )
        return visit(childId)
      })
      across = (childAcross[0] + childAcross[childAcross.length - 1]) / 2
    }
    if (tb) flowNode.position.x = across
    else flowNode.position.y = across
    return across
  }

  visit(band.rootId)
  return { nodes, edges }
}

/** A new Set: `expanded` plus every ancestor of `nodeId` (its parent up to 'root'), so `nodeId` is visible. */
export function expandPath(band: BandTree, expanded: ReadonlySet<string>, nodeId: string): Set<string> {
  if (!Object.hasOwn(band.nodes, nodeId)) throw new Error(`Unknown node id: ${nodeId}`)
  const out = new Set(expanded)
  for (let p = band.nodes[nodeId].parentId; p !== null; p = band.nodes[p].parentId) out.add(p)
  return out
}

/** A new Set of every node id with at least one child. */
export function expandAll(band: BandTree): Set<string> {
  return new Set(
    Object.values(band.nodes)
      .filter((n) => n.children.length > 0)
      .map((n) => n.id),
  )
}
