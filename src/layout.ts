import { Position } from '@xyflow/react'
import type { Edge, Node } from '@xyflow/react'
import type { BandTree, TreeNode } from './tree/types'

export const NODE_WIDTH = 168
export const NODE_HEIGHT = 216
export const RANK_GAP = 80 // horizontal gap between depths
export const SLOT_GAP = 24 // vertical gap between leaf slots

export type PositionNodeData = { treeNode: TreeNode; expanded: boolean }
export type PositionFlowNode = Node<PositionNodeData, 'position'>

/**
 * Tidy tree over the visible nodes: x by depth; visible leaves (including collapsed internal nodes)
 * take consecutive slots in DFS order; each parent sits midway between its first and last child.
 * Nodes come back in DFS (pre-)order, root first.
 *
 * Visibility: with `expanded` omitted every node is visible. Otherwise the root is always visible and
 * any other node is visible iff its parent is visible and the parent's id is in `expanded`.
 */
export function layoutBand(
  band: BandTree,
  expanded?: ReadonlySet<string>,
): { nodes: PositionFlowNode[]; edges: Edge[] } {
  const nodes: PositionFlowNode[] = []
  const edges: Edge[] = []
  let nextSlot = 0

  const visit = (id: string): number => {
    const treeNode = band.nodes[id]
    const showChildren = treeNode.children.length > 0 && (expanded === undefined || expanded.has(id))
    const flowNode: PositionFlowNode = {
      id,
      type: 'position',
      position: { x: treeNode.depth * (NODE_WIDTH + RANK_GAP), y: 0 },
      data: { treeNode, expanded: showChildren },
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
    }
    nodes.push(flowNode)

    if (!showChildren) {
      flowNode.position.y = nextSlot++ * (NODE_HEIGHT + SLOT_GAP)
    } else {
      const childYs = treeNode.children.map((childId) => {
        const share = band.nodes[childId].opponentMove?.share ?? 0
        edges.push({
          id: `${id}->${childId}`,
          source: id,
          target: childId,
          type: 'smoothstep',
          data: { share },
          style: { strokeWidth: 1 + 5 * share },
        })
        return visit(childId)
      })
      flowNode.position.y = (childYs[0] + childYs[childYs.length - 1]) / 2
    }
    return flowNode.position.y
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
