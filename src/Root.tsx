import { Suspense, use } from 'react'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Landing } from './components/Landing'
import { NotFound } from './components/NotFound'
import { OpeningsPlaceholder } from './components/OpeningsPlaceholder'
import { OpeningDataContext, loadOpening } from './data/registry'
import { AVAILABLE } from './openings'
import type { OpeningId } from './openings'
import { useRoute } from './route'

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

/** Hash routing: `#/learn/<id>` (or `#/italian`) is the study app, `#/openings` the list, else the landing. */
export function Root() {
  const route = useRoute()
  if (route.name === 'openings') return <OpeningsPlaceholder />
  if (route.name === 'landing') return <Landing />
  const id = route.openingId
  if (!isAvailable(id)) return <NotFound />
  return (
    <ErrorBoundary key={id}>
      <Suspense fallback={<div data-testid="loading">Loading…</div>}>
        <LearnRoute key={id} id={id} />
      </Suspense>
    </ErrorBoundary>
  )
}
