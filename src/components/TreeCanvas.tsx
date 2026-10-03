import { useMemo } from 'react'
import { Background, Controls, ReactFlow } from '@xyflow/react'
import { layoutBand } from '../layout'
import type { BandTree } from '../tree/types'
import { PositionNode } from './PositionNode'

const nodeTypes = { position: PositionNode }

interface TreeCanvasProps {
  band: BandTree
  activeNodeId: string
  onSelect?: (nodeId: string) => void // passed only in Explore mode
}

export function TreeCanvas({ band, activeNodeId, onSelect }: TreeCanvasProps) {
  const layout = useMemo(() => layoutBand(band), [band])

  const fitViewOptions = useMemo(
    () => ({ nodes: [{ id: 'root' }, ...band.nodes.root.children.map((id) => ({ id }))], padding: 0.2 }),
    [band],
  )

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

  return (
    <div className="tree-canvas">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={fitViewOptions}
        minZoom={0.02}
        maxZoom={2}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        onNodeClick={onSelect ? (_, node) => onSelect(node.id) : undefined}
      >
        <Background />
        <Controls />
      </ReactFlow>
    </div>
  )
}
