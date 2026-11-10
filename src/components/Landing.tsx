import { Suspense, lazy } from 'react'
import { loadOpening } from '../data/registry'
import { HeroBoard } from '../landing/HeroBoard'
import { StorySection } from '../landing/StorySection'
import { AVAILABLE, OPENINGS } from '../openings'
import type { OpeningConfig } from '../openings'
import { lastPractisedOpening } from '../progress/progress'
import type { Progress } from '../progress/progress'
import { learnHash } from '../route'
import { ErrorBoundary } from './ErrorBoundary'
import { SiteHeader } from './SiteHeader'

// §01 → footer: one lazy chunk, so the hero paints first (design-v2 §4.5).
const StoryBelowFold = lazy(() => import('../landing/StoryBelowFold'))

const ITALIAN = OPENINGS.find((o) => o.id === 'italian') as OpeningConfig

/**
 * Landing page (`#/`): the sticky nav, the hero with its looping board, then the story sections. Its one
 * call to action, "Start learning", opens the study app on the opening you practised last, else the Italian.
 */
export function Landing({ progress }: { progress: Progress }) {
  const startHref = learnHash(lastPractisedOpening(progress, AVAILABLE) ?? 'italian')
  void loadOpening('italian') // start the §02/§03 data load now (cached, so re-renders reuse it)
  return (
    <div className="landing" data-testid="landing">
      <SiteHeader
        current={null}
        variant="landing"
        testId="landing-nav"
        end={
          <a href={startHref} className="btn-primary" data-testid="nav-start">
            Start learning
          </a>
        }
      />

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
                  <a href={startHref} className="btn-primary btn-large btn-hero" data-testid="cta-start">
                    Start learning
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
