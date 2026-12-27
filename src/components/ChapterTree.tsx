import { useEffect, useId, useRef, useState } from 'react'
import { displayBreadcrumb } from '../practice/chapterTree'
import type {
  ChapterBreadcrumbStep,
  ChapterLeafStatus,
  ChapterSublineGroup,
  ChapterSublineLeaf,
  ChapterTreeData,
} from '../practice/chapterTree'
import { formatPercent } from '../tree/format'
import { Unbroken } from './Unbroken'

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

function findActiveLeafId(groups: readonly ChapterSublineGroup[]): string | null {
  for (const group of groups) {
    if (!group.hasActive) continue
    if (group.leaf !== null) return group.leaf.node.leafId
    for (const section of group.sections) {
      for (const leaf of section.leaves) {
        if (leaf.node.hasActive) return leaf.node.leafId
      }
    }
  }
  return null
}

function promotedCaption(prefix: ChapterBreadcrumbStep | null): string | null {
  if (prefix === null) return null
  return prefix.name ? `${prefix.name} · ${prefix.moveLabel}` : `after ${prefix.moveLabel}`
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
 * Calm, max-2-level accordion navigator for Practice (desktop rail, tablet popover, phone sheet):
 * - Top breadcrumb strip shows the active subline path at a glance.
 * - Dominant depth-1 trunks are promoted by `buildChapterTree` into crisp top-level subline groups.
 * - Smart accordion default auto-expands only the active (or scoped) subline group while keeping
 *   inactive sibling groups cleanly collapsed as compact 1-row headers.
 * - Zero learner-move spoilers across visible text, titles, and accessible labels.
 */
export function ChapterTree({ data, onPickLeaf, onScope, ariaLabel }: ChapterTreeProps) {
  const idPrefix = useId()
  const containerRef = useRef<HTMLDivElement>(null)
  const activeLeafId = findActiveLeafId(data.groups)
  const scopedId = data.scopedNode?.nodeId ?? null

  const [state, setState] = useState<{
    chapterId: string
    activeSublineId: string | null
    activeLeafId: string | null
    scopedId: string | null
    /** Manual user toggles: `true` pins a sibling open; `false` collapses an active/scoped group. */
    overrides: Record<string, boolean>
  }>({
    chapterId: data.chapter.id,
    activeSublineId: data.activeSublineId,
    activeLeafId,
    scopedId,
    overrides: {},
  })

  // Render-time state sync when chapter, active line/subline, or scope changes (no effect sync).
  if (state.chapterId !== data.chapter.id) {
    setState({
      chapterId: data.chapter.id,
      activeSublineId: data.activeSublineId,
      activeLeafId,
      scopedId,
      overrides: {},
    })
  } else if (
    state.activeLeafId !== activeLeafId ||
    state.activeSublineId !== data.activeSublineId ||
    state.scopedId !== scopedId
  ) {
    const next: Record<string, boolean> = {}
    for (const [id, open] of Object.entries(state.overrides)) {
      // Clear overrides on the newly active or newly scoped group so it opens cleanly and collapses when left.
      if (id === data.activeSublineId) continue
      if (scopedId !== null && data.groups.some((g) => g.id === id && (g.isScoped || g.hasScopedDescendant))) continue
      next[id] = open
    }
    setState({
      chapterId: data.chapter.id,
      activeSublineId: data.activeSublineId,
      activeLeafId,
      scopedId,
      overrides: next,
    })
  }

  // Keep the active leaf visible inside a scrolling rail or sheet.
  useEffect(() => {
    const active = containerRef.current?.querySelector<HTMLElement>('[aria-current="step"]')
    active?.scrollIntoView({ block: 'nearest' })
  }, [activeLeafId, data.chapter.id])

  const branchGroupCount = data.groups.filter((g) => g.leaf === null).length
  const hasBranchGroups = branchGroupCount > 0

  const isGroupOpen = (group: ChapterSublineGroup): boolean => {
    if (Object.hasOwn(state.overrides, group.id)) return state.overrides[group.id]
    if (group.hasActive || group.isScoped || group.hasScopedDescendant) return true
    // If no line/scope is active and only a single branch group exists, show its lines instead of an empty header.
    if (data.activeSublineId === null && scopedId === null && branchGroupCount === 1) return true
    return false
  }

  const toggleGroup = (group: ChapterSublineGroup) => {
    const nextOpen = !isGroupOpen(group)
    setState((prev) => ({
      ...prev,
      overrides: { ...prev.overrides, [group.id]: nextOpen },
    }))
  }

  const breadcrumb = displayBreadcrumb(data)

  const renderLeafRow = (
    leaf: ChapterSublineLeaf,
    isLast: boolean,
    opts?: { topLevel?: boolean; parentPrefix?: ChapterBreadcrumbStep | null },
  ) => {
    const status = leaf.node.status ?? 'new'
    const shareText = formatPercent(leaf.node.pathShare)
    const afterText = opts?.parentPrefix ? ` · after ${opts.parentPrefix.moveLabel}` : ''
    const leafTitle = `${leaf.node.fullName}${afterText} · ${shareText} of games`
    const topLevel = opts?.topLevel ?? false
    const nameFirst = topLevel && hasBranchGroups && leaf.name !== null

    return (
      <li
        key={leaf.node.nodeId}
        className={topLevel ? 'chapter-tree-item chapter-tree-item--leaf chapter-tree-item--top-leaf' : 'chapter-tree-item chapter-tree-item--leaf'}
        data-testid="session-line"
        data-leaf={leaf.node.leafId}
        data-state={status}
        data-active={leaf.node.hasActive || undefined}
        data-again={leaf.node.again || undefined}
        data-dim={!leaf.node.inScope || undefined}
        data-last={isLast || undefined}
      >
        <button
          type="button"
          className="chapter-leaf-button"
          data-active={leaf.node.hasActive || undefined}
          aria-current={status === 'now' ? 'step' : undefined}
          title={leafTitle}
          onClick={() => onPickLeaf(leaf.node.leafId!)}
        >
          <LeafMark status={status} />
          <span className="chapter-node-text">
            {nameFirst ? (
              <>
                <span className="chapter-group-name">{leaf.name}</span>
                <span className="chapter-node-moves chapter-group-moves">
                  <Unbroken text={leaf.moveLabel} />
                </span>
              </>
            ) : (
              <>
                <span className="chapter-node-moves">
                  <Unbroken text={leaf.moveLabel} />
                </span>
                {leaf.name && <span className="chapter-node-name">{leaf.name}</span>}
              </>
            )}
            <span className="visually-hidden">
              {leaf.name ? '' : `, ${leaf.node.fullName}`}, {STATUS_LABELS[status]}
            </span>
          </span>
          {leaf.node.again && (
            <small className="session-again">
              <span className="visually-hidden">, </span>again
            </small>
          )}
        </button>
      </li>
    )
  }

  return (
    <div ref={containerRef} className="chapter-tree" data-testid="chapter-tree" aria-label={ariaLabel ?? `${data.chapter.name} lines`}>
      {breadcrumb.length > 0 && (
        <div className="chapter-breadcrumb" data-testid="chapter-breadcrumb" aria-label="Current line path">
          {breadcrumb.map((seg, i) => (
            <span key={seg.nodeId} className="chapter-breadcrumb-item">
              {i > 0 && (
                <span className="chapter-breadcrumb-sep" aria-hidden="true">
                  ›
                </span>
              )}
              <span className={seg.isMove ? 'chapter-breadcrumb-seg chapter-breadcrumb-seg--move' : 'chapter-breadcrumb-seg'} title={seg.title}>
                {seg.isMove ? <Unbroken text={seg.label} /> : seg.label}
              </span>
            </span>
          ))}
        </div>
      )}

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
        {data.groups.map((group, index) => {
          const isLast = index === data.groups.length - 1
          if (group.leaf !== null) {
            return renderLeafRow(group.leaf, isLast, { topLevel: true, parentPrefix: group.parentPrefix })
          }

          const open = isGroupOpen(group)
          const allDone = group.totalCount > 0 && group.doneCount === group.totalCount
          const groupId = `${idPrefix}-${group.id}`
          const shareText = formatPercent(group.node.share)
          const afterText = group.parentPrefix ? ` · after ${group.parentPrefix.moveLabel}` : ''
          const branchTitle = `${group.fullName}${afterText} · ${shareText} · ${group.doneCount} of ${group.totalCount} lines`
          const subtitle = group.name === null ? promotedCaption(group.parentPrefix) : null

          return (
            <li
              key={group.id}
              className="chapter-tree-item chapter-tree-item--branch"
              data-testid="chapter-branch"
              data-node-id={group.id}
              data-active={group.hasActive || undefined}
              data-open={open || undefined}
              data-scoped={group.isScoped || undefined}
              data-dim={!group.inScope || undefined}
              data-last={isLast || undefined}
            >
              <div className="chapter-branch-row">
                <button
                  type="button"
                  className="chapter-branch-toggle"
                  aria-expanded={open}
                  aria-controls={open ? groupId : undefined}
                  title={branchTitle}
                  onClick={() => toggleGroup(group)}
                >
                  <svg className="chapter-branch-chevron" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                    <path d="M3.5 2l3 3-3 3" />
                  </svg>
                  <span className="chapter-node-text">
                    {group.name ? (
                      <>
                        <span className="chapter-group-name">{group.name}</span>
                        <span className="chapter-node-moves chapter-group-moves">
                          <Unbroken text={group.moveLabel} />
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="chapter-node-moves">
                          <Unbroken text={group.moveLabel} />
                        </span>
                        {subtitle && (
                          <span className="chapter-node-name">
                            <Unbroken text={subtitle} />
                          </span>
                        )}
                      </>
                    )}
                  </span>
                  <span className="chapter-branch-count" data-done={allDone || undefined}>
                    {group.doneCount}/{group.totalCount}
                  </span>
                </button>
                {onScope && (
                  <button
                    type="button"
                    className="chapter-branch-scope"
                    data-testid="chapter-branch-scope"
                    aria-pressed={group.isScoped}
                    aria-label={group.isScoped ? `Show all lines in ${data.chapter.name}` : `Focus on ${group.fullName} (${group.totalCount} lines)`}
                    title={group.isScoped ? 'Show all chapter lines' : `Focus on ${group.fullName} (${group.totalCount} lines)`}
                    onClick={() => onScope(group.isScoped ? null : group.id)}
                  >
                    {group.isScoped ? 'Focused' : 'Focus'}
                  </button>
                )}
              </div>

              {open && (
                <div id={groupId} className="chapter-group-body">
                  {group.sections.map((section) => (
                    <div
                      key={section.id}
                      className="chapter-subline-section"
                      data-headed={section.header !== null || undefined}
                      data-active={section.hasActive || undefined}
                      data-scoped={section.header?.isScoped || undefined}
                      data-dim={section.header && !section.header.inScope ? 'true' : undefined}
                    >
                      {section.header && (
                        <div
                          className="chapter-section-head"
                          title={section.header.name ? `${section.header.name} · ${section.header.moveLabel}` : section.header.moveLabel}
                        >
                          {section.header.name && <span className="chapter-section-name">{section.header.name}</span>}
                          <span className="chapter-node-moves chapter-section-moves">
                            <Unbroken text={section.header.moveLabel} />
                          </span>
                        </div>
                      )}
                      <ul className="chapter-tree-list chapter-subline-leaves" data-depth={1}>
                        {section.leaves.map((leaf, leafIdx) => renderLeafRow(leaf, leafIdx === section.leaves.length - 1))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
