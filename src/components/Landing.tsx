import { Suspense, lazy } from 'react'
import { loadOpening } from '../data/registry'
import { HeroBoard } from '../landing/HeroBoard'
import { StorySection } from '../landing/StorySection'
import { OPENINGS } from '../openings'
import type { OpeningConfig } from '../openings'
import { ErrorBoundary } from './ErrorBoundary'

// §01 → footer: one lazy chunk, so the hero paints first (design-v2 §4.5).
const StoryBelowFold = lazy(() => import('../landing/StoryBelowFold'))

const ITALIAN = OPENINGS.find((o) => o.id === 'italian') as OpeningConfig

/** Landing page (`#/`): the sticky nav, the hero with its looping board, then the story sections. */
export function Landing() {
  void loadOpening('italian') // start the §02/§03 data load now (cached, so re-renders reuse it)
  return (
    <div className="landing" data-testid="landing">
      <header className="landing-nav" data-testid="landing-nav">
        <a href="#/" className="brand" data-testid="brand">
          Chess <em>Tree</em>
        </a>
        <nav className="landing-nav-links">
          <a href="#/openings" className="landing-nav-link" data-testid="nav-openings">
            Openings
          </a>
          <a href="#/games" className="landing-nav-link" data-testid="nav-games">
            Games
          </a>
          <a href="#/profile" className="landing-nav-link" data-testid="nav-profile">
            Profile
          </a>
          <a href="#/progress" className="landing-nav-link" data-testid="nav-progress">
            Progress
          </a>
          <a href="#/openings" className="btn-primary" data-testid="nav-start">
            Start learning
          </a>
        </nav>
      </header>

      <main>
        <StorySection name="hero" className="hero">
          {() => (
            <>
              <div className="hero-text reveal">
                <span className="eyebrow-pill">Both sides · real games · engine-checked</span>
                <h1 data-testid="landing-title" className="hero-title">
                  Learn chess openings the way they’re <em>actually played</em>.
                </h1>
                <p className="hero-sub">
                  See every reply your opponents really make at your level, understand why each move works, then drill it
                  until it’s automatic.
                </p>
                <div className="hero-ctas">
                  <a href="#/openings" className="btn-primary btn-large btn-hero" data-testid="cta-start">
                    Explore openings →
                  </a>
                  <a href="#/learn/italian" className="btn-secondary btn-large" data-testid="cta-italian">
                    Start with the Italian
                  </a>
                </div>
              </div>
              <div className="reveal reveal-visual">
                <HeroBoard config={ITALIAN} />
              </div>
            </>
          )}
        </StorySection>

        <ErrorBoundary fallback={null}>
          <Suspense fallback={<div className="story-loading" data-testid="story-loading" />}>
            <StoryBelowFold />
          </Suspense>
        </ErrorBoundary>
      </main>
    </div>
  )
}
