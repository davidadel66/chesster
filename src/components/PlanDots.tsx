import { displayName, lineNames } from '../practice/names'
import type { PlanEntry } from '../practice/session'
import type { OpeningTree } from '../tree/types'

/**
 * The session plan as dots (practice-fork spec "8. Screen and components": the header): one per planned line,
 * its state by colour and shape, the line's name as its label. A line back after a slip is a dashed dot.
 */
export function PlanDots({ tree, plan }: { tree: OpeningTree; plan: PlanEntry[] }) {
  if (plan.length === 0) return null
  const names = lineNames(tree)
  return (
    <ol className="plan-dots" data-testid="plan-dots" aria-label="This session’s lines">
      {plan.map((entry, i) => {
        const named = names.get(entry.leafId)
        const name = named ? displayName(named) : tree.name
        return (
          <li
            key={i}
            className="plan-dot"
            data-testid="plan-dot"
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
