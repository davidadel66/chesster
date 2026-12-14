import { useEffect, useEffectEvent, useMemo, useRef } from 'react'
import type { Ref } from 'react'
import { Background, BackgroundVariant, ReactFlow, ReactFlowProvider, useReactFlow, useStore } from '@xyflow/react'
import type { OnMove, Viewport } from '@xyflow/react'
// React Flow's own styles, once, with the study app's chunk (ui-ux 20: the landing never loads them).
import '@xyflow/react/dist/style.css'
import { layoutBand } from '../layout'
import { prefersReducedMotion } from '../motion'
import type { BandTree } from '../tree/types'
import { focusLayout } from '../treeFocus'
import { PositionNode } from './PositionNode'
import { TreeActionsContext } from './treeActions'

const nodeTypes = { position: PositionNode }

/** Focus zoom (design-v2 §8.2): nodes stay ≥ 82px wide; a wider row overflows the panel and the user pans. */
const FOCUS_MIN_ZOOM = 0.85
const FOCUS_MAX_ZOOM = 1
const MIN_ZOOM = 0.02
const MAX_ZOOM = 2
const ZOOM_MS = 200
const FOCUS_MS = 300
const FOCUS_PAD = 24 // px around the focused nodes on screen
const DRAG_PX = 1 // a pan past this is a drag, not a click (React Flow's default paneClickDistance)

export interface CanvasFocus {
  ids: string[]
  seq: number
  overview?: boolean // Expand all: fit every node, however small (the 0.85 floor would show only the middle)
  reveal?: boolean // only keep the nodes in view: centre them, at the same zoom, if they aren't (near the edges)
}

interface TreeCanvasProps {
  tree: BandTree // the opening's one tree
  activeNodeId: string
  hoveredOption: string | null // the reply cell under the pointer: its node is marked
  expanded: ReadonlySet<string>
  focus: CanvasFocus
  onSelect?: (nodeId: string) => void // passed only in Explore mode
  onToggle: (nodeId: string) => void
  onExpandAll: () => void
  onCollapseAll: () => void
  onClose?: () => void // the tree is a drawer (≤ 1180px): its header gets a close button
  closeRef?: Ref<HTMLButtonElement> // that close button, which the drawer focuses when it opens
}

/** The study's "Opening tree" panel: a header bar (title, Expand / Collapse, zoom, and close in a drawer) over the canvas. */
export function TreeCanvas(props: TreeCanvasProps) {
  return (
    <ReactFlowProvider>
      <TreeHeader onExpandAll={props.onExpandAll} onCollapseAll={props.onCollapseAll} onClose={props.onClose} closeRef={props.closeRef} />
      <TreeCanvasInner {...props} />
    </ReactFlowProvider>
  )
}

const zoomSelector = (s: { transform: [number, number, number] }) => s.transform[2]
const widthSelector = (s: { width: number }) => s.width
const heightSelector = (s: { height: number }) => s.height

function TreeHeader({ onExpandAll, onCollapseAll, onClose, closeRef }: Pick<TreeCanvasProps, 'onExpandAll' | 'onCollapseAll' | 'onClose' | 'closeRef'>) {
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
        {onClose && (
          <button ref={closeRef} type="button" className="tree-close" data-testid="tree-close" aria-label="Close tree" title="Close tree" onClick={onClose}>
            {'×'}
          </button>
        )}
      </div>
    </div>
  )
}

/**
 * A closed drawer isn't drawn, so React Flow finds its container without a size (its error 004, a dev-only
 * warning) until it opens; every other error is still reported.
 */
function quietWhileClosed(code: string, message: string) {
  if (code !== '004') console.warn(message)
}

function TreeCanvasInner({ tree, activeNodeId, hoveredOption, expanded, focus, onSelect, onToggle, onClose }: TreeCanvasProps) {
  const { getViewport, setCenter, setViewport } = useReactFlow()
  const width = useStore(widthSelector)
  const height = useStore(heightSelector)
  const layout = useMemo(() => layoutBand(tree, expanded, 'TB'), [tree, expanded])
  // Your line in focus: the path opaque, its replies a little dimmed, the rest faded (branch picker 02).
  const { nodes, edges } = useMemo(
    () => focusLayout(tree, layout, activeNodeId, hoveredOption),
    [tree, layout, activeNodeId, hoveredOption],
  )

  // The user's pan or zoom in progress (React Flow passes no event for programmatic moves). It only counts once
  // the view has moved: a click on a node also starts one, and must still focus.
  const gesture = useRef<{ from: Viewport; moved: boolean } | null>(null)
  const onMoveStart: OnMove = (event, from) => {
    if (event) gesture.current = { from, moved: false }
  }
  const onMove: OnMove = (event, vp) => {
    const g = gesture.current
    if (!event || !g || g.moved) return
    g.moved = Math.abs(vp.x - g.from.x) > DRAG_PX || Math.abs(vp.y - g.from.y) > DRAG_PX || vp.zoom !== g.from.zoom
  }
  const onMoveEnd: OnMove = (event) => {
    if (event) gesture.current = null
  }

  // Every viewport move goes through `focus`: like fitView, but the focused nodes hang from the top of the
  // panel (the tree grows downwards) and are centred across it. Layout boxes are known, so no measuring.
  // A `reveal` focus moves only if its nodes are off screen. Never while the user is panning or zooming.
  const applyFocus = useEffectEvent(() => {
    if (width === 0 || height === 0) return // not measured yet; the effect re-runs once it is
    if (gesture.current?.moved) return
    const duration = prefersReducedMotion() ? 0 : FOCUS_MS
    const ids = new Set(focus.ids)
    const boxes = layout.nodes.filter((n) => ids.has(n.id))
    if (boxes.length === 0) return
    const left = Math.min(...boxes.map((n) => n.position.x))
    const top = Math.min(...boxes.map((n) => n.position.y))
    const right = Math.max(...boxes.map((n) => n.position.x + (n.width ?? 0)))
    const bottom = Math.max(...boxes.map((n) => n.position.y + (n.height ?? 0)))
    if (focus.reveal) {
      const vp = getViewport()
      const inView =
        left * vp.zoom + vp.x >= FOCUS_PAD &&
        top * vp.zoom + vp.y >= FOCUS_PAD &&
        right * vp.zoom + vp.x <= width - FOCUS_PAD &&
        bottom * vp.zoom + vp.y <= height - FOCUS_PAD
      if (!inView) void setCenter((left + right) / 2, (top + bottom) / 2, { zoom: vp.zoom, duration })
      return
    }
    const fit = Math.min((width - 2 * FOCUS_PAD) / (right - left), (height - 2 * FOCUS_PAD) / (bottom - top))
    const zoom = Math.min(FOCUS_MAX_ZOOM, Math.max(focus.overview ? MIN_ZOOM : FOCUS_MIN_ZOOM, fit))
    const x = width / 2 - ((left + right) / 2) * zoom
    const tall = (bottom - top) * zoom > height - 2 * FOCUS_PAD
    const y = tall ? height / 2 - ((top + bottom) / 2) * zoom : FOCUS_PAD - top * zoom
    void setViewport({ x, y, zoom }, { duration })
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
          edgesFocusable={false} // an edge is no place to stop: Tab goes from position to position
          elementsSelectable={false}
          onNodeClick={onSelect ? (_, node) => onSelect(node.id) : undefined}
          onMoveStart={onMoveStart}
          onMove={onMove}
          onMoveEnd={onMoveEnd}
          onError={onClose ? quietWhileClosed : undefined}
        >
          <Background variant={BackgroundVariant.Dots} gap={16} size={1.5} />
        </ReactFlow>
      </TreeActionsContext.Provider>
    </div>
  )
}
