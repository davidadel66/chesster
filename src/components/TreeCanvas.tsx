import { useEffect, useMemo } from 'react'
import { Background, Controls, Panel, ReactFlow, ReactFlowProvider, useReactFlow } from '@xyflow/react'
import { layoutBand } from '../layout'
import type { BandTree } from '../tree/types'
import { PositionNode } from './PositionNode'
import { TreeActionsContext } from './treeActions'

const nodeTypes = { position: PositionNode }

export interface CanvasFocus {
  ids: string[]
  seq: number
}

interface TreeCanvasProps {
  band: BandTree
  activeNodeId: string
  expanded: ReadonlySet<string>
  focus: CanvasFocus
  onSelect?: (nodeId: string) => void // passed only in Explore mode
  onToggle: (nodeId: string) => void
  onExpandAll: () => void
  onCollapseAll: () => void
}

export function TreeCanvas(props: TreeCanvasProps) {
  return (
    <ReactFlowProvider>
      <TreeCanvasInner {...props} />
    </ReactFlowProvider>
  )
}

function TreeCanvasInner({
  band,
  activeNodeId,
  expanded,
  focus,
  onSelect,
  onToggle,
  onExpandAll,
  onCollapseAll,
}: TreeCanvasProps) {
  const { fitView } = useReactFlow()
  const layout = useMemo(() => layoutBand(band, expanded), [band, expanded])

  const { nodes, edges } = useMemo(() => {
    const ancestors = new Set<string>()
    const pathEdges = new Set<string>()
    for (let n = band.nodes[activeNodeId]; n?.parentId != null; n = band.nodes[n.parentId]) {
      ancestors.add(n.parentId)
      pathEdges.add(`${n.parentId}->${n.id}`)
    }
    return {
      nodes: layout.nodes.map((node) => {
        const className = node.id === activeNodeId ? 'is-selected' : ancestors.has(node.id) ? 'is-on-path' : undefined
        return className ? { ...node, className } : node
      }),
      edges: layout.edges.map((edge) => (pathEdges.has(edge.id) ? { ...edge, className: 'is-on-path' } : edge)),
    }
  }, [layout, band, activeNodeId])

  // Every viewport move goes through `focus`; React Flow queues fitView until the nodes are measured.
  useEffect(() => {
    void fitView({ nodes: focus.ids.map((id) => ({ id })), padding: 0.2, maxZoom: 1, duration: 300 })
  }, [focus.ids, focus.seq, fitView])

  const actions = useMemo(() => ({ onToggle }), [onToggle])

  return (
    <div className="tree-canvas">
      <TreeActionsContext.Provider value={actions}>
        <ReactFlow
          colorMode="light"
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          minZoom={0.02}
          maxZoom={2}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          onNodeClick={onSelect ? (_, node) => onSelect(node.id) : undefined}
        >
          <Panel position="top-left">
            <div className="canvas-toolbar">
              <button type="button" data-testid="expand-all" onClick={onExpandAll}>
                Expand all
              </button>
              <button type="button" data-testid="collapse-all" onClick={onCollapseAll}>
                Collapse
              </button>
            </div>
          </Panel>
          <Background gap={16} />
          <Controls />
        </ReactFlow>
      </TreeActionsContext.Provider>
    </div>
  )
}
