import type { ReactNode } from 'react'
import type { ChapterTreeData } from '../practice/chapterTree'
import { ChapterTree } from './ChapterTree'

export interface SessionPanelProps {
  /** @deprecated Daily goal ring removed from Practice; optional until callers drop it. */
  today?: { reviews: number; goal: number }
  /** What heads the tree: the chapter picker. */
  listHead: ReactNode
  /** Current chapter's collapsed branching tree (null when the opening has no chapters). */
  chapterTree: ChapterTreeData | null
  /** Jump directly to drill a clicked leaf line. */
  onPickLeaf: (leafId: string) => void
  /** Focus practice on a branch subtree (`nodeId`), or clear scope (`null`). */
  onScope?: (nodeId: string | null) => void
  /** Open the bird's-eye 2D chapter tree map dialog. */
  onOpenMap?: () => void
}

/** The right rail at >= 1100px: chapter picker + map toggle, followed directly by the accordion chapter tree. */
export function SessionPanel({ listHead, chapterTree, onPickLeaf, onScope, onOpenMap }: SessionPanelProps) {
  return (
    <aside className="practice-rail practice-rail--session" data-testid="practice-session" aria-label="Chapter lines">
      {(listHead !== null || onOpenMap !== undefined) && (
        <div className="session-chapter-head">
          {listHead}
          {onOpenMap && chapterTree !== null && (
            <button
              type="button"
              className="text-button session-map-btn"
              data-testid="chapter-map-open"
              aria-label="Open chapter tree map"
              title="Open chapter tree map"
              onClick={onOpenMap}
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <circle cx="2.5" cy="7" r="1.5" fill="currentColor" stroke="none" />
                <circle cx="11.5" cy="3" r="1.5" fill="currentColor" stroke="none" />
                <circle cx="11.5" cy="11" r="1.5" fill="currentColor" stroke="none" />
                <path d="M4 7h3M7 7V3h3M7 7v4h3" strokeLinejoin="round" />
              </svg>
              Map
            </button>
          )}
        </div>
      )}
      {chapterTree !== null && <ChapterTree data={chapterTree} onPickLeaf={onPickLeaf} onScope={onScope} />}
    </aside>
  )
}
