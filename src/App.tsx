import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import { ExplorePanel } from './components/ExplorePanel'
import { ModeToggle } from './components/ModeToggle'
import type { Mode } from './components/ModeToggle'
import { GamePanel } from './components/GamePanel'
import { LevelMenu } from './components/LevelMenu'
import { PracticePanel } from './components/PracticePanel'
import type { CompletedLine, PracticeKind } from './components/PracticePanel'
import { SiteHeader } from './components/SiteHeader'
import { StreakChip } from './components/StreakChip'
import { TreeCanvas } from './components/TreeCanvas'
import type { CanvasFocus } from './components/TreeCanvas'
import { useOpeningData } from './data/registry'
import { mulberry32, startDrill } from './drill'
import type { DrillState, Rng } from './drill'
import { engineUrlParam } from './game/engine'
import { expandAll, expandPath } from './layout'
import type { PlayerLevel } from './level/level'
import type { BandId } from './openings'
import {
  chooseLine,
  completeLine,
  learnMore,
  newSession,
  noteReview,
  pickLine,
  recordSlip,
  reviewAnyway,
  skipLine,
} from './practice/session'
import type { PracticeSession } from './practice/session'
import { pickPunish, punishDrill } from './practice/punish'
import { dueCount } from './progress/progress'
import type { GameSummary, Progress, ReviewKind } from './progress/progress'
import { punishKeys, yourMoveKeys } from './tree/annotations'
import type { BandTree, OpeningTree } from './tree/types'

function bandOf(tree: OpeningTree, bandId: BandId): BandTree {
  const band = tree.bands.find((b) => b.bandId === bandId)
  if (!band) throw new Error(`Unknown band ${bandId}`)
  return band
}

/** `?seed=<int>` makes practice deterministic (e2e); otherwise Math.random. */
function createRng(): Rng {
  const seed = Number.parseInt(new URLSearchParams(location.search).get('seed') ?? '', 10)
  return Number.isFinite(seed) ? mulberry32(seed) : Math.random
}

const rootAndChildren = (band: BandTree) => ['root', ...band.nodes.root.children]

/** True iff `ancestorId` is a strict ancestor of `nodeId`. */
function isStrictDescendant(band: BandTree, nodeId: string, ancestorId: string): boolean {
  for (let p = band.nodes[nodeId]?.parentId ?? null; p !== null; p = band.nodes[p].parentId) {
    if (p === ancestorId) return true
  }
  return false
}

interface AppProps {
  /** Your progress (read only here): Practice picks lines from it. */
  progress: Progress
  /** One review of your move `key` in Practice, clean or a slip (a punish's says so); Explore never reports any. */
  onReview: (key: string, clean: boolean, kind?: ReviewKind) => void
  /** Practice started on an opening and level: the keys of your moves there, and of your punishes (progress's index entries). */
  onPractiseLevel: (openingId: string, bandId: BandId, keys: string[], punishKeys: string[]) => void
  /** A bot game finished and scored (gamification 04). */
  onGamePlayed: (game: GameSummary) => void
  /** A bot game's engine is busy (playing or scoring), or no longer: the analysis queue waits meanwhile. */
  onBotGameBusy: (busy: boolean) => void
  /** Your streak, for the header chip. */
  streak: number
  /** Your level: the page opens at it (unless a link names one); a later change applies on the next page. */
  level: PlayerLevel
  /** You picked a level from the label (null: Auto). */
  onSetLevel: (bandId: BandId | null) => void
  /** Open on this level and node (a hotspot's link from your games); a node the level lacks is ignored. */
  initialBand?: BandId
  initialNode?: string
  /** Start in Practice (a Practise link, `?mode=practice`): on the line through `initialNode` if there is one. */
  initialMode?: Mode
}

export default function App({ progress, onReview, onPractiseLevel, onGamePlayed, onBotGameBusy, streak, level, onSetLevel, initialBand, initialNode, initialMode }: AppProps) {
  const { config, tree } = useOpeningData()
  const [startBand] = useState<BandId>(() => initialBand ?? level.bandId) // your level as of the mount
  const startNode = initialNode !== undefined && Object.hasOwn(bandOf(tree, startBand).nodes, initialNode) ? initialNode : 'root'
  const [bandId, setBandId] = useState<BandId>(startBand)
  const [mode, setMode] = useState<Mode>(initialMode ?? 'explore')
  const [kind, setKind] = useState<PracticeKind>('lines') // Lines or Punish (gamification "Deviation drills")
  // A bot game from the end of a line (gamification "Bot games"): the moves it starts from, and its number (a new key per game).
  const [game, setGame] = useState<{ startMoves: string[]; seq: number } | null>(null)
  const [selectedNodeId, setSelectedNodeId] = useState(startNode)
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(['root']))
  const [focus, setFocus] = useState<CanvasFocus>(() => ({ ids: rootAndChildren(bandOf(tree, startBand)), seq: 0 }))
  const [rng] = useState<Rng>(createRng) // created once per mount; band/mode changes keep it
  // Practice (design-v2 §4.3): the session, the line being drilled, and the line just completed.
  // A Practise link (`?mode=practice`) starts its session with the app, as pressing Practice would: on the line
  // through the link's node and on down its main line, else a line picked from your progress.
  const [linked] = useState(() => {
    if (initialMode !== 'practice') return null
    const inBand = bandOf(tree, startBand)
    const now = Date.now()
    let chosen: string | undefined
    if (startNode !== 'root') {
      chosen = startNode
      while (inBand.nodes[chosen].children.length > 0) chosen = inBand.nodes[chosen].children[0]
    }
    const first = newSession(startBand)
    const { session, leafId } =
      chosen === undefined ? pickLine(first, tree, inBand, progress, now, rng) : { session: chooseLine(first, chosen), leafId: chosen }
    return { session, drill: startDrill(tree, inBand, leafId ?? undefined), now }
  })
  const [session, setSession] = useState<PracticeSession>(() => linked?.session ?? newSession(startBand))
  const [drill, setDrill] = useState<DrillState>(() => linked?.drill ?? startDrill(tree, bandOf(tree, startBand)))
  const [completed, setCompleted] = useState<CompletedLine | null>(null)
  const [pickedAt, setPickedAt] = useState(() => linked?.now ?? Date.now()) // when the last line was picked: "Due today" is as of then
  // …and reports the level to progress once mounted (its index entry), which a render may not do.
  const reportLevel = useRef(onPractiseLevel)
  useEffect(() => {
    if (initialMode !== 'practice') return
    const inBand = bandOf(tree, startBand)
    reportLevel.current(config.id, startBand, yourMoveKeys(tree, inBand), punishKeys(inBand))
  }, [initialMode, config.id, startBand, tree])
  const band = useMemo(() => bandOf(tree, bandId), [tree, bandId])
  // The reply chip hovered under the Explore board, for the panel it was hovered in: a new selection or band
  // (a new panel key) drops it without an effect.
  const panelKey = `${bandId}:${selectedNodeId}`
  const [hover, setHover] = useState<{ key: string; id: string } | null>(null)
  const hoveredOption = hover !== null && hover.key === panelKey ? hover.id : null
  const hoverOption = (id: string | null) => setHover(id === null ? null : { key: panelKey, id })

  /** Moves the tree's view to `ids` (see CanvasFocus: `overview` fits them however small, `reveal` only keeps them in view). */
  const focusOn = (ids: string[], how: Pick<CanvasFocus, 'overview' | 'reveal'> = {}) =>
    setFocus((f) => ({ ids, seq: f.seq + 1, ...how }))

  // Derived, never written back: the selected node is always visible.
  const visibleExpanded = useMemo(() => expandPath(band, expanded, selectedNodeId), [band, expanded, selectedNodeId])

  /**
   * Picks the next line of `from` on `inBand` from your progress (or takes the line to `chosen`) and starts its
   * drill; when the session stops (the New allowance used up, or caught up), the board rests at the start. The only place `rng` and the time are read, and only from event
   * handlers and timer callbacks (§8.4), so StrictMode's double renders never consume them.
   */
  const startLine = (from: PracticeSession, inBand: BandTree, chosen?: string, inKind: PracticeKind = kind) => {
    const now = Date.now()
    setPickedAt(now)
    setCompleted(null)
    if (inKind === 'punish') {
      const { session: next, punish } = pickPunish(from, inBand, progress, now, rng)
      setSession(next)
      setDrill(punish === null ? startDrill(tree, inBand) : punishDrill(tree, inBand, punish))
      return
    }
    const { session: next, leafId } =
      chosen === undefined
        ? pickLine(from, tree, inBand, progress, now, rng)
        : { session: chooseLine(from, chosen), leafId: chosen }
    setSession(next)
    setDrill(startDrill(tree, inBand, leafId ?? undefined))
  }

  /** One review of your move: progress records it; a New move also counts toward "New this session". */
  const review = (key: string, clean: boolean) => {
    setSession((s) => noteReview(s, progress, key))
    onReview(key, clean, kind === 'punish' ? 'punish' : 'move')
  }

  /** A fresh Practice session on `inBand`, from the line to `chosen` if given; writes the level's index entry first (progress spec). */
  const startSession = (inBand: BandTree, chosen?: string, inKind: PracticeKind = kind) => {
    onPractiseLevel(config.id, inBand.bandId, yourMoveKeys(tree, inBand), punishKeys(inBand))
    startLine(newSession(inBand.bandId), inBand, chosen, inKind)
  }

  /** Lines ↔ Punish: a fresh session of the other kind. */
  const changeKind = (next: PracticeKind) => {
    if (next === kind) return
    setKind(next)
    startSession(band, undefined, next)
  }

  const changeBand = (next: BandId) => {
    if (next === bandId) return
    const nextBand = bandOf(tree, next)
    setBandId(next)
    setSelectedNodeId('root')
    setExpanded(new Set(['root']))
    focusOn(rootAndChildren(nextBand))
    if (mode === 'practice') startSession(nextBand) // a band change resets the session
  }

  /** A level picked from the label: it becomes your level, and the page switches to it (Auto: to the level Auto picks). */
  const pickLevel = (next: BandId | null) => {
    onSetLevel(next)
    changeBand(next ?? level.auto)
  }

  const changeMode = (next: Mode) => {
    if (next === mode) return
    setGame(null)
    setMode(next)
    if (next === 'practice') startSession(band) // every visit is a fresh session
    else focusOn(rootAndChildren(band))
  }

  const select = (id: string) => {
    setSelectedNodeId(id)
    const { children } = band.nodes[id]
    if (children.length > 0) {
      setExpanded((prev) => new Set(prev).add(id))
      focusOn([id, ...children])
    } else {
      focusOn([id], { reveal: true }) // the end of a line: pan only if it's out of view (picked by a chip)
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
      if (isStrictDescendant(band, selectedNodeId, id)) setSelectedNodeId(id)
    } else {
      setExpanded((prev) => new Set(prev).add(id))
      focusOn([id, ...band.nodes[id].children])
    }
  }

  const expandAllNodes = () => {
    setExpanded(expandAll(band))
    focusOn(Object.keys(band.nodes), { overview: true })
  }

  const collapseAll = () => {
    setExpanded(new Set(['root']))
    setSelectedNodeId('root')
    focusOn(rootAndChildren(band))
  }

  /** A new drill state; reaching 'complete' completes the session's line (once). */
  const updateDrill = (next: DrillState) => {
    setDrill(next)
    if (next.status === 'complete' && session.current !== null) {
      setCompleted({ leafId: session.current.leafId, slips: session.current.slips })
      setSession(completeLine(session))
    }
  }

  /** "Review this line": Explore on the completed leaf, its ancestors expanded, where the why-notes are. */
  const reviewLine = () => {
    if (completed === null) return
    const { leafId } = completed
    setMode('explore')
    setSelectedNodeId(leafId)
    setExpanded((prev) => expandPath(band, prev, leafId))
    const parentId = band.nodes[leafId].parentId
    focusOn(parentId === null ? [leafId] : [parentId, leafId])
  }

  /** "Play on": a bot game from the position after `moves` (the end of a line in Practice or Explore). */
  const playOn = (moves: string[]) => setGame((g) => ({ startMoves: moves, seq: (g?.seq ?? 0) + 1 }))

  /** "Practise this line" (Explore, at the end of a line): a fresh Practice session that starts on that line. */
  const practiseLine = (leafId: string) => {
    setMode('practice')
    setKind('lines')
    startSession(band, leafId, 'lines')
  }

  return (
    <div className="app">
      <SiteHeader
        current="openings"
        end={
          <>
            <StreakChip streak={streak} />
            <ModeToggle mode={mode} onChange={changeMode} />
          </>
        }
      >
        <h1>{config.name}</h1>
        <span className="side-chip" data-testid="side-chip">
          <span className="side-swatch" data-side={config.learner} aria-hidden="true" />
          as {config.learner === 'white' ? 'White' : 'Black'}
        </span>
        <LevelMenu shown={bandId} level={level} onPick={pickLevel} />
      </SiteHeader>
      {game !== null ? (
        <main className="app-body app-body--practice">
          <GamePanel
            key={game.seq}
            band={band}
            startMoves={game.startMoves}
            rng={rng}
            engineUrl={engineUrlParam()}
            onPlayed={onGamePlayed}
            onBusy={onBotGameBusy}
            onExit={() => setGame(null)}
          />
        </main>
      ) : mode === 'explore' ? (
        // tree | study | moves panel; ExplorePanel renders the last two (design-v2 §8.5).
        <main className="app-body app-body--explore">
          <aside className="tree-panel">
            <TreeCanvas
              key={bandId}
              band={band}
              activeNodeId={selectedNodeId}
              hoveredOption={hoveredOption}
              expanded={visibleExpanded}
              focus={focus}
              onSelect={select}
              onToggle={toggle}
              onExpandAll={expandAllNodes}
              onCollapseAll={collapseAll}
            />
          </aside>
          <ExplorePanel
            key={panelKey}
            tree={tree}
            band={band}
            nodeId={selectedNodeId}
            hoveredOption={hoveredOption}
            onHoverOption={hoverOption}
            onSelect={select}
            onPractise={practiseLine}
            onPlayOn={playOn}
          />
        </main>
      ) : (
        // board area | practice panel, both rendered by PracticePanel; remounted for every line.
        <main className="app-body app-body--practice">
          <PracticePanel
            key={`${bandId}:${kind}:${session.lineNo}:${session.stop}`}
            band={band}
            kind={kind}
            onKindChange={changeKind}
            drill={drill}
            session={session}
            dueToday={dueCount(progress, config.id, bandId, pickedAt)}
            completed={completed}
            rng={rng}
            onDrill={updateDrill}
            onSlip={() => setSession(recordSlip)}
            onSkip={() => startLine(skipLine(session), band)}
            onNextLine={() => startLine(session, band)}
            onLearnMore={() => startLine(learnMore(session), band)}
            onReviewAnyway={() => startLine(reviewAnyway(session), band)}
            onReviewLine={reviewLine}
            onReview={review}
            onPlayOn={() => playOn(drill.moves)}
          />
        </main>
      )}
    </div>
  )
}
