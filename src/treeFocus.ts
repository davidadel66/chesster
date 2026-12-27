import type { Edge } from '@xyflow/react'
import type { FocusLevel, PositionFlowNode } from './layout'
import type { BandTree } from './tree/types'

interface LayoutGraph {
  nodes: PositionFlowNode[]
  edges: Edge[]
}

interface CachedFocus {
  band: BandTree
  selectedId: string
  nodes: PositionFlowNode[]
  edges: Edge[]
}

const focusCache = new WeakMap<LayoutGraph, CachedFocus>()

/**
 * The study tree focused on your line: `layout` (layoutBand's visible nodes and edges) with each node's
 * `data.focus` — 'path' from the root down to `selectedId` (inclusive), 'option' for its replies (children),
 * 'faded' for every other node — and `data.hovered` on the `hoveredId` node (the reply cell under the pointer).
 * An edge leads to its target, so it takes the target's level, as a `focus-<level>` class. The selected node's
 * React Flow wrapper gets `is-selected`. Unchanged nodes and edges keep their previous object references for the
 * same `layout`, so hovering a reply chip avoids rebuilding untouched cards or edges.
 */
export function focusLayout(
  band: BandTree,
  layout: LayoutGraph,
  selectedId: string,
  hoveredId: string | null,
): LayoutGraph {
  const prev = focusCache.get(layout)
  const reuse = prev !== undefined && prev.band === band ? prev : undefined
  const path = new Set<string>()
  for (let id: string | null = selectedId; id !== null; id = band.nodes[id].parentId) path.add(id)
  const level = (id: string): FocusLevel =>
    path.has(id) ? 'path' : band.nodes[id].parentId === selectedId ? 'option' : 'faded'

  const nodes = layout.nodes.map((node, i) => {
    const focus = level(node.id)
    const hovered = node.id === hoveredId
    const className = node.id === selectedId ? 'is-selected' : undefined
    const prior = reuse?.nodes[i]
    if (
      prior !== undefined &&
      prior.id === node.id &&
      prior.className === className &&
      prior.data.focus === focus &&
      prior.data.hovered === hovered
    ) {
      return prior
    }
    return {
      ...node,
      ...(className !== undefined && { className }),
      data: { ...node.data, focus, hovered },
    }
  })

  const edges =
    reuse !== undefined && reuse.selectedId === selectedId
      ? reuse.edges
      : layout.edges.map((edge, i) => {
          const className = `focus-${level(edge.target)}`
          const prior = reuse?.edges[i]
          if (prior !== undefined && prior.id === edge.id && prior.className === className) return prior
          return { ...edge, className }
        })

  focusCache.set(layout, { band, selectedId, nodes, edges })
  return { nodes, edges }
}
