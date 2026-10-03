import { Position } from '@xyflow/react'
import type { Edge, Node } from '@xyflow/react'
import type { BandTree, TreeNode } from './tree/types'

export const NODE_WIDTH = 168
export const NODE_HEIGHT = 216
export const RANK_GAP = 80 // horizontal gap between depths
export const SLOT_GAP = 24 // vertical gap between leaf slots

export type PositionNodeData = { treeNode: TreeNode }
export type PositionFlowNode = Node<PositionNodeData, 'position'>

/**
 * Tidy tree: x by depth; leaves take consecutive slots in DFS order; each parent sits midway
 * between its first and last child. Nodes come back in DFS (pre-)order, root first.
 */
export function layoutBand(band: BandTree): { nodes: PositionFlowNode[]; edges: Edge[] } {
  const nodes: PositionFlowNode[] = []
  const edges: Edge[] = []
  let nextSlot = 0

  const visit = (id: string): number => {
    const treeNode = band.nodes[id]
    const flowNode: PositionFlowNode = {
      id,
      type: 'position',
      position: { x: treeNode.depth * (NODE_WIDTH + RANK_GAP), y: 0 },
      data: { treeNode },
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
    }
    nodes.push(flowNode)

    if (treeNode.children.length === 0) {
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
