import { useEffect, useId, useRef, useState } from 'react'
import type { ChapterLeafStatus, ChapterTreeData, ChapterTreeNode } from '../practice/chapterTree'
import { formatPercent } from '../tree/format'
import { Unbroken } from './Unbroken'

/** Chapters with at most this many rows below root expand every branch by default (all 13 Two Knights lines fit). */
export const EXPAND_ALL_MAX_ROWS = 24

const STATUS_LABELS: Record<ChapterLeafStatus, string> = {
  now: 'current line',
  clean: 'clean',
  slipped: 'slipped',
  next: 'up next',
  learned: 'learned',
  new: 'new',
}

/** Shared status icon for leaves in ChapterTree and ChapterMapDialog. */
export function LeafMark({ status }: { status: ChapterLeafStatus }) {
  if (status === 'clean') {
    return (
      <svg className="session-check" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="8" />
        <path d="M4.5 8.3l2.3 2.3 4.7-5" />
      </svg>
    )
  }
  if (status === 'learned') {
    return (
      <svg className="session-check session-check--learned" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="7" />
        <path d="M4.8 8.2l2.1 2.1 4.3-4.6" />
      </svg>
    )
  }
  return <span className="session-mark" data-state={status} aria-hidden="true" />
}

function findActiveLeafId(node: ChapterTreeNode): string | null {
  if (node.leafId !== null && node.status === 'now') return node.leafId
  for (const child of node.children) {
    const found = findActiveLeafId(child)
    if (found !== null) return found
  }
  return null
}

function collectActiveAncestors(node: ChapterTreeNode, out = new Set<string>()): Set<string> {
  if (node.leafId === null && node.hasActive) {
    out.add(node.nodeId)
    for (const child of node.children) collectActiveAncestors(child, out)
  }
  return out
}

export interface ChapterTreeProps {
  data: ChapterTreeData
  /** Jump directly to drill a clicked leaf line. */
  onPickLeaf: (leafId: string) => void
  /** Focus practice on a single branch subtree (`nodeId`), or clear scope (`null`). */
  onScope?: (nodeId: string | null) => void
  /** Accessible label for the tree container; defaults to "{chapter} lines". */
  ariaLabel?: string
}

/**
 * Interactive nested chapter tree for Practice (desktop rail, tablet popover, phone sheet):
 * replaces the flat line list with a zero-spoiler branching hierarchy of opponent moves and
 * minimal opening variation labels. Single-child chains are collapsed by `buildChapterTree`;
 * active-line ancestors highlight via `data-active`, leaves are clickable to jump directly,
 * and internal branches collapse/expand and can optionally scope practice to a subtree.
 */
export function ChapterTree({ data, onPickLeaf, onScope, ariaLabel }: ChapterTreeProps) {
  const idPrefix = useId()
  const containerRef = useRef<HTMLDivElement>(null)
  const activeLeafId = findActiveLeafId(data.root)
  const expandAllByDefault = data.rowCount <= EXPAND_ALL_MAX_ROWS

  const [state, setState] = useState<{
    chapterId: string
    activeLeafId: string | null
    overrides: Record<string, boolean>
  }>({
    chapterId: data.chapter.id,
    activeLeafId,
    overrides: {},
  })

  // Render-time state sync when chapter or active line changes (matches useSessionSheet pattern; no effect sync).
  if (state.chapterId !== data.chapter.id) {
    setState({ chapterId: data.chapter.id, activeLeafId, overrides: {} })
  } else if (state.activeLeafId !== activeLeafId) {
    const activeAncestors = collectActiveAncestors(data.root)
    const next: Record<string, boolean> = {}
    for (const [id, open] of Object.entries(state.overrides)) {
      if (open || !activeAncestors.has(id)) next[id] = open
    }
    setState({ chapterId: data.chapter.id, activeLeafId, overrides: next })
  }

  // Keep the active leaf visible inside a scrolling rail or sheet.
  useEffect(() => {
    const active = containerRef.current?.querySelector<HTMLElement>('[aria-current="step"]')
    active?.scrollIntoView({ block: 'nearest' })
  }, [activeLeafId, data.chapter.id])

  const isOpen = (node: ChapterTreeNode): boolean => {
    if (Object.hasOwn(state.overrides, node.nodeId)) return state.overrides[node.nodeId]
    if (expandAllByDefault) return true
    return node.hasActive || node.isScoped
  }

  const toggleBranch = (node: ChapterTreeNode) => {
    const nextOpen = !isOpen(node)
    setState((prev) => ({
      ...prev,
      overrides: { ...prev.overrides, [node.nodeId]: nextOpen },
    }))
  }

  const topNodes = data.root.children.length > 0 ? data.root.children : [data.root]

  const renderNodes = (nodes: ChapterTreeNode[]) =>
    nodes.map((node, index) => {
      const isLast = index === nodes.length - 1
      if (node.leafId !== null) {
        const status = node.status ?? 'new'
        const shareText = formatPercent(node.pathShare)
        return (
          <li
            key={node.nodeId}
            className="chapter-tree-item chapter-tree-item--leaf"
            data-testid="session-line"
            data-leaf={node.leafId}
            data-state={status}
            data-active={node.hasActive || undefined}
            data-again={node.again || undefined}
            data-dim={!node.inScope || undefined}
            data-last={isLast || undefined}
          >
            <button
              type="button"
              className="chapter-leaf-button"
              aria-current={status === 'now' ? 'step' : undefined}
              title={`${node.fullName} · ${shareText} of games`}
              onClick={() => onPickLeaf(node.leafId!)}
            >
              <LeafMark status={status} />
              <span className="chapter-node-text">
                <span className="chapter-node-moves">
                  <Unbroken text={node.moveLabel} />
                </span>
                {node.name && <span className="chapter-node-name">{node.name}</span>}
                <span className="visually-hidden">
                  {node.name ? '' : `, ${node.fullName}`}, {STATUS_LABELS[status]}
                </span>
              </span>
              {node.again && (
                <small className="session-again">
                  <span className="visually-hidden">, </span>again
                </small>
              )}
            </button>
          </li>
        )
      }

      const open = isOpen(node)
      const allDone = node.totalCount > 0 && node.doneCount === node.totalCount
      const groupId = `${idPrefix}-${node.nodeId}`
      const shareText = formatPercent(node.share)

      return (
        <li
          key={node.nodeId}
          className="chapter-tree-item chapter-tree-item--branch"
          data-testid="chapter-branch"
          data-node-id={node.nodeId}
          data-active={node.hasActive || undefined}
          data-open={open || undefined}
          data-scoped={node.isScoped || undefined}
          data-dim={!node.inScope || undefined}
          data-last={isLast || undefined}
        >
          <div className="chapter-branch-row">
            <button
              type="button"
              className="chapter-branch-toggle"
              aria-expanded={open}
              aria-controls={groupId}
              title={`${node.fullName} · ${shareText} · ${node.doneCount} of ${node.totalCount} lines`}
              onClick={() => toggleBranch(node)}
            >
              <svg className="chapter-branch-chevron" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <path d="M3.5 2l3 3-3 3" />
              </svg>
              <span className="chapter-node-text">
                <span className="chapter-node-moves">
                  <Unbroken text={node.moveLabel} />
                </span>
                {node.name && <span className="chapter-node-name">{node.name}</span>}
              </span>
              <span className="chapter-branch-count" data-done={allDone || undefined}>
                {node.doneCount}/{node.totalCount}
              </span>
            </button>
            {onScope && (
              <button
                type="button"
                className="chapter-branch-scope"
                data-testid="chapter-branch-scope"
                aria-pressed={node.isScoped}
                aria-label={node.isScoped ? `Show all lines in ${data.chapter.name}` : `Focus on ${node.fullName} (${node.totalCount} lines)`}
                title={node.isScoped ? 'Show all chapter lines' : `Focus on this branch (${node.totalCount} lines)`}
                onClick={() => onScope(node.isScoped ? null : node.nodeId)}
              >
                <svg width="12" height="12" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                  <circle cx="7" cy="7" r="5" />
                  <circle cx="7" cy="7" r="1.5" fill="currentColor" stroke="none" />
                </svg>
              </button>
            )}
          </div>
          {open && (
            <ul id={groupId} className="chapter-tree-list" data-depth={node.depth}>
              {renderNodes(node.children)}
            </ul>
          )}
        </li>
      )
    })

  return (
    <div ref={containerRef} className="chapter-tree" data-testid="chapter-tree" aria-label={ariaLabel ?? `${data.chapter.name} lines`}>
      {data.scopedNode && onScope && (
        <div className="chapter-tree-scope" data-testid="chapter-scope">
          <span className="chapter-tree-scope-label">
            Branch:{' '}
            <b>
              <Unbroken text={data.scopedNode.name ?? data.scopedNode.moveLabel} />
            </b>
          </span>
          <button type="button" className="text-button chapter-scope-clear" data-testid="chapter-scope-clear" onClick={() => onScope(null)}>
            All lines
          </button>
        </div>
      )}
      <ul className="chapter-tree-list chapter-tree-list--root" data-depth={0}>
        {renderNodes(topNodes)}
      </ul>
    </div>
  )
}
