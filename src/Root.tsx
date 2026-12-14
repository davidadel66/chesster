import { Suspense, lazy, use, useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { PieceRenderObject } from 'react-chessboard'
import { useAccountData, valueOr } from './account/accountData'
import { useAnalysisQueue } from './account/analysisQueue'
import { saveBotGame } from './account/games'
import { createRemoteSaver, loadRemote, saveRemote } from './account/remote'
import { afterRemoteRead, retryDelayMs } from './account/remoteRead'
import { useSession } from './account/session'
import type { Session } from './account/session'
import { useVisitSync } from './account/visitSync'
import { CreditsPage } from './components/CreditsPage'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Landing } from './components/Landing'
import { GalleryShell, PageShell, StudyShell } from './components/LoadingShell'
import { NotFound } from './components/NotFound'
import { ProgressPage } from './components/ProgressPage'
import { StartPage } from './components/StartPage'
import { Toast } from './components/Toast'
import type { ToastMessage } from './components/Toast'
import { OpeningDataContext, loadOpening } from './data/registry'
import { LoadFailure } from './loadFailure'
import { AVAILABLE, openingById } from './openings'
import type { OpeningId } from './openings'
import { PieceSetContext, loadPieceSet } from './pieces/pieceSets'
import type { PieceSetName } from './pieces/pieceSets'
import { applyPrefs } from './prefs/apply'
import type { Prefs } from './prefs/prefs'
import { savePrefs } from './prefs/storage'
import {
  addGames,
  celebrateFullDay,
  celebrateGoal,
  celebrateMastery,
  emptyProgress,
  recordGame,
  rebuildOpening,
  recordReview,
  setGoal,
  setChapter,
  setOpeningIndex,
  streak,
} from './progress/progress'
import type { GameSummary, Goal, OpeningIndex, Progress, ReviewKind } from './progress/progress'
import { loadProgress, saveProgress } from './progress/storage'
import { botRatingFor, yourRating } from './rating/rating'
import { useRoute } from './route'
import { pageTitle } from './title'
import { punishKeys, yourMoveKeys } from './tree/annotations'
import { oneTree } from './tree/types'

// Its own chunk: the landing and the study app never load the gallery. A chunk that doesn't arrive is a
// LoadFailure, so the boundary offers Retry rather than its render fallback.
const Gallery = lazy(() =>
  import('./gallery/Gallery').catch((cause: unknown) => {
    throw new LoadFailure("Couldn't load the openings gallery", cause)
  }),
)

// The study app (with React Flow), My Games and Profile are their own chunks too (ui-ux 20), so the landing's entry
// chunk holds none of them. The study app's chunk is asked for with the opening's data (LearnRoute), not after it.
const importApp = () =>
  import('./App').catch((cause: unknown) => {
    throw new LoadFailure("Couldn't load the study app", cause)
  })
const App = lazy(importApp)
const GamesPage = lazy(() =>
  import('./components/GamesPage').then(
    (m) => ({ default: m.GamesPage }),
    (cause: unknown) => {
      throw new LoadFailure("Couldn't load My Games", cause)
    },
  ),
)
const ProfilePage = lazy(() =>
  import('./components/ProfilePage').then(
    (m) => ({ default: m.ProfilePage }),
    (cause: unknown) => {
      throw new LoadFailure("Couldn't load the profile", cause)
    },
  ),
)

const isAvailable = (id: string): id is OpeningId => (AVAILABLE as string[]).includes(id)

interface ProgressReports {
  onReview: (key: string, clean: boolean, kind?: ReviewKind) => void
  /** A bot game finished and scored (gamification 04): saved under its id. */
  onGamePlayed: (game: GameSummary) => void
  onPractise: (openingId: string, keys: string[], punishKeys: string[]) => void
  /** A chapter picked in Practice (practice-chapters). */
  onChapter: (openingId: string, chapterId: string) => void
}

interface LearnRouteProps extends ProgressReports {
  id: OpeningId
  progress: Progress
  streak: number
  /** Open on this node (a hotspot's link). */
  initialNode?: string
  /** Start in Practice (a Practise link). */
  initialMode?: 'practice'
  /** The bot's rating for a game started now (yours, rounded; one-tree spec "Bots at your rating"). */
  botRating: number
  onBotGameBusy: (busy: boolean) => void
  /** The device's settings (sound, the board's colours), for the study header's gear. */
  prefs: Prefs
  onPrefs: (next: Prefs) => void
}

/** Suspends until the opening's data has loaded, then provides it to the study app. */
function LearnRoute({ id, ...app }: LearnRouteProps) {
  void importApp().catch(() => undefined) // the code and the data at once; `App` reports a failure
  const data = use(loadOpening(id))
  return (
    <OpeningDataContext.Provider value={data}>
      <App {...app} />
    </OpeningDataContext.Provider>
  )
}

/** The mastery toast's text, "{Opening}: every move Known"; null for an opening the app no longer has. */
function masteredText(openingId: string): string | null {
  const opening = openingById(openingId)
  return opening ? `${opening.name}: every move Known` : null
}

/**
 * An opening's index entry from its one tree (the rebuild pass): its keys, or null for an opening the app no
 * longer has; undefined when its tree failed to load (the id waits for the next load).
 */
function indexFromTree(id: string): Promise<OpeningIndex | null | undefined> {
  if (!isAvailable(id)) return Promise.resolve(null)
  return loadOpening(id).then(
    ({ tree }) => {
      const graph = oneTree(tree)
      return { moves: yourMoveKeys(tree, graph), punishes: punishKeys(graph) }
    },
    () => undefined,
  )
}

/**
 * Hash routing: `#/learn/<id>` (or `#/italian`) is the study app, `#/openings` (White) or `#/openings/black`
 * the gallery, `#/progress` the progress page, `#/credits` the credits, `#/start` the first run, else the landing. Progress lives here, above every route: read once at startup, saved on every change.
 * The toasts sit beside every route, so a route change never cuts one short.
 */
// Back from Lichess's sign-in (profiles 02): the callback lands on the root with `?connect=lichess`; the profile finishes it.
if (typeof window !== 'undefined' && new URLSearchParams(location.search).get('connect') === 'lichess' && !location.hash.startsWith('#/profile')) {
  location.hash = '#/profile'
}

/** One debounced writer of the record to the account for the whole app. */
const remoteSaver = createRemoteSaver()
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => remoteSaver.flush())

interface RootProps {
  initialPrefs: Prefs
  /** The chosen piece set's pieces, already in (main.tsx loads them before the first render). */
  initialPieces: PieceRenderObject
}

export function Root({ initialPrefs, initialPieces }: RootProps) {
  const route = useRoute()
  // The tab's title names the page; on the study route the opening, which the study app refines (Explore, Practice
  // and a bot game are its state). A layout effect: it runs before the study app's passive one in the commit that
  // shows both, so the app's title is the one that stays.
  const title = pageTitle(route)
  useLayoutEffect(() => {
    document.title = title
  }, [title])
  const session = useSession()
  // The account's connections, games and analysis rows, read once per sign-in: every page shows this one copy (fast-sync 02).
  const account = useAccountData(session)
  // A visit syncs stale connected sites in the background, on each page load, sign-in and return to a stale tab (ADR 0004, 0010);
  // the answer lands in the store.
  const visitSync = useVisitSync(session, account)
  // Then your games are analysed in the background, while no bot game is busy (game-analysis spec, ADR 0005).
  const [botGameBusy, setBotGameBusy] = useState(false)
  const analysis = useAnalysisQueue(session, account, botGameBusy)
  // `at`: when progress was read or last changed; the headers' streak is as of then.
  const [{ progress, persisted, at }, setStored] = useState(() => ({ ...loadProgress(), at: Date.now() }))
  // Signing in merges the browser's record with the account's, once per sign-in (profiles spec). The account
  // whose record has merged is `mergedSession` (the session object is one per sign-in): until then the record
  // is not final for this load (the rebuild pass waits) and nothing is written to the account, so a failed
  // read can never let the browser's copy overwrite the account's. A failed read is retried with backoff and
  // on focus or coming back online; the browser keeps its copy meanwhile.
  const [mergedSession, setMergedSession] = useState<Session | null>(null)
  const accountMerged = session.status === 'in' && mergedSession === session
  useEffect(() => {
    if (session.status !== 'in' || mergedSession === session) return
    const { id } = session.user
    let live = true
    let inFlight = false
    let attempt = 0
    let timer: ReturnType<typeof setTimeout> | null = null
    const read = () => {
      if (!live || inFlight) return
      if (timer !== null) clearTimeout(timer)
      timer = null
      inFlight = true
      void loadRemote(id).then((remote) => {
        inFlight = false
        if (!live) return
        if (remote.status === 'failed') {
          timer = setTimeout(read, retryDelayMs(attempt++))
          return
        }
        setStored((s) => {
          const step = afterRemoteRead(s.progress, remote)
          if (step.kind === 'retry') return s
          const persistedNow = s.persisted && saveProgress(step.progress)
          void saveRemote(id, step.progress)
          return { progress: step.progress, persisted: persistedNow, at: Date.now() }
        })
        setMergedSession(session)
      })
    }
    read()
    window.addEventListener('focus', read)
    window.addEventListener('online', read)
    return () => {
      live = false
      if (timer !== null) clearTimeout(timer)
      window.removeEventListener('focus', read)
      window.removeEventListener('online', read)
    }
  }, [session, mergedSession])
  // The device's settings (ui-ux 14): read and put into effect before the first render (main.tsx); a change is
  // saved (in memory only if storage refuses it) and put into effect at once. Never in the progress record.
  const [prefs, setPrefs] = useState(initialPrefs)
  const changePrefs = (next: Prefs) => {
    setPrefs(next)
    savePrefs(next)
    applyPrefs(next)
  }
  // The piece set every board draws (ui-ux 26): the chosen one once its chunk is in, the one before until then. A
  // set that can't be fetched puts the choice back to the set shown.
  const [shownPieces, setShownPieces] = useState({ name: initialPrefs.pieces, pieces: initialPieces })
  const piecesFailed = useEffectEvent((name: PieceSetName) => {
    if (prefs.pieces === name) changePrefs({ ...prefs, pieces: shownPieces.name })
  })
  useEffect(() => {
    if (prefs.pieces === shownPieces.name) return
    const name = prefs.pieces
    let live = true
    loadPieceSet(name).then(
      (pieces) => {
        if (live) setShownPieces({ name, pieces })
      },
      () => {
        if (live) piecesFailed(name)
      },
    )
    return () => {
      live = false
    }
  }, [prefs.pieces, shownPieces.name])
  // The toasts waiting to show, the first one showing; each goes once it has shown for about 4 s.
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const lastToastId = useRef(0) // ids never repeat, so each toast gets its own timer
  const showToast = (text: string) => {
    const id = ++lastToastId.current
    setToasts((q) => [...q, { id, text }])
  }
  const dismissToast = useCallback((id: number) => setToasts((q) => q.filter((t) => t.id !== id)), [])

  /**
   * Applies a change made at `now` and saves it, as one update; once a save fails, progress stays in memory
   * for the session. A change that meets today's goal, or brings an opening to 100% Known, also marks it
   * celebrated and queues its toast (the mastery toast first); a `quiet` change (the rebuild pass) celebrates
   * nothing.
   */
  const change = (next: Progress, now: number, { quiet = false } = {}) => {
    if (quiet) {
      setStored({ progress: next, persisted: persisted && saveProgress(next), at: now })
      if (accountMerged) remoteSaver.schedule(session.user.id, next)
      return
    }
    const goalMet = celebrateGoal(next, now)
    const mastered = celebrateMastery(goalMet ?? next)
    for (const openingId of mastered?.openings ?? []) {
      const text = masteredText(openingId)
      if (text !== null) showToast(text)
    }
    if (goalMet !== null) showToast(`Daily goal reached · ${streak(goalMet, now)}-day streak`)
    const afterMastery = mastered?.progress ?? goalMet ?? next
    const fullDay = celebrateFullDay(afterMastery, now)
    if (fullDay !== null) showToast('Full day · reviews, a punish and a game')
    const saved = fullDay ?? afterMastery
    setStored({ progress: saved, persisted: persisted && saveProgress(saved), at: now })
    if (accountMerged) remoteSaver.schedule(session.user.id, saved)
  }
  /**
   * The rebuild pass (one-tree spec "Progress carried over"): the openings an earlier app's record names are
   * re-indexed from their one tree, once the record is final for this load (signed in: after the account's
   * record merged; else at once). Quiet: an opening already all Known is marked celebrated without a toast.
   */
  const recordFinal = session.status === 'off' || session.status === 'out' || accountMerged
  const toRebuild = progress.rebuild?.join(' ') ?? '' // as a string: a stable effect dependency (ids have no spaces)
  const applyRebuild = useEffectEvent((results: [string, OpeningIndex | null | undefined][]) => {
    let next = progress
    for (const [id, index] of results) if (index !== undefined) next = rebuildOpening(next, id, index)
    if (next !== progress) change(next, Date.now(), { quiet: true })
  })
  useEffect(() => {
    if (!recordFinal || toRebuild === '') return
    let live = true
    const ids = toRebuild.split(' ')
    void Promise.all(ids.map(async (id) => [id, await indexFromTree(id)] as [string, OpeningIndex | null | undefined])).then((results) => {
      if (live) applyRebuild(results)
    })
    return () => {
      live = false
    }
  }, [recordFinal, toRebuild])
  // The bot plays at your rating: from the account's games when signed in (the record's until they're read), else
  // from the record's imported games. The profile and My Games show the same copy.
  const gamesForRating = session.status === 'in' ? valueOr(account.games, progress.games) : progress.games
  const botRating = useMemo(() => botRatingFor(yourRating(Object.values(gamesForRating), at)), [gamesForRating, at])
  const reports: ProgressReports = {
    onReview: (key, clean, kind = 'move') => {
      const now = Date.now()
      change(recordReview(progress, key, clean, now, kind), now)
    },
    onPractise: (openingId, keys, punishKeys) => change(setOpeningIndex(progress, openingId, keys, punishKeys), Date.now()),
    onChapter: (openingId, chapterId) => {
      const now = Date.now()
      change(setChapter(progress, openingId, chapterId, now), now, { quiet: true })
    },
    onGamePlayed: (game) => {
      const now = Date.now()
      const id = `bot-${game.playedAt}`
      change(recordGame(addGames(progress, { [id]: game }), now), now)
      if (session.status === 'in') void saveBotGame(session.user.id, id, game)
    },
  }
  const onGoalChange = (goal: Goal) => {
    const now = Date.now()
    change(setGoal(progress, goal, now), now)
  }
  const onReset = () => change(emptyProgress(), Date.now())
  const streakNow = streak(progress, at)

  let page: ReactNode
  // Each lazy page has its own boundary (a key per route), so a failed load on one page never sticks to the next.
  if (route.name === 'openings')
    page = (
      <ErrorBoundary key="openings" loads="this page" section="openings">
        <Suspense fallback={<GalleryShell side={route.side} />}>
          <Gallery side={route.side} progress={progress} streak={streakNow} />
        </Suspense>
      </ErrorBoundary>
    )
  else if (route.name === 'landing') page = <Landing progress={progress} />
  else if (route.name === 'profile')
    page = (
      <ErrorBoundary key="profile" loads="this page" section="profile">
        <Suspense fallback={<PageShell section="profile" />}>
          <ProfilePage visitSync={visitSync} analysis={analysis} progress={progress} now={at} account={account} />
        </Suspense>
      </ErrorBoundary>
    )
  else if (route.name === 'games')
    page = (
      <ErrorBoundary key="games" loads="this page" section="games">
        <Suspense fallback={<PageShell section="games" />}>
          <GamesPage query={route.query} account={account} visitSync={visitSync} analysis={analysis} />
        </Suspense>
      </ErrorBoundary>
    )
  else if (route.name === 'start') page = <StartPage side={route.side} />
  else if (route.name === 'progress')
    page = <ProgressPage progress={progress} persisted={persisted} onGoalChange={onGoalChange} onReset={onReset} />
  else if (route.name === 'credits') page = <CreditsPage />
  else if (!isAvailable(route.openingId)) page = <NotFound />
  else
    page = (
      <ErrorBoundary key={route.openingId} section="openings">
        <Suspense fallback={<StudyShell opening={openingById(route.openingId)!} practice={route.mode === 'practice'} />}>
          <LearnRoute
            key={`${route.openingId}:${route.node ?? ''}:${route.mode ?? ''}`}
            id={route.openingId}
            progress={progress}
            streak={streakNow}
            initialNode={route.node}
            initialMode={route.mode}
            botRating={botRating}
            onBotGameBusy={setBotGameBusy}
            prefs={prefs}
            onPrefs={changePrefs}
            {...reports}
          />
        </Suspense>
      </ErrorBoundary>
    )
  return (
    <PieceSetContext value={shownPieces.pieces}>
      {page}
      <Toast toast={toasts[0] ?? null} onDone={dismissToast} />
    </PieceSetContext>
  )
}
