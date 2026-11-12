import { Suspense, lazy, use, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useAccountGames } from './account/accountGames'
import { useAnalysisQueue } from './account/analysisQueue'
import { saveBotGame } from './account/games'
import { createRemoteSaver, loadRemote, saveRemote } from './account/remote'
import { useSession } from './account/session'
import type { Session } from './account/session'
import { useVisitSync } from './account/visitSync'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Landing } from './components/Landing'
import { NotFound } from './components/NotFound'
import { GamesPage } from './components/GamesPage'
import { ProfilePage } from './components/ProfilePage'
import { ProgressPage } from './components/ProgressPage'
import { Toast } from './components/Toast'
import type { ToastMessage } from './components/Toast'
import { OpeningDataContext, loadOpening } from './data/registry'
import { autoToCache, levelFor, yourLevel } from './level/level'
import type { PlayerLevel } from './level/level'
import { AVAILABLE, BANDS, openingById, resolveBand } from './openings'
import type { BandId, OpeningId } from './openings'
import {
  addGames,
  cacheAutoLevel,
  celebrateFullDay,
  celebrateGoal,
  celebrateMastery,
  emptyProgress,
  recordGame,
  recordReview,
  setGoal,
  setLevel,
  setLevelIndex,
  streak,
} from './progress/progress'
import type { GameSummary, Goal, OpeningLevel, Progress, ReviewKind } from './progress/progress'
import type { OpeningTree } from './tree/types'
import { mergeProgress } from './progress/merge'
import { heldOpenings, resolveLegacy } from './progress/migrate'
import { loadProgress, saveProgress } from './progress/storage'
import { useRoute } from './route'

// Its own chunk: the landing and the study app never load the gallery.
const Gallery = lazy(() => import('./gallery/Gallery'))

const isAvailable = (id: string): id is OpeningId => (AVAILABLE as string[]).includes(id)

interface ProgressReports {
  onReview: (key: string, clean: boolean, kind?: ReviewKind) => void
  /** A bot game finished and scored (gamification 04): saved under its id. */
  onGamePlayed: (game: GameSummary) => void
  onPractiseLevel: (openingId: string, bandId: BandId, keys: string[], punishKeys: string[]) => void
}

interface LearnRouteProps extends ProgressReports {
  id: OpeningId
  progress: Progress
  streak: number
  level: PlayerLevel
  onSetLevel: (bandId: BandId | null) => void
  /** Open on this node of this level (a hotspot's link). */
  initialBand?: BandId
  initialNode?: string
  /** Start in Practice (a Practise link). */
  initialMode?: 'practice'
  onBotGameBusy: (busy: boolean) => void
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

/** The mastery toast's text, "{Opening} · {level}: every move Known"; null for an opening the app no longer has. */
function masteredText({ openingId, bandId }: OpeningLevel): string | null {
  const opening = openingById(openingId)
  const band = BANDS.find((b) => b.id === bandId)
  return opening && band ? `${opening.name} · ${band.label}: every move Known` : null
}

/**
 * Hash routing: `#/learn/<id>` (or `#/italian`) is the study app, `#/openings` (White) or `#/openings/black`
 * the gallery, `#/progress` the progress page, else the landing. Gallery stays mounted across a side switch,
 * so it keeps the level. Progress lives here, above every route: read once at startup, saved on every change.
 * The toasts sit beside every route, so a route change never cuts one short.
 */
// Back from Lichess's sign-in (profiles 02): the callback lands on the root with `?connect=lichess`; the profile finishes it.
if (typeof window !== 'undefined' && new URLSearchParams(location.search).get('connect') === 'lichess' && !location.hash.startsWith('#/profile')) {
  location.hash = '#/profile'
}

/** One debounced writer of the record to the account for the whole app. */
const remoteSaver = createRemoteSaver()
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => remoteSaver.flush())

export function Root() {
  const route = useRoute()
  const session = useSession()
  // A visit syncs stale connected sites in the background, on each page load, sign-in and return to a stale tab (ADR 0004).
  const visitSync = useVisitSync(session)
  // Then your games are analysed in the background, while no bot game is busy (game-analysis spec, ADR 0005).
  const [botGameBusy, setBotGameBusy] = useState(false)
  const analysis = useAnalysisQueue(session, visitSync, botGameBusy)
  // `at`: when progress was read or last changed; the headers' streak is as of then.
  const [{ progress, persisted, at }, setStored] = useState(() => ({ ...loadProgress(), at: Date.now() }))
  // Signing in merges the browser's record with the account's, once per account (profiles spec).
  const mergedFor = useRef<string | null>(null)
  // The sign-in whose record has been merged in (a session object lasts one sign-in, so signing in again waits for its own merge).
  const [mergedSession, setMergedSession] = useState<Session | null>(null)
  useEffect(() => {
    if (session.status !== 'in') {
      if (session.status === 'out') mergedFor.current = null
      return
    }
    const { id } = session.user
    if (mergedFor.current === id) return
    mergedFor.current = id
    let live = true
    void loadRemote(id).then((remote) => {
      if (!live) return
      setStored((s) => {
        const merged = mergeProgress(s.progress, remote?.record ?? null)
        const persistedNow = s.persisted && saveProgress(merged)
        void saveRemote(id, merged)
        return { progress: merged, persisted: persistedNow, at: Date.now() }
      })
      setMergedSession(session)
    })
    return () => {
      live = false
    }
  }, [session])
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
   * for the session. A change that meets today's goal, or brings an opening and level to 100% Known, also
   * marks it celebrated and queues its toast (the mastery toast first).
   */
  const change = (next: Progress, now: number) => {
    const goalMet = celebrateGoal(next, now)
    const mastered = celebrateMastery(goalMet ?? next)
    for (const level of mastered?.levels ?? []) {
      const text = masteredText(level)
      if (text !== null) showToast(text)
    }
    if (goalMet !== null) showToast(`Daily goal reached · ${streak(goalMet, now)}-day streak`)
    const afterMastery = mastered?.progress ?? goalMet ?? next
    const fullDay = celebrateFullDay(afterMastery, now)
    if (fullDay !== null) showToast('Full day · reviews, a punish and a game')
    const saved = fullDay ?? afterMastery
    setStored({ progress: saved, persisted: persisted && saveProgress(saved), at: now })
    if (session.status === 'in') remoteSaver.schedule(session.user.id, saved)
  }
  const reports: ProgressReports = {
    onReview: (key, clean, kind = 'move') => {
      const now = Date.now()
      change(recordReview(progress, key, clean, now, kind), now)
    },
    onPractiseLevel: (openingId, bandId, keys, punishKeys) =>
      change(setLevelIndex(progress, openingId, bandId, keys, punishKeys), Date.now()),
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
  const onSetLevel = (bandId: BandId | null) => {
    const now = Date.now()
    change(setLevel(progress, bandId, now), now)
  }

  // Your level (auto-level spec, "Where the level is held"): from the account's games once they're read; until
  // then (or when the read fails) from the record's Auto cache; signed out, from the record alone.
  // The Auto cache follows each read of the games. Kept in this browser only (merging keeps the local cache), so
  // it's saved here, never sent to the account on its own.
  const accountGames = useAccountGames(session, visitSync, (games) =>
    setStored((s) => {
      const auto = autoToCache(levelFor(Object.values(games), null, Date.now()))
      if (s.progress.level.auto === auto) return s
      const next = cacheAutoLevel(s.progress, auto)
      return { ...s, progress: next, persisted: s.persisted && saveProgress(next) }
    }),
  )
  const gamesForLevel = session.status === 'loading' || accountGames === 'failed' ? 'loading' : accountGames
  const level = useMemo(
    () => yourLevel(progress, gamesForLevel === null || gamesForLevel === 'loading' ? gamesForLevel : Object.values(gamesForLevel), at),
    [progress, gamesForLevel, at],
  )
  // The switch-over to six levels (auto-level 06, ADR 0007): what a phase-1 record held at a retired level is
  // mapped once your Auto level is known (signed out at once; signed in once the account's record is merged and
  // its games are read), from the held openings' trees, through `change`.
  const latest = useRef({ progress, change })
  useEffect(() => {
    latest.current = { progress, change }
  })
  const autoKnown =
    session.status === 'off' ||
    session.status === 'out' ||
    (session.status === 'in' && mergedSession === session && accountGames !== null && typeof accountGames === 'object')
  const legacyPass = progress.legacy !== undefined && autoKnown ? `${level.auto}:${heldOpenings(progress).join(',')}` : null
  useEffect(() => {
    if (legacyPass === null) return
    const auto = level.auto
    let live = true
    const ids = heldOpenings(latest.current.progress).filter(isAvailable)
    Promise.all(ids.map((id) => loadOpening(id).then((d): [string, OpeningTree] => [id, d.tree]))).then(
      (trees) => {
        if (!live) return
        const now = Date.now()
        latest.current.change(resolveLegacy(latest.current.progress, auto, Object.fromEntries(trees)), now)
      },
      () => {}, // a tree that fails to load: the entries stay held, and the next visit tries again
    )
    return () => {
      live = false
    }
  }, [legacyPass, level.auto])
  // The study app takes your level at mount: with nothing cached it waits for the games (or the session) instead
  // of opening at the default and staying there.
  const levelKnown = (session.status !== 'loading' && accountGames !== 'loading') || progress.level.set !== null || progress.level.auto !== null
  // Only a study page's first mount waits: one already open (say, you sign in from it) stays mounted.
  const learnKey = route.name === 'learn' ? `${route.openingId}:${route.band ?? ''}:${route.node ?? ''}:${route.mode ?? ''}` : null
  const [openedAt, setOpenedAt] = useState<string | null>(null)
  if (levelKnown && learnKey !== null && openedAt !== learnKey) setOpenedAt(learnKey) // derived during render, not in an effect
  const streakNow = streak(progress, at)

  let page: ReactNode
  if (route.name === 'openings' && !levelKnown) page = loading // the stage would rebuild when the games land
  else if (route.name === 'openings')
    page = (
      <ErrorBoundary>
        <Suspense fallback={loading}>
          <Gallery side={route.side} progress={progress} streak={streakNow} level={level} onSetLevel={onSetLevel} />
        </Suspense>
      </ErrorBoundary>
    )
  else if (route.name === 'landing') page = <Landing progress={progress} />
  else if (route.name === 'profile') page = <ProfilePage visitSync={visitSync} analysis={analysis} progress={progress} now={at} level={level} onSetLevel={onSetLevel} />
  else if (route.name === 'games') page = <GamesPage query={route.query} visitSync={visitSync} analysis={analysis} />
  else if (route.name === 'progress')
    page = <ProgressPage progress={progress} persisted={persisted} level={level.bandId} onGoalChange={onGoalChange} onReset={onReset} />
  else if (!isAvailable(route.openingId)) page = <NotFound />
  else if (!levelKnown && openedAt !== learnKey) page = loading
  else
    page = (
      <ErrorBoundary key={route.openingId}>
        <Suspense fallback={loading}>
          <LearnRoute
            key={learnKey!}
            id={route.openingId}
            progress={progress}
            streak={streakNow}
            level={level}
            onSetLevel={onSetLevel}
            initialBand={route.band === undefined ? undefined : resolveBand(route.band, level.bandId)}
            initialNode={route.node}
            initialMode={route.mode}
            onBotGameBusy={setBotGameBusy}
            {...reports}
          />
        </Suspense>
      </ErrorBoundary>
    )
  return (
    <>
      {page}
      <Toast toast={toasts[0] ?? null} onDone={dismissToast} />
    </>
  )
}
