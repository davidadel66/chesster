import type { ReactNode } from 'react'
import type { PracticeName } from '../practice/names'
import type { PlanRow } from '../practice/plan'
import type { PlanEntry } from '../practice/session'
import { Unbroken } from './Unbroken'

/** One row of the session list: a line (or punish) by name, with its latest state (`planRows`). */
export interface SessionRow extends PlanRow {
  name: PracticeName
}

const RADIUS = 17
const AROUND = 2 * Math.PI * RADIUS

/** Today's goal as a ring: "{n} of {goal} today". */
function GoalRing({ reviews, goal }: { reviews: number; goal: number }) {
  const share = Math.min(1, reviews / goal)
  return (
    <div className="goal-ring" data-testid="practice-goal">
      <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
        <circle className="goal-ring-track" cx="22" cy="22" r={RADIUS} />
        {share > 0 && (
          <circle className="goal-ring-fill" cx="22" cy="22" r={RADIUS} strokeDasharray={`${AROUND * share} ${AROUND}`} transform="rotate(-90 22 22)" />
        )}
      </svg>
      <span>
        <b>{reviews}</b> of {goal} today
      </span>
    </div>
  )
}

function Mark({ state }: { state: PlanEntry['state'] }) {
  if (state !== 'clean') return <span className="session-mark" data-state={state} aria-hidden="true" />
  return (
    <svg className="session-check" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="8" />
      <path d="M4.5 8.3l2.3 2.3 4.7-5" />
    </svg>
  )
}

interface SessionPanelProps {
  /** The Lines / Punish toggle. */
  toggle: ReactNode
  today: { reviews: number; goal: number }
  /** What heads the list: the chapter picker (the session's scope); null for the "Session" label (Punish). */
  listHead: ReactNode
  rows: SessionRow[]
}

/** The session (practice-fork spec §8; the right panel): the toggle, today's goal, and the session's lines by name. */
export function SessionPanel({ toggle, today, listHead, rows }: SessionPanelProps) {
  return (
    <aside className="practice-rail practice-rail--session" data-testid="practice-session" aria-label="Session and today’s goal">
      {toggle}
      <GoalRing reviews={today.reviews} goal={today.goal} />
      {listHead ?? (rows.length > 0 && <h3>Session</h3>)}
      {rows.length > 0 && (
        <ol className="session-lines" aria-label="This session’s lines">
          {rows.map((row) => (
            <li
              key={row.leafId}
              data-testid="session-line"
              data-leaf={row.leafId}
              data-state={row.state}
              data-again={row.again || undefined}
              aria-current={row.state === 'now' ? 'step' : undefined}
            >
              <Mark state={row.state} />
              <span className="session-line-name">
                <Unbroken text={row.name.title} />
                {row.name.replies.length > 0 && (
                  <i>
                    {' · '}
                    <Unbroken text={row.name.replies.join(' · ')} />
                  </i>
                )}
                <span className="visually-hidden">, {row.state}</span>
              </span>
              {row.again && (
                <small className="session-again">
                  <span className="visually-hidden">, </span>again
                </small>
              )}
            </li>
          ))}
        </ol>
      )}
    </aside>
  )
}
