import { Suspense, useState } from 'react'
import type { ReactNode } from 'react'
import { ErrorBoundary } from '../components/ErrorBoundary'
import stats from '../data/openings.stats.json'
import { OPENINGS } from '../openings'
import type { OpeningConfig, Side } from '../openings'
import { openingsHash } from '../route'
import { openingStats } from '../tree/stats'
import { BranchTree } from './BranchTree'
import { EngineShowcase } from './EngineShowcase'
import { OpeningsStrip, SideToggle } from './OpeningsStrip'
import { PracticeDemo } from './PracticeDemo'
import { SectionText, StorySection } from './StorySection'

const ITALIAN = OPENINGS.find((o) => o.id === 'italian') as OpeningConfig

/** Renders `children` only once the opening's data has loaded; a failed load leaves the slot empty. */
function WithData({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary fallback={null}>
      <Suspense fallback={null}>{children}</Suspense>
    </ErrorBoundary>
  )
}

/** Everything below the hero (§01–§03, the openings strip, the footer): one lazy chunk (design-v2 §4.5). */
export default function StoryBelowFold() {
  const branches = openingStats(stats, 'italian')?.branches ?? []
  const [side, setSide] = useState<Side>('white')
  return (
    <>
      <StorySection name="branches" className="story-branches">
        {(active) => (
          <>
            <div className="story-head">
              <div className="story-text reveal">
                <SectionText eyebrow="01 · Real games" title="Every branch you’ll" italic="actually face">
                  {null}
                </SectionText>
              </div>
              <p className="story-body reveal">
                Built from millions of real games, so you learn the replies that show up on your board, ranked by how
                often they’re played.
              </p>
            </div>
            <div className="tree-showcase reveal reveal-visual">
              <BranchTree config={ITALIAN} branches={branches} active={active} />
            </div>
          </>
        )}
      </StorySection>

      <StorySection name="engine" className="story-split story-engine">
        {(active) => (
          <>
            <div className="story-text reveal">
              <SectionText eyebrow="02 · Engine-checked" title="Stockfish checks" italic="every move">
                <p className="story-body">
                  Popular isn’t always good. Every line is verified by the engine, and each move comes with a short note on
                  the idea behind it, so you remember the why, not just the what.
                </p>
              </SectionText>
            </div>
            <div className="reveal reveal-visual">
              <WithData>
                <EngineShowcase config={ITALIAN} active={active} />
              </WithData>
            </div>
          </>
        )}
      </StorySection>

      <StorySection name="practice" className="story-split story-practice">
        {(active) => (
          <>
            <div className="story-text reveal">
              <SectionText eyebrow="03 · Practice" title="Drill it until" italic="it sticks">
                <p className="story-body">
                  Play your side from memory against the replies people really make. Miss a move and you’ll see the right
                  one, then the line comes back until you get it.
                </p>
              </SectionText>
            </div>
            <div className="reveal reveal-visual">
              <WithData>
                <PracticeDemo config={ITALIAN} active={active} />
              </WithData>
            </div>
          </>
        )}
      </StorySection>

      <StorySection name="openings" className="story-openings">
        {() => (
          <>
            <div className="story-centre reveal">
              <SectionText title="Your openings," italic="both sides." after="">
                <p className="story-body">One tree per opening, from games at every rating.</p>
              </SectionText>
            </div>
            <div className="reveal reveal-visual story-openings-body">
              <SideToggle side={side} onChange={setSide} />
              <OpeningsStrip side={side} />
              <a href={openingsHash(side)} className="cta-openings" data-testid="cta-openings">
                See all openings →
              </a>
            </div>
          </>
        )}
      </StorySection>

      <footer className="landing-footer">
        <span>
          <span className="footer-brand">
            chess<em>ter</em>
          </span>{' '}
          · Game data from Lichess. Analysis by Stockfish.
        </span>
        <span className="footer-links">
          <a href="#/openings">Openings</a>
          <a href="#/credits">Credits</a>
          <span>© 2026</span>
        </span>
      </footer>
    </>
  )
}
