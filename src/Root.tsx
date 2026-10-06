import { Suspense, lazy, use, useState } from 'react'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Landing } from './components/Landing'
import { NotFound } from './components/NotFound'
import { ProgressPage } from './components/ProgressPage'
import { OpeningDataContext, loadOpening } from './data/registry'
import { AVAILABLE } from './openings'
import type { BandId, OpeningId } from './openings'
import { recordReview, setLevelIndex } from './progress/progress'
import type { Progress } from './progress/progress'
import { loadProgress, saveProgress } from './progress/storage'
import { useRoute } from './route'

// Its own chunk: the landing and the study app never load the gallery.
const Gallery = lazy(() => import('./gallery/Gallery'))

const isAvailable = (id: string): id is OpeningId => (AVAILABLE as string[]).includes(id)

interface ProgressReports {
  onReview: (key: string, clean: boolean) => void
  onPractiseLevel: (openingId: string, bandId: BandId, keys: string[]) => void
}

/** Suspends until the opening's data has loaded, then provides it to the study app. */
function LearnRoute({ id, progress, onReview, onPractiseLevel }: { id: OpeningId; progress: Progress } & ProgressReports) {
  const data = use(loadOpening(id))
  return (
    <OpeningDataContext.Provider value={data}>
      <App progress={progress} onReview={onReview} onPractiseLevel={onPractiseLevel} />
    </OpeningDataContext.Provider>
  )
}

const loading = <div data-testid="loading">Loading…</div>

/**
 * Hash routing: `#/learn/<id>` (or `#/italian`) is the study app, `#/openings` (White) or `#/openings/black`
 * the gallery, `#/progress` the progress page, else the landing. Gallery stays mounted across a side switch,
 * so it keeps the level. Progress lives here, above every route: read once at startup, saved on every change.
 */
export function Root() {
  const route = useRoute()
  const [{ progress, persisted }, setStored] = useState(loadProgress)

  /** Applies a change and saves it; once a save fails, progress stays in memory for the session. */
  const change = (next: Progress) => setStored({ progress: next, persisted: persisted && saveProgress(next) })
  const reports: ProgressReports = {
    onReview: (key, clean) => change(recordReview(progress, key, clean, Date.now())),
    onPractiseLevel: (openingId, bandId, keys) => change(setLevelIndex(progress, openingId, bandId, keys)),
  }

  if (route.name === 'openings')
    return (
      <ErrorBoundary>
        <Suspense fallback={loading}>
          <Gallery side={route.side} />
        </Suspense>
      </ErrorBoundary>
    )
  if (route.name === 'landing') return <Landing />
  if (route.name === 'progress') return <ProgressPage progress={progress} persisted={persisted} />
  const id = route.openingId
  if (!isAvailable(id)) return <NotFound />
  return (
    <ErrorBoundary key={id}>
      <Suspense fallback={loading}>
        <LearnRoute key={id} id={id} progress={progress} {...reports} />
      </Suspense>
    </ErrorBoundary>
  )
}
