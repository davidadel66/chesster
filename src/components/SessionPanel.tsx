import type { ReactNode } from 'react'
import type { ChapterTreeData } from '../practice/chapterTree'
import { ChapterTree } from './ChapterTree'

const RADIUS = 17
const AROUND = 2 * Math.PI * RADIUS

/** Today's goal as a ring: "{n} of {goal} today". Switches to success tone with a check once the goal is met. */
export function GoalRing({ reviews, goal }: { reviews: number; goal: number }) {
  const met = reviews >= goal
  const share = Math.min(1, reviews / goal)
  return (
    <div className="goal-ring" data-testid="practice-goal" data-met={met || undefined}>
      <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
        <circle className="goal-ring-track" cx="22" cy="22" r={RADIUS} />
        {share > 0 && (
          <circle className="goal-ring-fill" cx="22" cy="22" r={RADIUS} strokeDasharray={`${AROUND * share} ${AROUND}`} transform="rotate(-90 22 22)" />
        )}
        {met && <path className="goal-ring-check" d="M16.5 22.3l3.6 3.6 7.4-7.8" />}
      </svg>
      <span>
        <b>{reviews}</b> of {goal} today
      </span>
    </div>
  )
}

export interface SessionPanelProps {
  today: { reviews: number; goal: number }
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

/** The session (right rail at >= 1100px): today's goal ring, the chapter picker + map toggle, and the branching chapter tree. */
export function SessionPanel({ today, listHead, chapterTree, onPickLeaf, onScope, onOpenMap }: SessionPanelProps) {
  return (
    <aside className="practice-rail practice-rail--session" data-testid="practice-session" aria-label="Session and today’s goal">
      <GoalRing reviews={today.reviews} goal={today.goal} />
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
