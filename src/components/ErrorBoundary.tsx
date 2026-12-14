import { Component } from 'react'
import type { ReactNode } from 'react'
import { LoadFailure } from '../loadFailure'
import { reloadingForUpdate } from '../pwa/register'
import { SiteHeader } from './SiteHeader'
import type { SiteSection } from './SiteHeader'

/**
 * A failed load (an opening's data or code, or a page's chunk). Retry reloads the page: the browser caches a
 * failed chunk import (re-importing the same URL fails without a request), and after a redeploy only a fresh
 * index.html knows the new chunk names.
 */
export function LoadError({ what = 'this opening' }: { what?: string }) {
  return (
    <div className="load-error" data-testid="load-error">
      <p>Couldn't load {what}.</p>
      <div className="error-actions">
        <button type="button" className="text-button" data-testid="load-retry" onClick={() => location.reload()}>
          Retry
        </button>
      </div>
    </div>
  )
}

/** Anything else that broke the page while it was drawn: say so, and offer a reload or the way home. */
export function RenderError() {
  return (
    <div className="render-error" data-testid="render-error" role="alert">
      <p>Something went wrong on this page.</p>
      <div className="error-actions">
        <button type="button" className="text-button" onClick={() => location.reload()}>
          Reload
        </button>
        <a className="text-button" href="#/">
          Home
        </a>
      </div>
    </div>
  )
}

interface ErrorBoundaryProps {
  children: ReactNode
  fallback?: ReactNode // for every error; default: <LoadError/> for a LoadFailure, else <RenderError/>
  /** What a LoadFailure failed to load, in LoadError's line ("Couldn't load {loads}."); default "this opening". */
  loads?: string
  /**
   * A route's boundary: the default fallback sits under the site header, this section marked, so a failed page is
   * never a dead end (an installed app offline has no browser bar to leave it by).
   */
  section?: SiteSection
}

/**
 * Catches errors below it while rendering: a rejected `use(loadOpening(id))` (a LoadFailure) or a page that
 * threw while drawing, and renders the fallback that tells which.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, { failed: 'load' | 'render' | null }> {
  state = { failed: null as 'load' | 'render' | null }

  static getDerivedStateFromError(error: unknown) {
    return { failed: error instanceof LoadFailure ? 'load' : 'render' }
  }

  render() {
    const { failed } = this.state
    if (failed === null) return this.props.children
    if (this.props.fallback !== undefined) return this.props.fallback
    // A file a newer version took away: the page is already loading again in that version (decisions #19).
    const fallback = failed === 'render' ? <RenderError /> : reloadingForUpdate() ? null : <LoadError what={this.props.loads} />
    if (this.props.section === undefined) return fallback
    return (
      <div className="error-page">
        <SiteHeader current={this.props.section} />
        <main>{fallback}</main>
      </div>
    )
  }
}
