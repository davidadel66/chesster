import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { ExplorePanel } from './components/ExplorePanel'
import { ModeToggle } from './components/ModeToggle'
import type { Mode } from './components/ModeToggle'
import { GamePanel } from './components/GamePanel'
import { GuessPanel } from './components/GuessPanel'
import { KeysSheet } from './components/KeysSheet'
import { OpeningSwitcher } from './components/OpeningSwitcher'
import { KindToggle } from './components/PracticeHeader'
import type { PracticeMode } from './components/PracticeHeader'
import { PracticePanel } from './components/PracticePanel'
import type { CompletedLine, LineSoFar, PracticeKind } from './components/PracticePanel'
import { SettingsGear } from './components/SettingsGear'
import { SideChip } from './components/SideMark'
import { SiteHeader } from './components/SiteHeader'
import { StreakChip } from './components/StreakChip'
import { TreeCanvas } from './components/TreeCanvas'
import type { CanvasFocus } from './components/TreeCanvas'
import { TreeToggle } from './components/TreeToggle'
import { useMediaQuery } from './components/useMediaQuery'
import { usePhone } from './components/useWide'
import { loadMasters, useOpeningData } from './data/registry'
import { ignoreKey } from './keys'
import type { KeysScreen } from './keys'
import { mulberry32, startDrill } from './drill'
import type { DrillState, Rng } from './drill'
import { engineUrlParam } from './game/engine'
import { expandAll, expandPath } from './layout'
import { prefersReducedMotion } from './motion'
import { AVAILABLE, openingById } from './openings'
import type { Prefs } from './prefs/prefs'
import { completePlanned, nextPlanned, planEnd, skipPlanned, startPlan } from './practice/plan'
import { replayEnd, takeOver } from './practice/ply'
import { autoChapter, chapterStatus, currentChapter, nextChapter } from './practice/chapters'
import { learnMore, newSession, noteReview, recordSlip, reviewAnyway } from './practice/session'
import type { PracticeSession } from './practice/session'
import { completePunish, punishDrill, skipPunish, startPunish } from './practice/punish'
import { moveState, nextDueOpening, setChapter, todayTally } from './progress/progress'
import type { GameSummary, Progress, ReviewKind } from './progress/progress'
import { punishKeys, yourMoveKeys } from './tree/annotations'
import { studyTitle } from './title'
import type { StudyView } from './title'
import { oneTree } from './tree/types'
import type { BandTree, MastersFile, OpeningTree } from './tree/types'

/** `?seed=<int>` makes practice deterministic (e2e); otherwise Math.random. */
function createRng(): Rng {
  const seed = Number.parseInt(new URLSearchParams(location.search).get('seed') ?? '', 10)
  return Number.isFinite(seed) ? mulberry32(seed) : Math.random
}

/**
 * The drill of the session's line in hand, from the start position. With reduced motion a line that opens
 * with a replay opens at the take-over position instead (practice-fork spec "4. Replay timing").
 */
function lineDrill(tree: OpeningTree, session: PracticeSession): DrillState {
  const drill = startDrill(tree, session.current?.leafId)
  if (session.current === null || !prefersReducedMotion() || replayEnd(drill, session.settled) === 0) return drill
  return takeOver(drill, session.settled, () => 0) // a line's replies are fixed: no rng
}

const rootAndChildren = (graph: BandTree) => ['root', ...graph.nodes.root.children]

/** At this width and below Explore's tree is a drawer over the board column, behind a "Tree" toggle (ui-ux 05). */
const TREE_AS_DRAWER = '(max-width: 1180px)'

/** True iff `ancestorId` is a strict ancestor of `nodeId`. */
function isStrictDescendant(graph: BandTree, nodeId: string, ancestorId: string): boolean {
  for (let p = graph.nodes[nodeId]?.parentId ?? null; p !== null; p = graph.nodes[p].parentId) {
    if (p === ancestorId) return true
  }
  return false
}

interface AppProps {
  /** Your progress (read only here): Practice picks lines from it. */
  progress: Progress
  /** One review of your move `key` in Practice, clean or a slip (a punish's says so); Explore never reports any. */
  onReview: (key: string, clean: boolean, kind?: ReviewKind) => void
  /** Practice started on an opening: the keys of your moves in its tree, and of your punishes (its index entry). */
  onPractise: (openingId: string, keys: string[], punishKeys: string[]) => void
  /** A chapter picked in Practice (practice-chapters): saved per opening. */
  onChapter: (openingId: string, chapterId: string) => void
  /** A bot game finished and scored (gamification 04). */
  onGamePlayed: (game: GameSummary) => void
  /** A bot game's engine is busy (playing or scoring), or no longer: the analysis queue waits meanwhile. */
  onBotGameBusy: (busy: boolean) => void
  /** The bot's rating for a game started now. */
  botRating: number
  /** Your streak, for the header chip. */
  streak: number
  /** Open on this node (a hotspot's link from your games); a node the tree lacks is ignored. */
  initialNode?: string
  /** Start in Practice (a Practise link, `?mode=practice`): on the line through `initialNode` if there is one. */
  initialMode?: Mode
  /** The device's settings, for the header's gear (ui-ux 14). */
  prefs: Prefs
  onPrefs: (next: Prefs) => void
}

export default function App({
  progress,
  onReview,
  onPractise,
  onChapter,
  onGamePlayed,
  onBotGameBusy,
  botRating,
  streak,
  initialNode,
  initialMode,
  prefs,
  onPrefs,
}: AppProps) {
  const { config, tree } = useOpeningData()
  const graph = useMemo(() => oneTree(tree), [tree])
  const startNode = initialNode !== undefined && Object.hasOwn(graph.nodes, initialNode) ? initialNode : 'root'
  const [mode, setMode] = useState<Mode>(initialMode ?? 'explore')
  // Lines or Punish (gamification "Deviation drills"), or Masters: a master game to guess the moves of (ui-ux 25).
  const [kind, setKind] = useState<PracticeMode>('lines')
  const lineKind: PracticeKind = kind === 'masters' ? 'lines' : kind
  // The opening's master games, loaded with the app (their own small chunk): Masters is offered once they hold a
  // game; one that doesn't arrive leaves Masters out. The game in hand, and its number (a new key per game).
  const [masters, setMasters] = useState<MastersFile | null>(null)
  useEffect(() => {
    let live = true
    void loadMasters(config.id).then((file) => live && setMasters(file))
    return () => {
      live = false
    }
  }, [config.id])
  const masterGames = masters?.games ?? []
  const [guess, setGuess] = useState({ index: 0, seq: 0 })
  const pickGame = (index: number) => setGuess((g) => ({ index, seq: g.seq + 1 }))
  // A bot game from the end of a line (gamification "Bot games"): the moves it starts from, and its number (a new key per game).
  const [game, setGame] = useState<{ startMoves: string[]; seq: number } | null>(null)
  // The screen showing, decided once: a bot game over everything, else Explore, else Practice's Masters (once the
  // opening has master games) or its lines and punishes. The body, the header, the title and the "?" sheet read it.
  const screen: KeysScreen = game !== null ? 'game' : mode === 'explore' ? 'explore' : kind === 'masters' && masterGames.length > 0 ? 'masters' : 'practice'
  const [selectedNodeId, setSelectedNodeId] = useState(startNode)
  // Explore's board turned round (F or the flip button, ui-ux 4.4): kept while you move through the tree, never saved.
  const [flipped, setFlipped] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(['root']))
  const [focus, setFocus] = useState<CanvasFocus>(() => ({ ids: rootAndChildren(graph), seq: 0 }))
  const [rng] = useState<Rng>(createRng) // created once per mount; mode changes keep it
  // Practice (design-v2 §4.3): the session, the line being drilled, and the line just completed.
  // A Practise link (`?mode=practice`) starts its session with the app, as pressing Practice would: on the line
  // through the link's node and on down its main line first, then the lines planned from your progress.
  const [linked] = useState(() => {
    if (initialMode !== 'practice') return null
    const now = Date.now()
    let chosen: string | undefined
    if (startNode !== 'root') {
      chosen = startNode
      while (graph.nodes[chosen].children.length > 0) chosen = graph.nodes[chosen].children[0]
    }
    const session = startPlan(newSession(progress.goal), tree, progress, now, rng, chosen)
    return { session, drill: lineDrill(tree, session), now }
  })
  const [session, setSession] = useState<PracticeSession>(() => linked?.session ?? newSession(progress.goal))
  const [drill, setDrill] = useState<DrillState>(() => linked?.drill ?? startDrill(tree))
  const [completed, setCompleted] = useState<CompletedLine | null>(null)
  const [pickedAt, setPickedAt] = useState(() => linked?.now ?? Date.now()) // when the last line was picked: the plan's end and today's tally are as of then
  // …and reports the opening to progress once mounted (its index entry), which a render may not do.
  const reportPractice = useRef(onPractise)
  useEffect(() => {
    if (initialMode !== 'practice') return
    reportPractice.current(config.id, yourMoveKeys(tree, graph), punishKeys(graph))
  }, [initialMode, config.id, tree, graph])
  // The reply cell hovered under the Explore board, for the panel it was hovered in: a new selection (a new
  // panel key) drops it without an effect.
  const panelKey = selectedNodeId
  const [hover, setHover] = useState<{ key: string; id: string } | null>(null)
  const hoveredOption = hover !== null && hover.key === panelKey ? hover.id : null
  // The tab's title names the opening and what you are doing in it (Root names only the opening, before this runs).
  const view: StudyView = screen === 'masters' ? 'practice' : screen
  useEffect(() => {
    document.title = studyTitle(config.name, view)
  }, [config.name, view])
  const hoverOption = (id: string | null) => setHover(id === null ? null : { key: panelKey, id })

  /** Moves the tree's view to `ids` (see CanvasFocus: `overview` fits them however small, `reveal` only keeps them in view). */
  const focusOn = (ids: string[], how: Pick<CanvasFocus, 'overview' | 'reveal'> = {}) =>
    setFocus((f) => ({ ids, seq: f.seq + 1, ...how }))

  // The tree as a drawer (≤ 1180px): open or not, the toggle that opens it and the drawer itself. It is open only
  // in Explore (Practice and a bot game have no tree; leaving Explore closes it, so it comes back closed). Opening it
  // refits the view to the current focus and moves focus to its ×; Escape, the ×, a click outside or focus moving
  // out closes it, and the keys give focus back to the toggle.
  const exploring = screen === 'explore'
  const treeAsDrawer = useMediaQuery(TREE_AS_DRAWER)
  const [treeOpen, setTreeOpen] = useState(false)
  const drawerOpen = treeAsDrawer && treeOpen && exploring
  const treeToggle = useRef<HTMLButtonElement>(null)
  const treeDrawer = useRef<HTMLDivElement>(null)
  const treeClose = useRef<HTMLButtonElement>(null)
  const openTree = () => {
    setTreeOpen(true)
    setFocus((f) => ({ ...f, seq: f.seq + 1 }))
  }
  const closeTree = (refocus: boolean) => {
    setTreeOpen(false)
    if (refocus) treeToggle.current?.focus()
  }
  // Escape closes it from inside it too (on a phone it is a dialog of its own), but not while another dialog or a
  // menu over the page takes the key.
  const onDrawerKey = useEffectEvent((e: KeyboardEvent) => {
    const inDrawer = treeDrawer.current?.contains(e.target as Node) ?? false
    if (e.key === 'Escape' && (inDrawer || !ignoreKey(e))) closeTree(true)
  })
  const onDrawerPointer = useEffectEvent((e: PointerEvent) => {
    const target = e.target as Node
    if (treeDrawer.current?.contains(target) || treeToggle.current?.contains(target)) return
    closeTree(false)
  })
  // Focus that leaves the drawer (Tab past its last stop, Shift+Tab into the header, a menu opening) closes it, so
  // focus never lands on a control the drawer covers. The toggle is no exception: the open drawer covers it too.
  const onDrawerFocus = useEffectEvent((e: FocusEvent) => {
    if (!treeDrawer.current?.contains(e.target as Node)) closeTree(false)
  })
  useEffect(() => {
    if (!drawerOpen) return
    const key = (e: KeyboardEvent) => onDrawerKey(e)
    const pointer = (e: PointerEvent) => onDrawerPointer(e)
    const focus = (e: FocusEvent) => onDrawerFocus(e)
    document.addEventListener('keydown', key)
    document.addEventListener('pointerdown', pointer)
    treeClose.current?.focus()
    document.addEventListener('focusin', focus)
    return () => {
      document.removeEventListener('keydown', key)
      document.removeEventListener('pointerdown', pointer)
      document.removeEventListener('focusin', focus)
    }
  }, [drawerOpen])

  // Derived, never written back: the selected node is always visible.
  const visibleExpanded = useMemo(() => expandPath(graph, expanded, selectedNodeId), [graph, expanded, selectedNodeId])

  /**
   * Plans the next lines of `from` from your progress (the line to `chosen` first) and starts the first one's
   * drill; in Punish, picks the next punish. When nothing is found the session stops (the New allowance used
   * up, or caught up) and the board rests at the start. The only place `rng` is read, and only from event
   * handlers and timer callbacks (§8.4), so StrictMode's double renders never consume it.
   */
  const startLine = (from: PracticeSession, chosen?: string, inKind: PracticeKind = lineKind, record: Progress = progress) => {
    const now = Date.now()
    setPickedAt(now)
    setCompleted(null)
    if (inKind === 'punish') {
      const { session: next, punish } = startPunish(from, tree, progress, now, rng)
      setSession(next)
      setDrill(punish === null ? startDrill(tree) : punishDrill(tree, punish))
      return
    }
    const next = startPlan(from, tree, record, now, rng, chosen)
    setSession(next)
    setDrill(lineDrill(tree, next))
  }

  /**
   * A chapter picked (or "Next chapter"): saved, and a new plan from it at once. The record this render has
   * is older than the save, so the plan reads the pick from a copy with it.
   */
  const pickChapter = (id: string) => {
    // The chapter the first-not-learned rule would choose is stored as no pick (''), so chapters go on
    // advancing by themselves; "Review anyway" is for the chapter you were in, so a pick turns it off.
    const stored = id === autoChapter(tree, progress) ? '' : id
    onChapter(config.id, stored)
    startLine({ ...session, reviewAnyway: false }, undefined, 'lines', setChapter(progress, config.id, stored, Date.now()))
  }
  const chapterNow = useMemo(() => currentChapter(tree, progress), [tree, progress])
  const goNextChapter = () => {
    const id = chapterNow === null ? null : nextChapter(tree, progress, chapterNow)
    if (id !== null) pickChapter(id)
  }
  const chapters = useMemo(
    () => ({ list: mode === 'practice' && kind === 'lines' ? chapterStatus(tree, progress, pickedAt) : [], current: chapterNow }),
    [mode, kind, tree, progress, pickedAt, chapterNow],
  )

  /** The next line: the plan's next entry, which takes neither `rng` nor a pick; in Punish, the next pick. */
  const nextLine = (from: PracticeSession) => {
    if (kind === 'punish') return startLine(from)
    const next = nextPlanned(from, tree)
    setPickedAt(Date.now())
    setCompleted(null)
    setSession(next)
    setDrill(lineDrill(tree, next))
  }

  /** One review of your move: progress records it; the session counts a New move and settles a clean one. */
  const review = (key: string, clean: boolean) => {
    setSession((s) => noteReview(s, progress, key, clean))
    onReview(key, clean, kind === 'punish' ? 'punish' : 'move')
  }

  /** A fresh Practice session, from the line to `chosen` if given; writes the opening's index entry first (progress spec). */
  const startSession = (chosen?: string, inKind: PracticeKind = lineKind) => {
    onPractise(config.id, yourMoveKeys(tree, graph), punishKeys(graph))
    startLine(newSession(progress.goal), chosen, inKind)
  }

  /** Lines ↔ Punish: a fresh session of the other kind. Masters starts its game in hand again, and records nothing. */
  const changeKind = (next: PracticeMode) => {
    if (next === kind) return
    setKind(next)
    if (next === 'masters') pickGame(guess.index)
    else startSession(undefined, next)
  }

  const changeMode = (next: Mode) => {
    if (next === mode) return
    setGame(null)
    setTreeOpen(false)
    setMode(next)
    if (next === 'practice' && kind === 'masters') pickGame(guess.index)
    else if (next === 'practice') startSession() // every visit is a fresh session
    else focusOn(rootAndChildren(graph))
  }

  const select = (id: string) => {
    setSelectedNodeId(id)
    const { children } = graph.nodes[id]
    if (children.length > 0) {
      setExpanded((prev) => new Set(prev).add(id))
      focusOn([id, ...children])
    } else {
      focusOn([id], { reveal: true }) // the end of a line: pan only if it's out of view (picked by a reply cell)
    }
  }

  const toggle = (id: string) => {
    if (visibleExpanded.has(id)) {
      setExpanded((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
      focusOn([id])
      // Otherwise expandPath would immediately re-reveal the collapsed branch.
      if (isStrictDescendant(graph, selectedNodeId, id)) setSelectedNodeId(id)
    } else {
      setExpanded((prev) => new Set(prev).add(id))
      focusOn([id, ...graph.nodes[id].children])
    }
  }

  const expandAllNodes = () => {
    setExpanded(expandAll(graph))
    focusOn(Object.keys(graph.nodes), { overview: true })
  }

  const collapseAll = () => {
    setExpanded(new Set(['root']))
    setSelectedNodeId('root')
    focusOn(rootAndChildren(graph))
  }

  /**
   * A new drill state; reaching 'complete' completes the session's line (once), keeping what Practice showed of it
   * (your moves played by hand, its replay and fork), so it shows the same after a bot game (ui-ux 1.1).
   */
  const updateDrill = (next: DrillState, line: LineSoFar) => {
    setDrill(next)
    if (next.status === 'complete' && session.current !== null) {
      setCompleted({ leafId: session.current.leafId, slips: session.current.slips, ...line })
      // An updater, so it never depends on running before the review or slip of the same event.
      setSession(kind === 'punish' ? completePunish : completePlanned)
    }
  }

  // Why Practice has no line in hand or to come, if so. For lines it is derived from the session and the record
  // as they are after the last review (`planEnd`); a punish session carries the stop of its last pick.
  const stop = useMemo(
    () => (screen !== 'practice' ? null : kind === 'punish' ? session.stop : planEnd(session, tree, progress, pickedAt)),
    [screen, kind, session, tree, progress, pickedAt],
  )

  // A Lines stop with nothing left due here ('more' means more is) and moves due in another opening: the stop's
  // one action is "Next: {opening} · N due" (ui-ux 8.1, decisions #10). The session itself stays in this opening.
  const nextOpening = useMemo(() => {
    if (kind !== 'lines' || stop === null || stop === 'more') return null
    const next = nextDueOpening(progress, pickedAt, config.id, AVAILABLE)
    const opening = next === null ? undefined : openingById(next.openingId)
    return next === null || opening === undefined ? null : { openingId: next.openingId, name: opening.name, due: next.due }
  }, [kind, stop, progress, pickedAt, config.id])

  /** Explore on a node of the tree, its ancestors expanded, where the why-notes are. */
  const reviewNode = (id: string) => {
    setMode('explore')
    setSelectedNodeId(id)
    setExpanded((prev) => expandPath(graph, prev, id))
    const parentId = graph.nodes[id].parentId
    focusOn(parentId === null ? [id] : [parentId, id])
  }
  /** "Review": Explore on the completed leaf. */
  const reviewLine = () => {
    if (completed !== null) reviewNode(completed.leafId)
  }

  /** "Play on": a bot game from the position after `moves` (the end of a line in Practice or Explore). */
  const playOn = (moves: string[]) => {
    setTreeOpen(false)
    setGame((g) => ({ startMoves: moves, seq: (g?.seq ?? 0) + 1 }))
  }

  // On a phone, Practice and the bot game have the short header (ui-ux 19, ADR 0017): the board needs the height.
  // Explore keeps the one header.
  const phone = usePhone()
  const compact = phone && screen !== 'explore'

  /** "Practise this line" (Explore, at the end of a line): a fresh Practice session that starts on that line. */
  const practiseLine = (leafId: string) => {
    setTreeOpen(false)
    setMode('practice')
    setKind('lines')
    startSession(leafId, 'lines')
  }

  return (
    <div className={compact ? 'app app--compact' : 'app'}>
      <SiteHeader
        current="openings"
        compact={compact}
        end={
          <>
            {!compact && <StreakChip streak={streak} />}
            <ModeToggle mode={mode} onChange={changeMode} icons={compact} />
            <SettingsGear prefs={prefs} onChange={onPrefs} />
          </>
        }
      >
        <OpeningSwitcher current={config} mode={screen === 'explore' ? 'explore' : 'practice'} progress={progress} />
        {!compact && <SideChip side={config.learner} testId="side-chip" />}
      </SiteHeader>
      {screen === 'game' && game !== null ? (
        // The bot game on Practice's shell (ui-ux 11): its moves | the board | the material and the score.
        <main className="app-body app-body--drill">
          <GamePanel
            key={game.seq}
            startMoves={game.startMoves}
            rng={rng}
            rating={botRating}
            engineUrl={engineUrlParam()}
            onPlayed={onGamePlayed}
            onBusy={onBotGameBusy}
            onExit={() => setGame(null)}
          />
        </main>
      ) : screen === 'explore' ? (
        // tree | study | moves panel; ExplorePanel renders the last two (design-v2 §8.5).
        <main className="app-body app-body--explore">
          <div
            ref={treeDrawer}
            id="opening-tree"
            className="tree-panel"
            // A complementary region beside the board, or a drawer over it; on a phone the open drawer covers the
            // whole screen, header included: a modal dialog, so a screen reader stays in it until it closes. (A div,
            // since an aside may not be a dialog; the role changes without remounting the tree.)
            role={phone && drawerOpen ? 'dialog' : 'complementary'}
            aria-modal={phone && drawerOpen ? true : undefined}
            aria-label="Opening tree"
            data-drawer={treeAsDrawer ? (drawerOpen ? 'open' : 'closed') : undefined}
          >
            <TreeCanvas
              tree={graph}
              activeNodeId={selectedNodeId}
              hoveredOption={hoveredOption}
              expanded={visibleExpanded}
              focus={focus}
              onSelect={select}
              onToggle={toggle}
              onExpandAll={expandAllNodes}
              onCollapseAll={collapseAll}
              onClose={treeAsDrawer ? () => closeTree(true) : undefined}
              closeRef={treeClose}
            />
          </div>
          <ExplorePanel
            key={panelKey}
            treeToggle={
              treeAsDrawer ? <TreeToggle ref={treeToggle} open={drawerOpen} onClick={() => (drawerOpen ? closeTree(false) : openTree())} /> : undefined
            }
            tree={tree}
            nodeId={selectedNodeId}
            hoveredOption={hoveredOption}
            onHoverOption={hoverOption}
            onSelect={select}
            onPractise={practiseLine}
            onPlayOn={playOn}
            botRating={botRating}
            flipped={flipped}
            onFlip={() => setFlipped((f) => !f)}
          />
        </main>
      ) : screen === 'masters' ? (
        // Masters (ui-ux 25): the game's moves | the players, the board | the toggle and the games; remounted per game.
        <main className="app-body app-body--drill">
          <GuessPanel
            key={guess.seq}
            games={masterGames}
            index={guess.index}
            onPick={pickGame}
            toggle={<KindToggle kind="masters" masters onChange={changeKind} />}
            onReview={reviewNode}
          />
        </main>
      ) : (
        // This line | the board | the session, all rendered by PracticePanel; remounted for every line.
        <main className="app-body app-body--drill">
          <PracticePanel
            // A stop that arrives with the plan's last move keeps the panel: the board stays mounted for that move.
            key={`${kind}:${session.lineNo}:${drill.status === 'complete' ? null : stop}`}
            kind={lineKind}
            onKindChange={changeKind}
            masters={masterGames.length > 0}
            drill={drill}
            session={session}
            stop={stop}
            nextOpening={nextOpening}
            today={todayTally(progress, pickedAt)}
            completed={completed}
            rng={rng}
            onDrill={updateDrill}
            onSlip={() => setSession(recordSlip)}
            onSkip={() => nextLine(kind === 'punish' ? skipPunish(session) : skipPlanned(session))}
            onNextLine={() => nextLine(session)}
            onKeepGoing={() => startLine(session)}
            onLearnMore={() => startLine(learnMore(session, progress.goal))}
            onReviewAnyway={() => startLine(reviewAnyway(session))}
            onReviewLine={reviewLine}
            onReview={review}
            isNew={(key) => moveState(progress, key) === 'new'}
            onPlayOn={() => playOn(drill.moves)}
            chapters={chapters}
            onPickChapter={pickChapter}
            onNextChapter={goNextChapter}
          />
        </main>
      )}
      <KeysSheet screen={screen} />
    </div>
  )
}
