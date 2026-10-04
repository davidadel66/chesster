import { AVAILABLE, openingById } from '../openings'

/** `#/openings` until the gallery lands: one link per available opening. */
export function OpeningsPlaceholder() {
  return (
    <div className="simple-page" data-testid="openings-placeholder">
      <header className="landing-top">
        <a href="#/" className="brand" data-testid="brand-link">
          Chess Tree
        </a>
      </header>
      <main className="simple-page-body">
        <h1>Openings</h1>
        <ul className="opening-links">
          {AVAILABLE.map((id) => (
            <li key={id}>
              <a href={`#/learn/${id}`} data-testid={`opening-link-${id}`}>
                {openingById(id)?.name}
              </a>
            </li>
          ))}
        </ul>
      </main>
    </div>
  )
}
