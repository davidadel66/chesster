import type { ReactNode } from 'react'
import { AccountChip } from './AccountChip'

/** The part of the site a page belongs to; the study app and both gallery routes are 'openings'. */
export type SiteSection = 'openings' | 'progress' | 'games' | 'profile'

const LINKS: { section: SiteSection; label: string; href: string }[] = [
  { section: 'openings', label: 'Openings', href: '#/openings' },
  { section: 'progress', label: 'Progress', href: '#/progress' },
  { section: 'games', label: 'My Games', href: '#/games' },
]

interface SiteHeaderProps {
  /**
   * The section this page is in (its link is marked as the current page); null off the three sections (the landing,
   * the first run, credits, not found). The compact header has no links, so it doesn't read it.
   */
  current: SiteSection | null
  testId?: string
  /** Page controls after the account chip (the streak, the mode toggle, the landing's button). */
  end?: ReactNode
  /** Page controls in the centre (the opening's name and side, the gallery's side). */
  children?: ReactNode
  /**
   * The short header of Practice and the bot game on a phone (ui-ux 19, ADR 0017): one row of the brand, the
   * centre and the end slot; no links and no account chip (the brand and Explore lead out).
   */
  compact?: boolean
}

/**
 * The one header of every page: the brand, then Openings · Progress · My Games in that order everywhere (the
 * current page's link marked), the page's own controls, and the account chip. It looks and sits the same on
 * every page (one geometry in App.css; e2e/header.spec.ts compares the boxes). Between 721 and 1099px a page with
 * a centre puts the centre and its own controls (`header-tools`) on a second row. `compact` is the one exception:
 * Practice on a phone, where the board needs the height.
 */
export function SiteHeader({ current, testId, end, children, compact = false }: SiteHeaderProps) {
  const brand = (
    <a href="#/" className="brand" data-testid="brand-link">
      chess<em>ter</em>
    </a>
  )
  if (compact)
    return (
      <header className="app-header app-header--compact" data-testid={testId}>
        {brand}
        <div className="compact-centre">{children}</div>
        <div className="compact-end">{end}</div>
      </header>
    )
  return (
    <header className="app-header" data-testid={testId}>
      <nav className="header-start" aria-label="Site">
        {brand}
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
        {end !== undefined && <div className="header-tools">{end}</div>}
      </div>
    </header>
  )
}
