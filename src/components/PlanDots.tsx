import { displayName, lineNames } from '../practice/names'
import type { PlanEntry } from '../practice/session'
import type { OpeningTree } from '../tree/types'

/** Above this many lines, dots wrap too many rows on phones/tablets; switch to a compact progress bar + count. */
export const MAX_PLAN_DOTS = 16

/**
 * The session plan as dots (practice-fork spec "8. Screen and components": the header, only where the side panels
 * are not; there the session panel has the chapter tree): one dot per planned line up to MAX_PLAN_DOTS, its state
 * by colour and shape, the line's name as its label. A line back after a slip is a dashed dot. For larger chapters
 * (> 16 lines, e.g. Black openings), renders a single-row compact progress bar and "{done} of {total}" counter so
 * narrow viewports never overflow or push down the board.
 */
export function PlanDots({ tree, plan }: { tree: OpeningTree; plan: PlanEntry[] }) {
  if (plan.length === 0) return null
  if (plan.length > MAX_PLAN_DOTS) {
    const done = plan.filter((e) => e.state === 'clean' || e.state === 'slipped' || e.state === 'skipped').length
    const total = plan.length
    const pct = Math.round((100 * done) / total)
    return (
      <div
        className="plan-progress"
        data-testid="plan-dots"
        role="progressbar"
        aria-label="This session’s lines"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
      >
        <span className="plan-progress-track" aria-hidden="true">
          <span className="plan-progress-fill" style={{ width: `${pct}%` }} />
        </span>
        <span className="plan-progress-count" data-testid="plan-progress-count">
          {done} of {total}
        </span>
      </div>
    )
  }
  const names = lineNames(tree)
  return (
    <ol className="plan-dots" data-testid="plan-dots" aria-label="This session’s lines">
      {plan.map((entry, i) => {
        const found = names.get(entry.leafId)
        const name = found ? displayName(found) : tree.name
        return (
          <li
            key={i}
            className="plan-dot"
            data-testid="plan-dot"
            data-leaf={entry.leafId}
            data-state={entry.state}
            data-retry={entry.retryOf !== null || undefined}
            aria-current={entry.state === 'now' ? 'step' : undefined}
            title={name}
          >
            <span className="visually-hidden">
              {name}, {entry.retryOf !== null ? 'again, ' : ''}
              {entry.state}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
