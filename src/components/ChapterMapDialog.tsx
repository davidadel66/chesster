import { useEffect, useId, useMemo, useRef } from 'react'
import type { MouseEvent as ReactMouseEvent } from 'react'
import { layoutChapterMap } from '../practice/chapterTree'
import type { ChapterMapNode, ChapterTreeData } from '../practice/chapterTree'
import { formatPercent } from '../tree/format'
import { LeafMark } from './ChapterTree'
import { Unbroken } from './Unbroken'

export interface ChapterMapDialogProps {
  open: boolean
  data: ChapterTreeData
  onClose: () => void
  /** Click a leaf node to jump directly to that line (closes the dialog). */
  onPickLeaf: (leafId: string) => void
  /** Click a branch node to scope Practice to that subtree, or null to clear scope (closes the dialog). */
  onScope?: (nodeId: string | null) => void
}

/**
 * Bird's-eye 2D left-to-right branching tree diagram for the current chapter (pure SVG bezier edges +
 * positioned accessible HTML node buttons, matching `BranchTree`'s hybrid rendering pattern with zero
 * React Flow or MiniBoard overhead and zero learner-move spoilers).
 */
export function ChapterMapDialog({ open, ...rest }: ChapterMapDialogProps) {
  if (!open) return null
  return <ChapterMapDialogInner {...rest} />
}

function ChapterMapDialogInner({ data, onClose, onPickLeaf, onScope }: Omit<ChapterMapDialogProps, 'open'>) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const backRef = useRef<Element | null>(null)
  const titleId = useId()

  const layout = useMemo(() => layoutChapterMap(data.root), [data.root])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || dialog.open) return
    backRef.current = document.activeElement
    dialog.showModal()
    const active = canvasRef.current?.querySelector<HTMLElement>('[aria-current="step"]')
    active?.scrollIntoView({ block: 'center', inline: 'center' })
  }, [])

  const close = () => dialogRef.current?.close()

  const handleClose = () => {
    const to = backRef.current
    backRef.current = null
    onClose()
    if (to instanceof HTMLElement && to.isConnected) to.focus()
  }

  // Click on the dialog backdrop itself closes it (the inner body fills the modal box).
  const handleBackdropClick = (e: ReactMouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) close()
  }

  const pickLeaf = (leafId: string) => {
    close()
    onPickLeaf(leafId)
  }

  const pickScope = (nodeId: string | null) => {
    if (!onScope) return
    close()
    onScope(nodeId)
  }

  const renderNode = ({ node, x, y, w, h }: ChapterMapNode) => {
    const style = { left: x, top: y, width: w, height: h }
    const isRoot = node.depth === 0
    const isLeaf = node.leafId !== null
    const allDone = node.totalCount > 0 && node.doneCount === node.totalCount

    if (isLeaf) {
      const status = node.status ?? 'new'
      return (
        <button
          key={node.nodeId}
          type="button"
          className="chapter-map-node chapter-map-node--leaf"
          data-testid="chapter-map-leaf"
          data-leaf={node.leafId}
          data-state={status}
          data-active={node.hasActive || undefined}
          data-again={node.again || undefined}
          data-dim={!node.inScope || undefined}
          aria-current={status === 'now' ? 'step' : undefined}
          title={`${node.fullName} · ${formatPercent(node.pathShare)} of games`}
          style={style}
          onClick={() => pickLeaf(node.leafId!)}
        >
          <LeafMark status={status} />
          <span className="chapter-map-node-body">
            <span className="chapter-map-node-top">
              <span className="chapter-map-node-moves">
                <Unbroken text={node.moveLabel} />
              </span>
              {node.again && <small className="session-again">again</small>}
            </span>
            {node.name && <span className="chapter-map-node-name">{node.name}</span>}
          </span>
        </button>
      )
    }

    const content = (
      <span className="chapter-map-node-body">
        <span className="chapter-map-node-top">
          <span className="chapter-map-node-moves">
            <Unbroken text={node.moveLabel} />
          </span>
          <span className="chapter-map-node-count" data-done={allDone || undefined}>
            {node.doneCount}/{node.totalCount}
          </span>
        </span>
        {node.name && <span className="chapter-map-node-name">{node.name}</span>}
      </span>
    )

    if (isRoot) {
      if (data.scopedNode && onScope) {
        return (
          <button
            key={node.nodeId}
            type="button"
            className="chapter-map-node chapter-map-node--root"
            data-testid="chapter-map-root"
            data-active={node.hasActive || undefined}
            title={`Show all ${node.totalCount} lines in ${data.chapter.name}`}
            style={style}
            onClick={() => pickScope(null)}
          >
            {content}
          </button>
        )
      }
      return (
        <div
          key={node.nodeId}
          className="chapter-map-node chapter-map-node--root"
          data-testid="chapter-map-root"
          data-active={node.hasActive || undefined}
          style={style}
        >
          {content}
        </div>
      )
    }

    if (onScope) {
      return (
        <button
          key={node.nodeId}
          type="button"
          className="chapter-map-node chapter-map-node--branch"
          data-testid="chapter-map-branch"
          data-node-id={node.nodeId}
          data-active={node.hasActive || undefined}
          data-scoped={node.isScoped || undefined}
          data-done={allDone || undefined}
          data-dim={!node.inScope || undefined}
          aria-pressed={node.isScoped}
          title={
            node.isScoped
              ? `Show all lines in ${data.chapter.name}`
              : `${node.fullName} · ${formatPercent(node.share)} · click to focus (${node.totalCount} lines)`
          }
          style={style}
          onClick={() => pickScope(node.isScoped ? null : node.nodeId)}
        >
          {content}
        </button>
      )
    }

    return (
      <div
        key={node.nodeId}
        className="chapter-map-node chapter-map-node--branch"
        data-testid="chapter-map-branch"
        data-node-id={node.nodeId}
        data-active={node.hasActive || undefined}
        data-done={allDone || undefined}
        data-dim={!node.inScope || undefined}
        style={style}
      >
        {content}
      </div>
    )
  }

  return (
    <dialog
      ref={dialogRef}
      className="chapter-map-dialog"
      data-testid="chapter-map-dialog"
      aria-labelledby={titleId}
      onClose={handleClose}
      onClick={handleBackdropClick}
    >
      <div className="chapter-map-body">
        <div className="chapter-map-head">
          <div className="chapter-map-title-group">
            <h2 id={titleId} className="chapter-map-title">
              {data.chapter.name}
            </h2>
            <span className="chapter-map-meta">
              <Unbroken text={data.chapter.reply} /> · {data.root.doneCount} of {data.leafCount} lines
            </span>
          </div>
          <div className="chapter-map-head-end">
            {data.scopedNode && onScope && (
              <button type="button" className="text-button chapter-scope-clear" data-testid="chapter-map-clear-scope" onClick={() => pickScope(null)}>
                All lines
              </button>
            )}
            <button type="button" className="icon-button" data-testid="chapter-map-close" aria-label="Close tree map" onClick={close}>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                <path d="M3 3l8 8M11 3l-8 8" />
              </svg>
            </button>
          </div>
        </div>

        <div className="chapter-map-scroll">
          <div ref={canvasRef} className="chapter-map-canvas" style={{ width: layout.width, height: layout.height }}>
            <svg className="chapter-map-edges" width={layout.width} height={layout.height} aria-hidden="true">
              {layout.edges.map((edge) => (
                <path
                  key={`${edge.from}->${edge.to}`}
                  d={edge.path}
                  className="chapter-map-edge"
                  data-active={edge.active || undefined}
                  data-done={edge.done || undefined}
                  data-dim={!edge.inScope || undefined}
                />
              ))}
            </svg>
            {layout.nodes.map(renderNode)}
          </div>
        </div>

        <div className="chapter-map-foot">
          <p className="chapter-map-hint">
            {onScope ? 'Click any line to practise it · Click a branch to focus on its lines' : 'Click any line to practise it'}
          </p>
          <ul className="chapter-map-legend" aria-label="Line status legend">
            <li>
              <LeafMark status="now" /> Current
            </li>
            <li>
              <LeafMark status="clean" /> Clean
            </li>
            <li>
              <LeafMark status="learned" /> Learned
            </li>
            <li>
              <LeafMark status="slipped" /> Slipped
            </li>
            <li>
              <LeafMark status="next" /> Next
            </li>
          </ul>
        </div>
      </div>
    </dialog>
  )
}
