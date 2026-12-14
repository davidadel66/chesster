import type { ReactNode } from 'react'
import type { OpeningConfig, Side } from '../openings'
import { ModeToggle } from './ModeToggle'
import { SideMark } from './SideMark'
import { SiteHeader } from './SiteHeader'
import type { SiteSection } from './SiteHeader'
import { usePhone, useWide } from './useWide'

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

/**
 * A segmented control drawn as it will be, inert (no clicks, no focus, out of the accessibility tree): the gallery's
 * White / Black and Practice's Lines / Punish / Masters, whose own components live in the chunks this shell stands in for.
 */
function InertToggle({ labels, pressed, className = 'button-group' }: { labels: string[]; pressed: number; className?: string }) {
  return (
    <div className={className} inert>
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
  const phone = usePhone()
  const wide = useWide()
  // Practice on a phone has its short header (ui-ux 19): the name alone, the icon toggle and the gear's place.
  const compact = phone && practice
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
  // The mode toggle, then the settings gear's place.
  const end = (
    <>
      <ModeToggle mode={practice ? 'practice' : 'explore'} onChange={() => {}} icons={compact} inert />
      <span className="loading-gear" />
    </>
  )
  const board = <span className="skeleton loading-board" data-testid="loading-board" />
  // Without the side panels, Practice's header has rows under the line's name (the chapter, the plan's dots and
  // Lines / Punish, wrapping as they will): their places, unseen, so the board lands where its block was. A phone's
  // header holds only the name and the dots.
  const head =
    !wide && !phone ? (
      <div className="practice-head loading-drill-head">
        <span className="loading-head-name" />
        <div className="practice-head-end">
          <span className="loading-chapter" />
          <span className="loading-dots" />
          <InertToggle className="button-group practice-kind" labels={['Lines', 'Punish', 'Masters']} pressed={0} />
        </div>
      </div>
    ) : (
      <span className="loading-drill-head" />
    )
  return (
    <Shell section="openings" className={compact ? 'app app--compact loading-shell' : 'app loading-shell'} centre={centre} end={end} compact={compact}>
      {practice ? (
        <main className="app-body app-body--drill">
          <div className="loading-drill">
            <div className="loading-drill-main">
              {head}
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
