import type { ReactNode } from 'react'
import type { PracticeName } from '../practice/names'
import type { PracticeKind } from './PracticePanel'

/** Lines / Punish: at the top of the session panel, in the header row when there are no side panels. */
export function KindToggle({ kind, onChange }: { kind: PracticeKind; onChange: (kind: PracticeKind) => void }) {
  return (
    <div className="button-group practice-kind" role="group" aria-label="What to practise">
      <button type="button" data-testid="practice-kind-lines" aria-pressed={kind === 'lines'} onClick={() => kind !== 'lines' && onChange('lines')}>
        Lines
      </button>
      <button type="button" data-testid="practice-kind-punish" aria-pressed={kind === 'punish'} onClick={() => kind !== 'punish' && onChange('punish')}>
        Punish
      </button>
    </div>
  )
}

interface PracticeHeaderProps {
  kind: PracticeKind
  /** The line or punish in hand (or just completed); null when the session has none. */
  name: PracticeName | null
  /** Its number in the session, for screen readers ("Line 2"). */
  no: number
  /** A line back after a slip. */
  again: boolean
  /** The dots, and the toggle when it lives here. */
  children: ReactNode
}

/** One line above the board (practice-fork spec §8): the family small, the name in the serif face, "again", the dots. */
export function PracticeHeader({ kind, name, no, again, children }: PracticeHeaderProps) {
  return (
    <header className="practice-head">
      {name !== null && (
        <div className="practice-head-name">
          {name.context && (
            <small className="practice-line-context" data-testid="practice-line-context">
              {name.context}
            </small>
          )}
          <span className="visually-hidden" data-testid="practice-line-no">
            {kind === 'punish' ? 'Punish' : 'Line'} {no}
          </span>
          <h2 className="practice-line-name" data-testid="practice-line-name" title={name.display}>
            {name.display}
          </h2>
          {again && (
            <small className="practice-line-again" data-testid="practice-line-again">
              again
            </small>
          )}
        </div>
      )}
      <div className="practice-head-end">{children}</div>
    </header>
  )
}
