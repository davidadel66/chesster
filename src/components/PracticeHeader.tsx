import type { ReactNode } from 'react'
import type { PracticeName } from '../practice/names'
import type { PracticeKind } from './PracticePanel'
import { SheetName } from './SessionSheet'
import { Unbroken } from './Unbroken'

/** What Practice runs: lines, punishes, or a master game to guess the moves of (ui-ux 25). */
export type PracticeMode = PracticeKind | 'masters'

interface KindToggleProps {
  kind: PracticeMode
  /** The opening has master games: Masters is offered. */
  masters: boolean
  onChange: (kind: PracticeMode) => void
}

/** Lines / Punish (/ Masters): at the top of the session panel, in the header row when there are no side panels. */
export function KindToggle({ kind, masters, onChange }: KindToggleProps) {
  const option = (value: PracticeMode, label: string) => (
    <button type="button" data-testid={`practice-kind-${value}`} aria-pressed={kind === value} onClick={() => kind !== value && onChange(value)}>
      {label}
    </button>
  )
  return (
    <div className="button-group practice-kind" role="group" aria-label="What to practise">
      {option('lines', 'Lines')}
      {option('punish', 'Punish')}
      {masters && option('masters', 'Masters')}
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
  /** Where the side panels are not: the chapter picker, the dots and the toggle, on rows under the name. */
  children?: ReactNode
  /**
   * On a phone (ui-ux 19): the name is the button that opens the session's sheet; with no line to name, `label`
   * stands in for it, so the sheet is always one tap away.
   */
  sheet?: { open: boolean; onOpen: () => void; id: string; label: string }
}

/**
 * The line above the board (practice-fork spec §8): its name in the serif face, in full, with "again" on a retry
 * and the family small when it is not the chapter's name. Nothing else at desktop width.
 */
export function PracticeHeader({ kind, name, no, again, children, sheet }: PracticeHeaderProps) {
  const opens = (text: ReactNode) => (sheet === undefined ? text : <SheetName open={sheet.open} onOpen={sheet.onOpen} sheetId={sheet.id}>{text}</SheetName>)
  return (
    <header className="practice-head">
      {name === null && sheet !== undefined && (
        <div className="practice-head-name">
          <h2 className="practice-line-name" data-testid="practice-line-name">
            {opens(sheet.label)}
          </h2>
        </div>
      )}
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
          <h2 className="practice-line-name" data-testid="practice-line-name">
            {opens(<Unbroken text={name.display} />)}
          </h2>
          {again && (
            <small className="practice-line-again" data-testid="practice-line-again">
              again
            </small>
          )}
        </div>
      )}
      {children && <div className="practice-head-end">{children}</div>}
    </header>
  )
}
