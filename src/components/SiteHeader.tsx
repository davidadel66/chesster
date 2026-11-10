import type { ReactNode } from 'react'
import { AccountChip } from './AccountChip'

/** The part of the site a page belongs to; the study app and both gallery routes are 'openings'. */
export type SiteSection = 'openings' | 'progress' | 'games' | 'profile'

const LINKS: { section: SiteSection; label: string; href: string }[] = [
  { section: 'openings', label: 'Openings', href: '#/openings' },
  { section: 'progress', label: 'Progress', href: '#/progress' },
  { section: 'games', label: 'Games', href: '#/games' },
]

interface SiteHeaderProps {
  /** The section this page is in (its link is marked as the current page); null on the landing and not-found. */
  current: SiteSection | null
  /** The look: the study app's bar (default), the gallery's, the landing's sticky nav, or a simple page's plain row. */
  variant?: 'gallery' | 'landing' | 'plain'
  testId?: string
  /** Page controls after the account chip (the streak, the mode toggle, the landing's button). */
  end?: ReactNode
  /** Page controls in the centre (the opening's name and level, the gallery's side and level). */
  children?: ReactNode
}

/**
 * The one header of every page: the brand, then Openings · Progress · Games in that order everywhere (the
 * current page's link marked), the page's own controls, and the account chip.
 */
export function SiteHeader({ current, variant, testId, end, children }: SiteHeaderProps) {
  return (
    <header className={variant ? `app-header app-header--${variant}` : 'app-header'} data-testid={testId}>
      <nav className="header-start" aria-label="Site">
        <a href="#/" className="brand" data-testid="brand-link">
          e4<em>pawn</em>
        </a>
        {LINKS.map((l) => (
          <a
            key={l.section}
            href={l.href}
            className="nav-link"
            data-testid={`nav-${l.section}`}
            aria-current={l.section === current ? 'page' : undefined}
          >
            {l.label}
          </a>
        ))}
      </nav>
      <div className="header-centre">{children}</div>
      <div className="header-end">
        <AccountChip current={current === 'profile'} />
        {end}
      </div>
    </header>
  )
}
