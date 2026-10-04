import { Suspense } from 'react'
import { loadOpening } from '../data/registry'
import { ErrorBoundary } from './ErrorBoundary'
import { LandingDemo } from './LandingDemo'

const FEATURES = [
  {
    title: 'Real games',
    text: "Up to 5 replies you'll actually face at every move, from Lichess games at your rating level.",
  },
  { title: 'Engine-checked', text: "Stockfish 19 vets every move you learn, and the eval bar shows who's better." },
  {
    title: 'Practice',
    text: 'Play White while the app answers like real opponents do — by how often each move is played.',
  },
]

/** Landing page (`#/`): pitch, a live demo board, features, and the way into the study app. */
export function Landing() {
  void loadOpening('italian') // start the demo's data load now (cached, so re-renders reuse it)
  return (
    <div className="landing" data-testid="landing">
      <header className="landing-top">
        <span className="brand" data-testid="brand">
          Chess <em>Tree</em>
        </span>
        <a href="#/italian" className="btn-primary" data-testid="nav-start">
          Start learning
        </a>
      </header>

      <main className="landing-hero">
        <div className="landing-pitch">
          <h1 data-testid="landing-title">Learn chess openings the way they're really played</h1>
          <p>
            Chess Tree maps the most likely replies at every move from millions of real Lichess games, checks every
            move you learn with Stockfish, and lets you practice each branch until it sticks.
          </p>
          <a href="#/italian" className="btn-primary btn-large" data-testid="cta-start">
            Start with the Italian Game →
          </a>
        </div>
        {/* A failed demo load renders nothing rather than taking the landing down. */}
        <ErrorBoundary fallback={null}>
          <Suspense fallback={null}>
            <LandingDemo />
          </Suspense>
        </ErrorBoundary>
      </main>

      <section className="features">
        {FEATURES.map((f) => (
          <article key={f.title} data-testid="feature">
            <h3>{f.title}</h3>
            <p>{f.text}</p>
          </article>
        ))}
      </section>

      <footer className="landing-footer">Move data: Lichess opening explorer · Engine: Stockfish 19</footer>
    </div>
  )
}
