import { Component } from 'react'
import type { ReactNode } from 'react'

/**
 * A failed opening load. Retry reloads the page: the browser caches a failed chunk import (re-importing the
 * same URL fails without a request), and after a redeploy only a fresh index.html knows the new chunk names.
 */
export function LoadError() {
  return (
    <div className="load-error" data-testid="load-error">
      Couldn't load this opening.{' '}
      <button type="button" data-testid="load-retry" onClick={() => location.reload()}>
        Retry
      </button>
    </div>
  )
}

interface ErrorBoundaryProps {
  children: ReactNode
  fallback?: ReactNode // default: <LoadError/>
}

/** Catches render errors below it (e.g. a rejected `use(loadOpening(id))`) and renders `fallback` instead. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return this.props.fallback === undefined ? <LoadError /> : this.props.fallback
  }
}
