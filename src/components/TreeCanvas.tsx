import { useEffect, useEffectEvent, useMemo } from 'react'
import { Background, BackgroundVariant, ReactFlow, ReactFlowProvider, useReactFlow, useStore } from '@xyflow/react'
import { layoutBand } from '../layout'
import type { BandTree } from '../tree/types'
import { PositionNode } from './PositionNode'
import { TreeActionsContext } from './treeActions'

const nodeTypes = { position: PositionNode }

/** Focus zoom (design-v2 §8.2): cards stay ≥ 82px wide; a wider row overflows the panel and the user pans. */
const FOCUS_MIN_ZOOM = 0.85
const FOCUS_MAX_ZOOM = 1
const MIN_ZOOM = 0.02
const MAX_ZOOM = 2
const ZOOM_MS = 200
const FOCUS_MS = 300
const FOCUS_PAD = 24 // px around the focused nodes on screen

export interface CanvasFocus {
  ids: string[]
  seq: number
  overview?: boolean // Expand all: fit every node, however small (the 0.85 floor would show only the middle)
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

/** The study's "Opening tree" panel: a header bar (title, Expand / Collapse, zoom) over the canvas. */
export function TreeCanvas(props: TreeCanvasProps) {
  return (
    <ReactFlowProvider>
      <TreeHeader onExpandAll={props.onExpandAll} onCollapseAll={props.onCollapseAll} />
      <TreeCanvasInner {...props} />
    </ReactFlowProvider>
  )
}

const zoomSelector = (s: { transform: [number, number, number] }) => s.transform[2]
const widthSelector = (s: { width: number }) => s.width
const heightSelector = (s: { height: number }) => s.height

function TreeHeader({ onExpandAll, onCollapseAll }: Pick<TreeCanvasProps, 'onExpandAll' | 'onCollapseAll'>) {
  const { zoomIn, zoomOut } = useReactFlow()
  const zoom = useStore(zoomSelector)
  return (
    <div className="tree-header">
      <h2 className="tree-title">Opening tree</h2>
      <div className="tree-tools">
        <button type="button" className="text-button" data-testid="expand-all" onClick={onExpandAll}>
          Expand
        </button>
        <button type="button" className="text-button" data-testid="collapse-all" onClick={onCollapseAll}>
          Collapse
        </button>
        <div className="zoom-control" role="group" aria-label="Zoom">
          <button
            type="button"
            data-testid="zoom-out"
            aria-label="Zoom out"
            title="Zoom out"
            onClick={() => void zoomOut({ duration: ZOOM_MS })}
          >
            {'−'}
          </button>
          <span data-testid="zoom-level" aria-live="polite">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            data-testid="zoom-in"
            aria-label="Zoom in"
            title="Zoom in"
            onClick={() => void zoomIn({ duration: ZOOM_MS })}
          >
            +
          </button>
        </div>
      </div>
    </div>
  )
}

function TreeCanvasInner({ band, activeNodeId, expanded, focus, onSelect, onToggle }: TreeCanvasProps) {
  const { setViewport } = useReactFlow()
  const width = useStore(widthSelector)
  const height = useStore(heightSelector)
  const layout = useMemo(() => layoutBand(band, expanded, 'TB'), [band, expanded])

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

  // Every viewport move goes through `focus`: like fitView, but the focused nodes hang from the top of the
  // panel (the tree grows downwards) and are centred across it. Layout boxes are known, so no measuring.
  const applyFocus = useEffectEvent(() => {
    if (width === 0 || height === 0) return // not measured yet; the effect re-runs once it is
    const ids = new Set(focus.ids)
    const boxes = layout.nodes.filter((n) => ids.has(n.id))
    if (boxes.length === 0) return
    const left = Math.min(...boxes.map((n) => n.position.x))
    const top = Math.min(...boxes.map((n) => n.position.y))
    const right = Math.max(...boxes.map((n) => n.position.x + (n.width ?? 0)))
    const bottom = Math.max(...boxes.map((n) => n.position.y + (n.height ?? 0)))
    const fit = Math.min((width - 2 * FOCUS_PAD) / (right - left), (height - 2 * FOCUS_PAD) / (bottom - top))
    const zoom = Math.min(FOCUS_MAX_ZOOM, Math.max(focus.overview ? MIN_ZOOM : FOCUS_MIN_ZOOM, fit))
    const x = width / 2 - ((left + right) / 2) * zoom
    const tall = (bottom - top) * zoom > height - 2 * FOCUS_PAD
    const y = tall ? height / 2 - ((top + bottom) / 2) * zoom : FOCUS_PAD - top * zoom
    void setViewport({ x, y, zoom }, { duration: FOCUS_MS })
  })
  useEffect(() => applyFocus(), [focus.seq, width, height])

  const actions = useMemo(() => ({ onToggle }), [onToggle])

  return (
    <div className="tree-canvas">
      <TreeActionsContext.Provider value={actions}>
        <ReactFlow
          colorMode="light"
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          minZoom={MIN_ZOOM}
          maxZoom={MAX_ZOOM}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          onNodeClick={onSelect ? (_, node) => onSelect(node.id) : undefined}
        >
          <Background variant={BackgroundVariant.Dots} gap={16} size={1.5} />
        </ReactFlow>
      </TreeActionsContext.Provider>
    </div>
  )
}
