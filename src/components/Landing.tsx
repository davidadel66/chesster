import { Suspense, lazy, useState } from 'react'
import { loadOpening } from '../data/registry'
import { HeroBoard } from '../landing/HeroBoard'
import { StorySection } from '../landing/StorySection'
import { AVAILABLE, OPENINGS } from '../openings'
import type { OpeningConfig } from '../openings'
import { dueTotal, hasPractised, lastPractisedOpening, reviewTarget } from '../progress/progress'
import type { Progress } from '../progress/progress'
import { learnHash, startHash } from '../route'
import { ErrorBoundary } from './ErrorBoundary'
import { SiteHeader } from './SiteHeader'

// §01 → footer: one lazy chunk, so the hero paints first (design-v2 §4.5).
const StoryBelowFold = lazy(() => import('../landing/StoryBelowFold'))

const ITALIAN = OPENINGS.find((o) => o.id === 'italian') as OpeningConfig

/**
 * The landing's one call to action (ui-ux 4.1): with nothing practised, "Start learning" to the first run (ui-ux 18);
 * with moves due, "Review · N due" (N across your openings, as on Progress) to Practice on the opening with the most
 * due; else "Start learning" to the study app on the opening you practised last, else the Italian.
 */
function startAction(progress: Progress, now: number): { href: string; label: string } {
  if (!hasPractised(progress)) return { href: startHash(), label: 'Start learning' }
  const target = reviewTarget(progress, now, AVAILABLE)
  if (target !== null) return { href: learnHash(target.openingId, undefined, 'practice'), label: `Review · ${dueTotal(progress, now)} due` }
  return { href: learnHash(lastPractisedOpening(progress, AVAILABLE) ?? 'italian'), label: 'Start learning' }
}

/**
 * Landing page (`#/`): the sticky nav, the hero with its looping board, then the story sections. Its one
 * call to action (`startAction`) is in the nav and the hero.
 */
export function Landing({ progress }: { progress: Progress }) {
  const [now] = useState(Date.now) // fixed per visit: the page remounts on every route change
  const start = startAction(progress, now)
  void loadOpening('italian') // start the §02/§03 data load now (cached, so re-renders reuse it)
  return (
    <div className="landing" data-testid="landing">
      <SiteHeader
        current={null}
        testId="landing-nav"
        end={
          <a href={start.href} className="btn-primary" data-testid="nav-start">
            {start.label}
          </a>
        }
      />

      <main>
        <StorySection name="hero" className="hero">
          {() => (
            <>
              <div className="hero-text reveal">
                <span className="eyebrow">Both sides · real games · engine-checked</span>
                <h1 data-testid="landing-title" className="hero-title">
                  Learn chess openings the way they’re <em>actually played</em>.
                </h1>
                <p className="hero-sub">
                  See every reply your opponents really make, understand why each move works, then drill it
                  until it’s automatic.
                </p>
                <div className="hero-ctas">
                  <a href={start.href} className="btn-primary btn-large btn-hero" data-testid="cta-start">
                    {start.label}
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
