/** `#/learn/<id>` for an id that isn't an available opening. */
export function NotFound() {
  return (
    <div className="simple-page" data-testid="not-found">
      <header className="simple-page-top">
        <a href="#/" className="brand" data-testid="brand-link">
          Chess <em>Tree</em>
        </a>
      </header>
      <main className="simple-page-body">
        <h1>Opening not found</h1>
        <p>That opening isn't here yet.</p>
        <a href="#/openings" className="btn-primary">
          Openings
        </a>
      </main>
    </div>
  )
}
