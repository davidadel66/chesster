import { practiceName } from '../practice/names'
import type { PlanEntry } from '../practice/session'
import type { OpeningTree } from '../tree/types'
import type { PracticeKind } from './PracticePanel'

/** How many dots Punish shows: the punishes done most recently and the one in hand. */
const PUNISH_DOTS = 12

/**
 * The session plan as dots (practice-fork spec "8. Screen and components": the header, only where the side panels
 * are not; there the session list has the plan): one per planned line,
 * its state by colour and shape, the line's name as its label. A line back after a slip is a dashed dot. In
 * Punish: the punishes done and the one in hand.
 */
export function PlanDots({ tree, kind, plan: whole }: { tree: OpeningTree; kind: PracticeKind; plan: PlanEntry[] }) {
  // A plan of lines is bounded; Punish's list grows with the session, so its dots show the latest only.
  const plan = kind === 'punish' ? whole.slice(-PUNISH_DOTS) : whole
  if (plan.length === 0) return null
  return (
    <ol className="plan-dots" data-testid="plan-dots" aria-label={kind === 'punish' ? 'This session’s punishes' : 'This session’s lines'}>
      {plan.map((entry, i) => {
        const name = practiceName(tree, kind, entry.leafId)?.display ?? tree.name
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
