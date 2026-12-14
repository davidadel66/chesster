import type { ReactNode } from 'react'
import type { OpeningConfig, Side } from '../openings'
import { ModeToggle } from './ModeToggle'
import { SideMark } from './SideMark'
import { SiteHeader } from './SiteHeader'
import type { SiteSection } from './SiteHeader'
import { usePhone } from './useWide'

// The loading shells (ui-ux 20): what a lazy page shows while its chunk (and, for the study app, the opening's
// data) arrives, in place of "Loading…". The page's own header, then its layout drawn as placeholders that shimmer
// (still under reduced motion), the board where the board will be, so the page lands on it without a jump. Each
// keeps `data-testid="loading"`. The header's controls are drawn as they will be, inert, so it keeps its height.

interface ShellProps {
  section: SiteSection | null
  className: string
  centre?: ReactNode
  end?: ReactNode
  /** Practice's short header on a phone (ui-ux 19). */
  compact?: boolean
  children?: ReactNode
}

function Shell({ section, className, centre, end, compact, children }: ShellProps) {
  return (
    <div className={className} data-testid="loading" aria-busy="true">
      <SiteHeader current={section} end={end} compact={compact}>
        {centre}
      </SiteHeader>
      <p className="visually-hidden" role="status">
        Loading…
      </p>
      {children}
    </div>
  )
}

/** A two-way toggle as it will be drawn, inert: no clicks, no focus, out of the accessibility tree. */
function InertToggle({ labels, pressed, mode = false }: { labels: [string, string]; pressed: 0 | 1; mode?: boolean }) {
  return (
    <div className={mode ? 'button-group button-group--mode' : 'button-group'} inert>
      {labels.map((label, i) => (
        <button key={label} type="button" aria-pressed={i === pressed}>
          {label}
        </button>
      ))}
    </div>
  )
}

const sideName = (side: Side) => (side === 'white' ? 'White' : 'Black')

/** The study app's shell: the opening in the header, and Explore's or Practice's board where it will be. */
export function StudyShell({ opening, practice }: { opening: OpeningConfig; practice: boolean }) {
  // Practice on a phone has its short header (ui-ux 19): the name alone, the icon toggle and the gear's place.
  const compact = usePhone() && practice
  const centre = (
    <>
      <span className="loading-title">{opening.name}</span>
      {!compact && (
        <span className="side-chip">
          <SideMark side={opening.learner} />
          as {sideName(opening.learner)}
        </span>
      )}
    </>
  )
  const end = compact ? (
    <div className="compact-end" inert>
      <ModeToggle mode="practice" onChange={() => {}} icons />
      <span className="loading-gear" />
    </div>
  ) : (
    <InertToggle labels={['Explore', 'Practice']} pressed={practice ? 1 : 0} mode />
  )
  const board = <span className="skeleton loading-board" data-testid="loading-board" />
  return (
    <Shell section="openings" className={compact ? 'app app--compact loading-shell' : 'app loading-shell'} centre={centre} end={end} compact={compact}>
      {practice ? (
        <main className="app-body app-body--drill">
          <div className="loading-drill">
            <div className="loading-drill-main">
              <span className="loading-drill-head" />
              {board}
            </div>
          </div>
        </main>
      ) : (
        <main className="app-body app-body--explore">
          <div className="loading-tree" />
          <section className="study">
            <div className="study-bar loading-study-bar" />
            <div className="board-area">
              <span className="skeleton loading-eval" />
              {board}
            </div>
          </section>
          <div className="loading-side" />
        </main>
      )}
    </Shell>
  )
}

/** The gallery's shell: the stage's backdrop, and the stats column as a few placeholder lines. */
export function GalleryShell({ side }: { side: Side }) {
  return (
    <Shell
      section="openings"
      className="gallery loading-shell"
      centre={<InertToggle labels={['White', 'Black']} pressed={side === 'white' ? 0 : 1} />}
    >
      <div className="gallery-body">
        <div className="g-stage" data-testid="loading-stage" />
        <div className="g-stats" data-testid="loading-stats">
          <div className="loading-lines">
            <span className="skeleton loading-line loading-line--eyebrow" />
            <span className="skeleton loading-line loading-line--title" />
            <span className="skeleton loading-line loading-line--short" />
          </div>
          <div className="loading-lines loading-lines--text">
            <span className="skeleton loading-line" />
            <span className="skeleton loading-line loading-line--short" />
          </div>
        </div>
      </div>
    </Shell>
  )
}

/** Any other lazy page (My Games, Profile): its header, its section marked, over an empty page. */
export function PageShell({ section }: { section: SiteSection }) {
  return <Shell section={section} className="app loading-shell" />
}
