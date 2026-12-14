import type { Edge } from '@xyflow/react'
import type { FocusLevel, PositionFlowNode } from './layout'
import type { BandTree } from './tree/types'

/**
 * The study tree focused on your line: `layout` (layoutBand's visible nodes and edges) with each node's
 * `data.focus` — 'path' from the root down to `selectedId` (inclusive), 'option' for its replies (children),
 * 'faded' for every other node — and `data.hovered` on the `hoveredId` node (the reply cell under the pointer).
 * An edge leads to its target, so it takes the target's level, as a `focus-<level>` class. The selected node's
 * React Flow wrapper gets `is-selected`.
 */
export function focusLayout(
  band: BandTree,
  layout: { nodes: PositionFlowNode[]; edges: Edge[] },
  selectedId: string,
  hoveredId: string | null,
): { nodes: PositionFlowNode[]; edges: Edge[] } {
  const path = new Set<string>()
  for (let id: string | null = selectedId; id !== null; id = band.nodes[id].parentId) path.add(id)
  const level = (id: string): FocusLevel =>
    path.has(id) ? 'path' : band.nodes[id].parentId === selectedId ? 'option' : 'faded'
  return {
    nodes: layout.nodes.map((node) => ({
      ...node,
      ...(node.id === selectedId && { className: 'is-selected' }),
      data: { ...node.data, focus: level(node.id), hovered: node.id === hoveredId },
    })),
    edges: layout.edges.map((edge) => ({ ...edge, className: `focus-${level(edge.target)}` })),
  }
}
