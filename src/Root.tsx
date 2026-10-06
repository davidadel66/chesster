import { Suspense, lazy, use, useState } from 'react'
import type { ReactNode } from 'react'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Landing } from './components/Landing'
import { NotFound } from './components/NotFound'
import { ProgressPage } from './components/ProgressPage'
import { Toast } from './components/Toast'
import type { ToastMessage } from './components/Toast'
import { OpeningDataContext, loadOpening } from './data/registry'
import { AVAILABLE } from './openings'
import type { BandId, OpeningId } from './openings'
import { celebrateGoal, recordReview, setGoal, setLevelIndex, streak } from './progress/progress'
import type { Goal, Progress } from './progress/progress'
import { loadProgress, saveProgress } from './progress/storage'
import { useRoute } from './route'

// Its own chunk: the landing and the study app never load the gallery.
const Gallery = lazy(() => import('./gallery/Gallery'))

const isAvailable = (id: string): id is OpeningId => (AVAILABLE as string[]).includes(id)

interface ProgressReports {
  onReview: (key: string, clean: boolean) => void
  onPractiseLevel: (openingId: string, bandId: BandId, keys: string[]) => void
}

interface LearnRouteProps extends ProgressReports {
  id: OpeningId
  progress: Progress
  streak: number
}

/** Suspends until the opening's data has loaded, then provides it to the study app. */
function LearnRoute({ id, ...app }: LearnRouteProps) {
  const data = use(loadOpening(id))
  return (
    <OpeningDataContext.Provider value={data}>
      <App {...app} />
    </OpeningDataContext.Provider>
  )
}

const loading = <div data-testid="loading">Loading…</div>

/**
 * Hash routing: `#/learn/<id>` (or `#/italian`) is the study app, `#/openings` (White) or `#/openings/black`
 * the gallery, `#/progress` the progress page, else the landing. Gallery stays mounted across a side switch,
 * so it keeps the level. Progress lives here, above every route: read once at startup, saved on every change.
 * The toast sits beside every route, so a route change never cuts one short.
 */
export function Root() {
  const route = useRoute()
  // `at`: when progress was read or last changed; the headers' streak is as of then.
  const [{ progress, persisted, at }, setStored] = useState(() => ({ ...loadProgress(), at: Date.now() }))
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const showToast = (text: string) => setToast((t) => ({ id: (t?.id ?? 0) + 1, text }))

  /**
   * Applies a change made at `now` and saves it, as one update; once a save fails, progress stays in memory
   * for the session. A change that meets today's goal also marks it celebrated and shows the goal toast.
   */
  const change = (next: Progress, now: number) => {
    const celebrated = celebrateGoal(next, now)
    if (celebrated !== null) showToast(`Daily goal reached · ${streak(celebrated, now)}-day streak`)
    const saved = celebrated ?? next
    setStored({ progress: saved, persisted: persisted && saveProgress(saved), at: now })
  }
  const reports: ProgressReports = {
    onReview: (key, clean) => {
      const now = Date.now()
      change(recordReview(progress, key, clean, now), now)
    },
    onPractiseLevel: (openingId, bandId, keys) => change(setLevelIndex(progress, openingId, bandId, keys), Date.now()),
  }
  const onGoalChange = (goal: Goal) => {
    const now = Date.now()
    change(setGoal(progress, goal, now), now)
  }
  const streakNow = streak(progress, at)

  let page: ReactNode
  if (route.name === 'openings')
    page = (
      <ErrorBoundary>
        <Suspense fallback={loading}>
          <Gallery side={route.side} streak={streakNow} />
        </Suspense>
      </ErrorBoundary>
    )
  else if (route.name === 'landing') page = <Landing />
  else if (route.name === 'progress')
    page = <ProgressPage progress={progress} persisted={persisted} onGoalChange={onGoalChange} />
  else if (!isAvailable(route.openingId)) page = <NotFound />
  else
    page = (
      <ErrorBoundary key={route.openingId}>
        <Suspense fallback={loading}>
          <LearnRoute key={route.openingId} id={route.openingId} progress={progress} streak={streakNow} {...reports} />
        </Suspense>
      </ErrorBoundary>
    )
  return (
    <>
      {page}
      <Toast toast={toast} />
    </>
  )
}
