/** Landing page (`#/`). Minimal for now: brand and the two links into the study app. */
export function Landing() {
  return (
    <div className="landing" data-testid="landing">
      <header className="landing-top">
        <span className="brand" data-testid="brand">
          Chess Tree
        </span>
        <a href="#/italian" className="btn-primary" data-testid="nav-start">
          Start learning
        </a>
      </header>
      <main className="landing-hero">
        <a href="#/italian" className="btn-primary btn-large" data-testid="cta-start">
          Start with the Italian Game →
        </a>
      </main>
    </div>
  )
}
