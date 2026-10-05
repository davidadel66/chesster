import { Suspense, lazy, use } from 'react'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Landing } from './components/Landing'
import { NotFound } from './components/NotFound'
import { OpeningDataContext, loadOpening } from './data/registry'
import { AVAILABLE } from './openings'
import type { OpeningId } from './openings'
import { useRoute } from './route'

// Its own chunk: the landing and the study app never load the gallery.
const Gallery = lazy(() => import('./gallery/Gallery'))

const isAvailable = (id: string): id is OpeningId => (AVAILABLE as string[]).includes(id)

/** Suspends until the opening's data has loaded, then provides it to the study app. */
function LearnRoute({ id }: { id: OpeningId }) {
  const data = use(loadOpening(id))
  return (
    <OpeningDataContext.Provider value={data}>
      <App />
    </OpeningDataContext.Provider>
  )
}

const loading = <div data-testid="loading">Loading…</div>

/**
 * Hash routing: `#/learn/<id>` (or `#/italian`) is the study app, `#/openings` (White) or `#/openings/black`
 * the gallery, else the landing. Gallery stays mounted across a side switch, so it keeps the level.
 */
export function Root() {
  const route = useRoute()
  if (route.name === 'openings')
    return (
      <ErrorBoundary>
        <Suspense fallback={loading}>
          <Gallery side={route.side} />
        </Suspense>
      </ErrorBoundary>
    )
  if (route.name === 'landing') return <Landing />
  const id = route.openingId
  if (!isAvailable(id)) return <NotFound />
  return (
    <ErrorBoundary key={id}>
      <Suspense fallback={loading}>
        <LearnRoute key={id} id={id} />
      </Suspense>
    </ErrorBoundary>
  )
}
