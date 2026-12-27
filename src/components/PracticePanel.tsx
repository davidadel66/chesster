import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { DEFAULT_POSITION } from 'chess.js'
import type { SquareHandlerArgs } from 'react-chessboard'
import { moverAt } from '../analysis/stages'
import { useOpeningData } from '../data/registry'
import { expectedMove, submitMove } from '../drill'
import type { DrillState, Rng } from '../drill'
import { lichessAnalysisUrl } from '../game/score'
import { isShortcut, useWindowKey } from '../keys'
import { BOARD_SLIDE_MS, prefersReducedMotion } from '../motion'
import { SIDE_LABEL } from '../openings'
import type { Side } from '../openings'
import type { ChapterTreeData } from '../practice/chapterTree'
import type { ChapterStatus } from '../practice/chapters'
import { judgeTry } from '../practice/consequence'
import type { Consequence } from '../practice/consequence'
import { parseCue } from '../practice/cue'
import { lineFork } from '../practice/fork'
import type { LineFork } from '../practice/fork'
import { givesAway } from '../practice/giveAway'
import { heardMove } from '../practice/heard'
import { cleanReview, ladder, press } from '../practice/hint'
import type { WrongAttempts } from '../practice/hint'
import { practiceName } from '../practice/names'
import { planScore } from '../practice/plan'
import type { PlanEnd } from '../practice/plan'
import { playItself, replayEnd, takeOver, whoPlays } from '../practice/ply'
import { lineResult, sessionResult } from '../practice/result'
import type { PracticeSession } from '../practice/session'
import { learnHash } from '../route'
import type { Progress } from '../progress/progress'
import { play } from '../sound/player'
import { DONE_AFTER_MS, WRONG_GAIN, useMoveSound, useSoundWhen } from '../sound/useMoveSound'
import { moveKey } from '../tree/annotations'
import { formatLine, moveLabel, replayUcis, uciToSan } from '../tree/format'
import { buildTutorContext } from '../tutor/context'
import { ChapterMapDialog } from './ChapterMapDialog'
import { ChapterList, ChapterPicker } from './ChapterPicker'
import { ChapterTree } from './ChapterTree'
import { ForkOverlay } from './ForkOverlay'
import { LinePanel, LineStrip } from './LinePanel'
import type { LineCell } from './LinePanel'
import { PlanDots } from './PlanDots'
import { EnterKey, FootResult, PRACTICE_ACTIONS_ID, PracticeFoot } from './PracticeFoot'
import { PracticeHeader } from './PracticeHeader'
import { SessionPanel } from './SessionPanel'
import { SessionSheet } from './SessionSheet'
import { StepIcon } from './StepIcon'
import { Board } from './StudyBoard'
import { TypedMove } from './TypedMove'
import { Unbroken } from './Unbroken'
import { VoiceCoachPanel } from './VoiceCoach'
import { checkLayers, lastMoveLayers, paintSquares } from './boardMarks'
import type { SquareLayer } from './boardMarks'
import { noteFor } from './lineView'
import { skipToControls } from './skipToControls'
import { useBoardInput, useTypedMove } from './useBoardInput'
import { usePopover } from './usePopover'
import { useSessionSheet } from './useSessionSheet'
import { useVoiceCoach } from './useVoiceCoach'
import { useWide } from './useWide'

/** design-v2 §4.3 / inventory §1.10 timings. */
export const OPPONENT_MS = 550
export const SHOW_MOVE_MS = 700
export const NEXT_LINE_MS = 2200
/** The replay (practice-fork spec "4. Replay timing"): its first ply, each ply after it, and a piece's slide. */
export const REPLAY_START_MS = 500
export const REPLAY_PLY_MS = 260
export const REPLAY_ANIMATION_MS = 180
/** The pause before the fork reply, the earlier line's reply showing. */
export const FORK_PAUSE_MS = 1000

// The hint's rings on its squares (tokens in App.css), drawn as shadows over the board's other marks (boardMarks).
const RING: CSSProperties = { boxShadow: 'inset 0 0 0 4px var(--hint-ring)' }

/** A stop's one action (ui-ux 4.2): its label, its test id, and the prop it calls. */
const STOP_ACTIONS: Record<PlanEnd, { label: string; testId: string; run: 'onKeepGoing' | 'onNextChapter' | 'onReviewAnyway' }> = {
  more: { label: 'Keep going', testId: 'practice-keep-going', run: 'onKeepGoing' },
  'chapter-done': { label: 'Next chapter', testId: 'practice-next-chapter', run: 'onNextChapter' },
  'caught-up': { label: 'Review anyway', testId: 'practice-review-anyway', run: 'onReviewAnyway' },
}

/** One of your moves played by hand on a line: its ply and whether its review was clean. */
export interface HandMove {
  ply: number
  clean: boolean
}

/**
 * What This line and the result are drawn from, beyond the moves: your moves played by hand, where the line's
 * replay ended and its fork. Handed up with each drill update and kept with the completed line, so a panel mounted
 * again on it (after a bot game) shows the same result, cues, slip marks and muted replies (ui-ux 1.1).
 */
export interface LineSoFar {
  hand: HandMove[]
  replayTo: number
  fork: LineFork | null
}

/** The line just completed: its leaf, how many slips it took (the session has already cleared it), and what it showed. */
export interface CompletedLine extends LineSoFar {
  leafId: string
  slips: number
}

interface PracticePanelProps {
  drill: DrillState
  session: PracticeSession
  /**
   * Why no line is in hand or to come, if so: the plan has ended ('more': "Keep going") or the session has
   * finished the chapter/subtree or caught up.
   */
  stop: PlanEnd | null
  /**
   * At a stop with nothing left due here, the opening with the most moves due elsewhere (ui-ux 8.1): the stop's one
   * action is then "Next: {name} · {due} due", Practice there, and the stop's own actions stay beside it, plain.
   */
  nextOpening: { openingId: string; name: string; due: number } | null
  completed: CompletedLine | null
  rng: Rng
  /** A new drill state, with the line so far (your moves played by hand: the one just played included). */
  onDrill: (next: DrillState, line: LineSoFar) => void
  onSlip: () => void
  onSkip: () => void
  onNextLine: () => void
  /** "Keep going": the plan is done and more is due; the next lines are planned. */
  onKeepGoing: () => void
  /** "Review anyway": the session is caught up, so you drill every unique line in the chapter/subtree once. */
  onReviewAnyway: () => void
  /** "Review": Explore on the completed line. */
  onReviewLine: () => void
  /** One review of your move `key` once it's played: clean, or a slip (progress spec "What counts as a review"). */
  onReview: (key: string, clean: boolean) => void
  /** Whether your move `key` is New in the record: its idea cue then shows by itself (practice-fork spec §6). */
  isNew: (key: string) => boolean
  /** "Play on" at the end of a line: a bot game from this position (gamification "Bot games"). */
  onPlayOn: () => void
  /** The opening's chapters and the current one (practice-chapters). */
  chapters: { list: ChapterStatus[]; current: string | null }
  /** Collapsed, zero-spoiler tree for the active chapter (null when the opening has no chapters). */
  chapterTree: ChapterTreeData | null
  /** A chapter picked in the header/rail: new lines come from it, from a new plan. */
  onPickChapter: (id: string) => void
  /** "Next chapter": the current chapter has no New move left. */
  onNextChapter: () => void
  /** Jump directly to drilling a clicked leaf in ChapterTree or ChapterMapDialog. */
  onPickLine: (leafId: string) => void
  /** Focus practice on a branch subtree (`nodeId`), or clear scope (`null`). */
  onScope: (nodeId: string | null) => void
  /** Read-only study progress for Voice Coach context & anti-spoiler checks. */
  progress?: Progress
}

/** The last legal wrong attempt at a ply: its UCI, SAN and what it costs (null when no data covers it). */
interface Tried {
  ply: number
  uci: string
  san: string
  consequence: Consequence | null
}

/** No wrong attempt yet at the move you're on. */
const NO_WRONG_ATTEMPTS: WrongAttempts = { notAlsoGood: false, alsoGood: false }

/**
 * Focused Practice (practice-fork spec §8): Coach studio + This line | the header, the board and the foot | the
 * chapter navigator. The side panels are rendered only when the window is wide enough. Remounted (via `key`) for
 * every new line, and when the session stops, which resets the selection, rings, view cursor and flags. Stopped
 * with no line just played, the board rests at the start and nothing plays on it.
 */
export function PracticePanel({
  drill,
  session,
  stop,
  nextOpening,
  completed,
  rng,
  onDrill,
  onSlip,
  onSkip,
  onNextLine,
  onKeepGoing,
  onReviewAnyway,
  onReviewLine,
  onReview,
  isNew,
  onPlayOn,
  chapters,
  chapterTree,
  onPickChapter,
  onNextChapter,
  onPickLine,
  onScope,
  progress,
}: PracticePanelProps) {
  const { config, tree, evals, notes } = useOpeningData()
  const side = config.learner // you; the opponent plays the other side
  const opponent: Side = side === 'white' ? 'black' : 'white'
  const wide = useWide()
  // On a phone the line's name opens a sheet with the chapters and chapter tree (ui-ux 19); while it is open the
  // reply and the next line wait, as for an open note.
  const sheet = useSessionSheet()
  const [pressed, setPressed] = useState({ ply: 0, asked: 0 }) // the rungs Hint presses asked for at a ply
  const [attempts, setAttempts] = useState<WrongAttempts & { ply: number }>({ ply: -1, ...NO_WRONG_ATTEMPTS }) // the wrong attempts at a ply
  const [plySlips, setPlySlips] = useState<{ ply: number; count: number }>({ ply: -1, count: 0 })
  const [userDragging, setUserDragging] = useState(false)
  const [tried, setTried] = useState<Tried | null>(null)
  const [dropped, setDropped] = useState(-1) // the ply of your last move dropped or clicked on the board: no slide
  // History cursor for stepping back/forward through played moves: null = live (`ply`), 0..ply-1 = inspecting history.
  const [viewPly, setViewPly] = useState<number | null>(null)
  const [mapOpen, setMapOpen] = useState(false)
  const [treePopOpen, setTreePopOpen] = useState(false)
  const [nextPaused, setNextPaused] = useState(false)
  const treePopWrapRef = useRef<HTMLDivElement>(null)
  const treePopToggleRef = useRef<HTMLButtonElement>(null)
  const treePopRef = useRef<HTMLDivElement>(null)

  const mapDialogOpen = mapOpen && chapterTree !== null
  const treePopoverOpen = !wide && !sheet.phone && chapterTree !== null && treePopOpen
  usePopover(treePopoverOpen, () => setTreePopOpen(false), {
    wrap: treePopWrapRef,
    toggle: treePopToggleRef,
    initialFocus: () => treePopRef.current?.querySelector<HTMLElement>('[aria-current="step"], button'),
  })

  const [reduced] = useState(prefersReducedMotion)
  // Mounted again on a completed line (back from a bot game): what it showed, kept with it.
  const resumed = drill.status === 'complete' ? completed : null
  // Your moves played by hand on this line: the ply of each and whether its review was clean.
  const [hand, setHand] = useState<HandMove[]>(() => resumed?.hand ?? [])
  const handClean = hand.filter((h) => h.clean).length
  const lastHand = hand.at(-1)?.ply ?? -1
  const line = useMemo(() => replayUcis(drill.moves), [drill.moves])
  // The note open in the foot (easier-learning 04), by its move's ply: Why's or a move clicked in This line.
  // A try at your move or a Hint press closes it, as does Escape or a second press.
  const [noteAt, setNoteAt] = useState<number | null>(null)
  const toggleNote = (at: number) => setNoteAt((open) => (open === at ? null : at))

  const stopped = stop !== null
  const settled = session.settled
  const who = stopped ? null : whoPlays(drill, settled)
  // This line's fork and where its replay ends, as they were when the line started (the panel is mounted once
  // per line): the replay goes no further than the fork.
  const [fork] = useState(() =>
    resumed !== null
      ? resumed.fork
      : stopped || session.current === null
        ? null
        : lineFork(tree, session.played, session.current.leafId),
  )
  const [replayTo] = useState(() => (resumed !== null ? resumed.replayTo : stopped ? 0 : Math.min(replayEnd(drill, settled), fork?.ply ?? Infinity)))
  const soFar = (played: HandMove[]): LineSoFar => ({ hand: played, replayTo, fork })
  // The end of a plan that had lines ("Session done"), as against a session with nothing to start on.
  const sessionDone = stopped && session.plan.length > 0
  const ply = drill.moves.length
  const reviewing = viewPly !== null && viewPly < ply
  const shownPly = reviewing ? viewPly : ply
  const shownFen = reviewing ? (shownPly === 0 ? DEFAULT_POSITION : line[shownPly - 1].fen) : drill.fen
  const yourMove = who === 'you'
  const playsItself = who === 'self'
  const replaying = playsItself && ply < replayTo
  // The ply just played was the replay's: a quicker slide, and a quieter knock.
  const replayed = replayTo > 0 && ply <= replayTo
  // The fork: a pause before its reply when every ply so far played itself; shown from then until your next
  // move by hand, or the end of the line.
  const forkPause = fork !== null && playsItself && ply === fork.ply && hand.length === 0
  const forkShown = fork !== null && !stopped && drill.status !== 'complete' && ply >= fork.ply && lastHand <= fork.ply
  const forkVisible = fork !== null && forkShown && (!reviewing || shownPly >= fork.ply)
  const skippable = replaying || forkPause
  const opponentToMove = playsItself && drill.status === 'opponent-to-move'
  const expected = expectedMove(drill)
  const wrong = yourMove && (drill.lastResult === 'wrong' || drill.lastResult === 'illegal')
  const complete = drill.status === 'complete'

  // Step-back / step-forward helpers over played moves.
  const canStepBack = shownPly > 0
  const canStepForward = reviewing
  const stepBack = () => {
    if (shownPly <= 0) return
    setNoteAt(null)
    setViewPly(shownPly - 1)
  }
  const stepForward = () => {
    if (!reviewing) return
    setNoteAt(null)
    const nextPly = shownPly + 1
    setViewPly(nextPly >= ply ? null : nextPly)
  }
  const stepLive = () => {
    if (reviewing) setViewPly(null)
  }

  // Any wrong attempt at the move you're on, also good or not: the ladder counts it.
  const attemptsHere = attempts.ply === ply ? attempts : NO_WRONG_ATTEMPTS
  const attemptedWrong = attemptsHere.notAlsoGood || attemptsHere.alsoGood

  // The hint ladder at the move you're on (ADR 0013): its idea cue, showing by itself on a New move;
  // a wrong attempt on a New move shows the move, and each wrong attempt on a Learning or Known move climbs a rung,
  // an also-good one too (ADR 0014). An illegal move is a wrong attempt (a slip, as before), but the climb counts the
  // legal ones (`DrillState.wrongAttempts`), at least one once there was any.
  const yourKey = yourMove && expected !== null ? moveKey(drill.fen, expected) : null
  const cueText = yourKey !== null && notes.cues && Object.hasOwn(notes.cues, yourKey) ? notes.cues[yourKey] : null
  const newMove = yourKey !== null && isNew(yourKey)
  const presses = pressed.ply === ply ? pressed.asked : 0
  const wrongAttempts = attemptedWrong ? Math.max(1, drill.wrongAttempts) : 0
  const rungs = ladder({ cue: cueText !== null, isNew: newMove, wrongAttempts }, presses)
  const moveShown = rungs.shown.includes('move')
  const cue = cueText !== null && rungs.shown.includes('idea') ? parseCue(cueText) : null
  // The line's result counts moves, not presses: the first attempt or press that makes the move's review a slip
  // (`cleanReview`) is its one slip; an also-good attempt on a New move is none (ADR 0014).
  const cleanSoFar = cleanReview({ isNew: newMove }, attemptsHere, presses)
  const slipIfNow = (next: WrongAttempts, asked: number) => {
    if (cleanSoFar && !cleanReview({ isNew: newMove }, next, asked)) onSlip()
  }

  // A note that names the move you are asked for on a Learning or Known move is not offered until it is
  // played: Why and This line would give away what you are to recall. On a New move every note is (the move is
  // taught there). A note named so stays shut even if it was open.
  const expectedSan = useMemo(() => {
    const move = expectedMove(drill)
    return move === null ? null : uciToSan(drill.fen, move)
  }, [drill])
  const askedMove = yourMove && expected !== null && expectedSan !== null && !newMove ? { san: expectedSan, to: expected.slice(2, 4) } : null
  const offeredNote = (i: number): string | undefined => {
    const note = noteFor(notes, line, i)
    return note !== undefined && askedMove !== null && givesAway(note, askedMove) ? undefined : note
  }
  // The reply you are to answer keeps its note shut: it can give your move away.
  const toAnswer = !complete && line.length > 0 && moverAt(line.length - 1) === opponent ? line.length - 1 : -1
  const noteText = noteAt === null ? undefined : offeredNote(noteAt)
  const noteOpen = noteText !== undefined
  // While stepped back on an earlier move that has an offered note, Why opens that move's note; else your last hand move.
  const whyPly = reviewing && shownPly > 0 && shownPly - 1 !== toAnswer && offeredNote(shownPly - 1) !== undefined ? shownPly - 1 : lastHand
  const whyNote = offeredNote(whyPly)

  // The header's name (practice-fork spec "Line names"): from the first move, and still there when the line completes.
  const namedId = session.current?.leafId ?? completed?.leafId
  const named = useMemo(() => (namedId === undefined ? null : practiceName(tree, namedId)), [tree, namedId])

  // The slip (practice-fork spec §8): after a wrong attempt, the tried move struck through, "not quite" and
  // what it costs, until the right move is played; a move as good as the taught one says so instead, in a neutral
  // tone (easier-learning 05). Nothing here names the taught move.
  const lastTry = wrong && tried !== null && tried.ply === ply ? tried : null
  const slipCost = lastTry?.consequence ?? null
  const alsoGoodNow = slipCost?.kind === 'equal'

  // Live, spoiler-safe TutorContext & Voice Coach hook:
  // Anti-spoiler holds across the entire unanswered Practice drill (including history review and paused replay)
  // until the learner reveals the move via Hint or completes the line.
  const answerHidden = !complete && !(yourMove && moveShown)
  const chapterList = chapters.list
  const currentChapterId = chapters.current
  const tutorContext = useMemo(() => {
    const activeChapter = chapterList.find((c) => c.chapter.id === currentChapterId)
    const activeSlip = wrong && tried !== null && tried.ply === ply ? tried : null
    return buildTutorContext({
      mode: 'practice',
      config,
      tree,
      notes,
      evals,
      progress,
      movesUci: drill.moves,
      viewPly,
      activeNodeId: namedId ?? null,
      answerHidden,
      expectedMoveUci: expectedMove(drill),
      chapter: activeChapter
        ? {
            nodeId: activeChapter.chapter.nodeId,
            name: activeChapter.chapter.name,
            move: activeChapter.chapter.reply,
            learned: activeChapter.learned,
            total: activeChapter.total,
          }
        : null,
      chapterTree,
      lastSlip:
        activeSlip !== null
          ? {
              triedUci: activeSlip.uci,
              triedSan: activeSlip.san,
              ...(activeSlip.consequence?.text ? { note: activeSlip.consequence.text } : {}),
            }
          : null,
      fork: forkVisible ? fork : null,
    })
  }, [chapterList, currentChapterId, wrong, tried, ply, config, tree, notes, evals, progress, drill, viewPly, namedId, answerHidden, chapterTree, forkVisible, fork])
  const slipCount = plySlips.ply === ply ? plySlips.count : 0
  const activeBranchGroup =
    chapterTree?.activeSublineId != null
      ? (chapterTree.groups.find((g) => g.id === chapterTree.activeSublineId) ?? null)
      : null
  const branchKey = chapterTree?.activeSublineId ?? null
  const branchLabel = activeBranchGroup
    ? activeBranchGroup.name
      ? `${activeBranchGroup.name} (${activeBranchGroup.moveLabel})`
      : activeBranchGroup.moveLabel
    : null

  const coach = useVoiceCoach({
    context: tutorContext,
    tree,
    evals,
    notes,
    chapterTree,
    progress,
    branchKey,
    branchLabel,
    proactiveReady: !replaying && !forkPause && !reviewing && !complete,
    userDragging,
    slipCount,
    persistSession: true,
    onNavigate: (dir) => {
      if (dir.action === 'scope_branch' && dir.nodeId) onScope(dir.nodeId)
      else if (dir.action === 'clear_scope') onScope(null)
      else if (dir.action === 'jump_line' && dir.nodeId) onPickLine(dir.nodeId)
    },
  })
  const whiteboardActive = coach.whiteboard !== null
  const demoActive = coach.demo !== null
  const boardSessionActive = whiteboardActive || demoActive
  const exitBoardSession = () => {
    if (whiteboardActive) coach.exitWhiteboard()
    else if (demoActive) coach.exitDemo()
  }
  const boardFen = coach.demoFen ?? shownFen

  // Timers call the latest props through effect events; a newer drill state cancels a pending one.
  // A ply that plays itself (the opponent's, or yours when settled) is no review.
  const selfDelay = replaying ? (ply === 0 ? REPLAY_START_MS : REPLAY_PLY_MS) : forkPause ? FORK_PAUSE_MS : OPPONENT_MS
  // Stepping back, opening the chapter map/popover, or an active Voice Coach pauses every timer (including fast replay and forkPause);
  // an open note or phone sheet holds the normal reply while letting replay/forkPause finish.
  const selfPlay = useEffectEvent(() => onDrill(playItself(drill, rng), soFar(hand)))
  const held = reviewing || mapDialogOpen || treePopoverOpen || coach.active || ((noteOpen || sheet.open) && !replaying && !forkPause)
  useEffect(() => {
    if (!playsItself || held) return
    const timer = setTimeout(selfPlay, selfDelay)
    return () => clearTimeout(timer)
  }, [drill, playsItself, selfDelay, held])

  // Skip the replay: Space, Enter, → (when at live ply) or a click on the board goes to the first ply that waits for you.
  const skipReplay = () => onDrill(takeOver(drill, settled, rng), soFar(hand))

  // Step through history (← / → / Home / End), step Coach whiteboard/demo frames when active, and skip replay when at live ply.
  useWindowKey((e) => {
    if (whiteboardActive) {
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        coach.stepWhiteboardBack()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        coach.stepWhiteboardForward()
      }
      return
    }
    if (demoActive) {
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        coach.stepDemoBack()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        coach.stepDemoForward()
      }
      return
    }
    if (e.key === 'ArrowLeft') {
      if (shownPly > 0) {
        e.preventDefault()
        stepBack()
      }
      return
    }
    if (e.key === 'ArrowRight') {
      if (reviewing) {
        e.preventDefault()
        stepForward()
      } else if (skippable) {
        e.preventDefault()
        skipReplay()
      }
      return
    }
    if (e.key === 'Home') {
      if (ply > 0 && shownPly > 0) {
        e.preventDefault()
        setNoteAt(null)
        setViewPly(0)
      }
      return
    }
    if (e.key === 'End') {
      if (reviewing) {
        e.preventDefault()
        setNoteAt(null)
        setViewPly(null)
      }
      return
    }
    if (!reviewing && skippable && (e.key === ' ' || e.key === 'Enter')) {
      e.preventDefault()
      skipReplay()
    }
  })

  const playMoveRung = useEffectEvent(() => {
    if (expected === null) return
    setNoteAt(null)
    const played = [...hand, { ply, clean: false }] // the move rung is a slip
    onDrill(submitMove(drill, expected), soFar(played))
    onReview(moveKey(drill.fen, expected), false)
    setHand(played)
  })
  // The move rung plays the move by itself, but not a New move's: that one you play (ADR 0013). Whether the move
  // is New doesn't change while it waits: its review is written only once it's played.
  useEffect(() => {
    if (!moveShown || !yourMove || newMove || reviewing || sheet.open || mapDialogOpen || treePopoverOpen || coach.active) return
    const timer = setTimeout(playMoveRung, SHOW_MOVE_MS)
    return () => clearTimeout(timer)
  }, [moveShown, ply, yourMove, newMove, reviewing, sheet.open, mapDialogOpen, treePopoverOpen, coach.active])

  // After the plan's last line nothing follows by itself; an open note, history inspection, dialog, active Voice Coach or hovering post-line actions holds auto-advance.
  const autoAdvancing = complete && !stopped && !noteOpen && !sheet.open && !reviewing && !mapDialogOpen && !treePopoverOpen && !nextPaused && !coach.active
  const nextLine = useEffectEvent(() => onNextLine())
  useEffect(() => {
    if (!autoAdvancing) return
    const timer = setTimeout(nextLine, NEXT_LINE_MS)
    return () => clearTimeout(timer)
  }, [autoAdvancing])

  // A stop's one action (ui-ux 4.2): Keep going, Next chapter (or All chapter lines when scoped), or Review anyway
  // when caught up; or, with nothing left due here and moves due in another opening, Practice there (ui-ux 8.1).
  const next = nextOpening === null ? null : { ...nextOpening, href: learnHash(nextOpening.openingId, undefined, 'practice') }
  const stopHandlers = { onKeepGoing, onNextChapter, onReviewAnyway }
  const scopedStop = stop === 'chapter-done' && session.scopeNodeId !== null
  const own =
    stop === null
      ? null
      : scopedStop
        ? { label: 'All chapter lines', testId: 'practice-clear-scope', run: () => onScope(null) }
        : { ...STOP_ACTIONS[stop], run: stopHandlers[STOP_ACTIONS[stop].run] }
  const stopAction =
    next === null
      ? (own?.run ?? null)
      : () => {
          location.hash = next.href
        }
  // Whether the stop's own action is the primary one (no other opening to go to).
  const ownPrimary = next === null
  // Enter is the next step: Next after a line, else a stop's one action (a button or link in focus keeps the key).
  useWindowKey((e) => {
    if (boardSessionActive || reviewing || (!complete && !stopped) || e.key !== 'Enter') return
    e.preventDefault()
    if (stopAction !== null) stopAction()
    else onNextLine()
  })

  // Escape exits whiteboard / stops active speech/thinking (without turning off Live Tutor hands-free listening)
  // before closing an open note or history inspection.
  useWindowKey((e) => {
    if (e.key !== 'Escape' || mapDialogOpen || treePopoverOpen) return
    const busy =
      coach.phase === 'transcribing' ||
      coach.phase === 'thinking' ||
      coach.phase === 'teaching' ||
      coach.phase === 'speaking' ||
      (!coach.tutorMode && coach.phase === 'listening')
    if (busy) {
      coach.stop()
      if (demoActive) coach.exitDemo()
      return
    }
    if (whiteboardActive) {
      coach.exitWhiteboard()
      return
    }
    if (demoActive) {
      coach.exitDemo()
      return
    }
    if (coach.coachMarks !== null) {
      coach.clearMarks()
      return
    }
    if (coach.errorMessage !== null) {
      coach.dismissError()
      return
    }
    if (noteOpen) setNoteAt(null)
    else if (reviewing) setViewPly(null)
  })

  // Board sound (ADR 0016): each ply as it lands (your move dropped or clicked at once, anything else after its
  // slide; a replay's quieter), and "done" once the line is complete. A mount or a jump is silent.
  const landMs = dropped === ply - 1 ? 0 : replayed ? REPLAY_ANIMATION_MS : BOARD_SLIDE_MS
  useMoveSound(drill.moves, { quiet: replayed, landMs })
  useSoundWhen(complete, 'done', { landMs, afterMs: DONE_AFTER_MS })

  /** Tries your move (standard UCI), dropped, clicked or typed: a try like any; true if it was the book move. */
  const tryMove = (uci: string): boolean => {
    const next = submitMove(drill, uci)
    setNoteAt(null)
    if (next.lastResult === 'correct') {
      // Exactly one review per move, once it's played.
      const clean = cleanSoFar
      const played = [...hand, { ply, clean }]
      onDrill(next, soFar(played))
      onReview(moveKey(drill.fen, uci), clean)
      setHand(played)
      setDropped(ply)
      return true
    }
    onDrill(next, soFar(hand))
    // Wrong or illegal: keep the selection and say what a legal one costs against the taught move (`judgeTry`). A
    // move as good as the taught one is said in a neutral tone; any other flashes the target, and it is the move's
    // slip if none came before.
    const attempt =
      next.lastResult === 'wrong' && expected !== null ? { uci, san: uciToSan(drill.fen, uci), consequence: judgeTry(evals, drill.fen, expected, uci, side) } : null
    const alsoGood = attempt?.consequence?.kind === 'equal'
    const after = alsoGood ? { ...attemptsHere, alsoGood } : { ...attemptsHere, notAlsoGood: true }
    if (!alsoGood) {
      input.flashWrong(uci.slice(2, 4))
      play('wrong', { gain: WRONG_GAIN })
      setPlySlips((prev) => ({ ply, count: prev.ply === ply ? prev.count + 1 : 1 }))
    }
    slipIfNow(after, presses)
    setAttempts({ ply, ...after })
    setTried(attempt ? { ply, ...attempt } : null)
    return false
  }

  // Your board input: disabled while inspecting history or viewing a Coach whiteboard/demo so pieces can't accidentally slip.
  const input = useBoardInput({ fen: boardFen, side, yourMove: yourMove && !reviewing && !boardSessionActive, onTry: tryMove })
  // Clicking the board exits a Coach whiteboard/demo cleanly, snaps back to live when reviewing history, or skips replay.
  const onSquareClick = (args: SquareHandlerArgs) =>
    boardSessionActive ? exitBoardSession() : reviewing ? stepLive() : skippable ? skipReplay() : input.options.onSquareClick(args)

  /** A move typed in the field: closed, then tried as a drop is (a wrong one's slip line then shows). */
  const typed = (uci: string) => {
    typedMove.close()
    tryMove(uci)
  }

  /** One rung up the ladder. Any press makes the review a slip, counted once per move. */
  const hint = () => {
    if (rungs.next === null || reviewing) return
    const asked = press(rungs)
    slipIfNow(attemptsHere, asked)
    setNoteAt(null)
    setPressed({ ply, asked })
  }

  // V, W, H and S (ui-ux 4.4): Live tutor, Why, Hint and Skip, through the key filter. During replay, S skips replay first.
  const playing = !stopped && !complete
  const canHint = playing && !reviewing && !boardSessionActive && rungs.next !== null && yourMove && expected !== null
  // "/" opens the move field on your move (ui-ux 8.2); it closes with the move played, or when the ply moves on.
  const typedMove = useTypedMove(ply, playing && !reviewing && !boardSessionActive && yourMove && expected !== null)
  useWindowKey((e) => {
    if (isShortcut(e, 'v')) {
      e.preventDefault()
      coach.toggleTutorMode()
    } else if (whyNote !== undefined && isShortcut(e, 'w')) {
      e.preventDefault()
      toggleNote(whyPly)
    } else if (canHint && isShortcut(e, 'h')) {
      e.preventDefault()
      hint()
    } else if (playing && !boardSessionActive && isShortcut(e, 's')) {
      e.preventDefault()
      if (!reviewing && skippable) skipReplay()
      else onSkip()
    }
  })

  // The board's square layers: during Coach whiteboard/demo show only demo move + check; else last move, picked piece, wrong flash,
  // legal destinations, check glow, and hint rings (only when at live ply).
  const squareStyles = boardSessionActive
    ? paintSquares([...lastMoveLayers(coach.demoLastMoveUci), ...checkLayers(boardFen)])
    : (() => {
        const layers: SquareLayer[] = input.layers(shownPly > 0 ? drill.moves[shownPly - 1] : null)
        if (!reviewing && yourMove && expected !== null) {
          if (rungs.shown.includes('piece') || moveShown) layers.push([expected.slice(0, 2), RING])
          if (moveShown) layers.push([expected.slice(2, 4), RING])
        }
        return paintSquares(layers)
      })()

  // A line back after a slip: the active ('now') entry, or the entry just completed, is a retry.
  const activeEntry =
    session.plan.find((e) => e.state === 'now') ??
    (completed !== null
      ? session.plan.findLast((e) => e.leafId === completed.leafId && (e.state === 'clean' || e.state === 'slipped'))
      : undefined)
  const again = activeEntry?.retryOf != null

  // The status, announced by a visually hidden live region: the turn, a wrong attempt, the result, the stop.
  // What shows instead is the board, the cue and the foot's result (ADR 0015).
  const lineOutcome = lineResult(handClean, hand.length)
  const counted = hand.length === 0 ? null : lineOutcome.text
  const score = planScore(session.plan)
  let status: string
  let stopText: string | null = null // a stop's one line, beside its action; after a plan's lines, in its result
  const scopeName = chapterTree?.scopedNode ? (chapterTree.scopedNode.name ?? chapterTree.scopedNode.moveLabel) : null
  const chapterName = chapters.list.find((c) => c.chapter.id === chapters.current)?.chapter.name
  const doneTarget = scopeName ?? chapterName
  const chapterDone = doneTarget === undefined ? 'All caught up' : `All caught up in ${doneTarget}`
  if (sessionDone) {
    status = sessionResult(score, null).text
    if (stop === 'caught-up') stopText = 'All caught up'
    if (stop === 'chapter-done') stopText = chapterDone
  } else if (stop === 'chapter-done') {
    status = stopText = chapterDone
  } else if (stop === 'caught-up') {
    status = stopText = 'All caught up'
  } else if (complete) status = 'Line complete!'
  else if (replaying || (playsItself && !opponentToMove)) status = 'Replaying…'
  else if (opponentToMove) status = `${SIDE_LABEL[opponent]} replies…`
  else if (wrong) status = alsoGoodNow ? 'Also good' : 'Not quite'
  else status = 'Your move'

  // After the plan's last line the session's result is the status; the line's own follows, named. A line with no
  // move played by hand has no count to say ("Line complete!" alone, never "0 of 0").
  const lineSaid = !complete || counted === null ? null : sessionDone ? `This line: ${counted}` : counted
  const detail = [lineSaid, stopText === status ? null : stopText].filter((part) => part !== null).join('. ')
  // Before "Your move", what the opponent just played (ui-ux 3.6): the reply, the fork's new reply, the last ply of a
  // replay once it hands over. Its own span, so the status keeps its titles.
  const heard = yourMove ? heardMove(line.map((m) => m.san), side) : ''
  // What the foot shows once a line is done (ADR 0015): the plan's result with its stop's line, else the line's.
  const outcome = sessionDone ? sessionResult(score, stopText) : complete ? lineOutcome : null

  // The moves so far, as the line panel shows them.
  const accentPly = fork?.ply ?? -1
  const cells: LineCell[] = line.map((move, i) => {
    const mine = moverAt(i) === side
    const byHand = hand.find((h) => h.ply === i)
    const key = mine && byHand ? moveKey(i === 0 ? DEFAULT_POSITION : line[i - 1].fen, move.uci) : null
    return {
      san: move.san,
      mine,
      replayed: mine ? byHand === undefined : i < replayTo,
      accent: i === accentPly,
      slipped: byHand?.clean === false,
      cue: key !== null && notes.cues && Object.hasOwn(notes.cues, key) ? parseCue(notes.cues[key]) : null,
      note: i === toAnswer || offeredNote(i) === undefined ? null : noteAt === i ? 'open' : 'closed',
    }
  })

  // Clicking a move in This line steps the board to that ply; if its note was already open, toggleNote closes it and returns to live.
  const jumpPly = (targetPly: number) => {
    const i = targetPly - 1
    const hasNote = i !== toAnswer && offeredNote(i) !== undefined
    if (hasNote && noteAt === i) {
      if (viewPly === targetPly) setViewPly(null)
      return
    }
    if (!hasNote && noteAt !== null) setNoteAt(null)
    setViewPly(targetPly >= ply ? null : targetPly)
  }

  // Hovering Review / Play on / Analyse pauses the 2.2s auto-advance so the next line never yanks the board away under your pointer.
  const pauseNext = {
    onMouseEnter: () => setNextPaused(true),
    onMouseLeave: () => setNextPaused(false),
  }

  // The foot's left slot (PracticeFoot); the move field, when open, goes before it.
  const footLeft =
    noteText !== undefined ? (
      <p className="practice-note" data-testid="practice-note" ref={showWhole}>
        {noteText}
      </p>
    ) : reviewing ? (
      <p className="practice-reviewing" data-testid="practice-reviewing">
        <span>
          {shownPly === 0 ? `Start position · 0 of ${ply}` : `${moveLabel(shownPly - 1, line[shownPly - 1].san)} · Move ${shownPly} of ${ply}`}
        </span>
        <button type="button" className="text-button practice-back-live" data-testid="practice-back-live" onClick={stepLive}>
          Back to live
        </button>
      </p>
    ) : wrong ? (
      <p className="practice-slip" data-testid="practice-slip">
        {alsoGoodNow ? (
          <span className="slip-consequence" data-testid="slip-consequence" data-kind="equal">
            {slipCost.text}
          </span>
        ) : (
          <span className="practice-slip-head">
            {lastTry && <s data-testid="slip-move">{lastTry.san}</s>} not quite
          </span>
        )}
        {cue && (
          <span className="practice-cue" data-testid="practice-cue">
            {cue.piece && <b>{cue.piece}</b>} <Unbroken text={cue.text} />
          </span>
        )}
        {slipCost && !alsoGoodNow && (
          <span className="slip-consequence" data-testid="slip-consequence" data-kind={slipCost.kind}>
            {slipCost.text}
          </span>
        )}
      </p>
    ) : cue ? (
      <p className="practice-cue" data-testid="practice-cue" key={ply}>
        {newMove && !attemptedWrong && (
          <span className="cue-new" data-testid="cue-new">
            New
          </span>
        )}
        {cue.piece && <b>{cue.piece}</b>}{' '}
        <span className="cue-text">
          <Unbroken text={cue.text} />
        </span>
      </p>
    ) : outcome !== null ? (
      <FootResult result={outcome} testId="practice-outcome" />
    ) : stopText !== null ? (
      <p className="practice-stop" data-testid="practice-stop">
        {stopText}
      </p>
    ) : !wide && cells.length > 0 ? (
      <LineStrip cells={cells} />
    ) : null

  const picker = chapters.list.length > 0 ? <ChapterPicker chapters={chapters.list} current={chapters.current} onPick={onPickChapter} /> : null
  // The family only when it says something the chapter does not (a chapter sharing its family adds " · {reply}").
  const chapter = chapters.list.find((c) => c.chapter.id === chapters.current)?.chapter
  const chapterFamily = chapter?.name.replace(` · ${chapter.reply}`, '')
  const nameWithoutChapter = named !== null && named.context === chapterFamily ? { ...named, context: null } : named

  return (
    <div className="practice-shell" data-wide={wide || undefined} data-testid="drill-line" data-line={formatLine(line.map((m) => m.san))}>
      <a className="skip-link" href={`#${PRACTICE_ACTIONS_ID}`} onClick={skipToControls}>
        Skip to controls
      </a>
      {wide && (
        <div className="practice-rail practice-rail--left">
          <VoiceCoachPanel coach={coach} context={tutorContext} mode="practice" />
          <LinePanel cells={cells} onNote={toggleNote} activePly={reviewing ? shownPly : null} onJumpPly={jumpPly} />
        </div>
      )}
      <section className="practice-main">
        <PracticeHeader
          name={nameWithoutChapter}
          no={session.lineNo}
          again={again}
          sheet={sheet.phone ? { open: sheet.open, onOpen: sheet.show, id: sheet.id, label: chapter?.name ?? 'Practice' } : undefined}
        >
          {/* With the side panels the session rail has the chapter picker and tree; on tablet the header holds
              the chapter picker, plan dots and a Tree popover; on phone the sheet holds the chapters and tree. */}
          {!wide && (
            <>
              {!sheet.phone && picker}
              <PlanDots tree={tree} plan={session.plan} />
              {!sheet.phone && chapterTree !== null && (
                <div className="practice-tree-pop-wrap" ref={treePopWrapRef}>
                  <button
                    ref={treePopToggleRef}
                    type="button"
                    className="text-button practice-tree-toggle"
                    data-testid="practice-tree-toggle"
                    aria-haspopup="dialog"
                    aria-expanded={treePopoverOpen}
                    onClick={() => setTreePopOpen((o) => !o)}
                  >
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                      <circle cx="2.5" cy="7" r="1.5" fill="currentColor" stroke="none" />
                      <circle cx="11.5" cy="3" r="1.5" fill="currentColor" stroke="none" />
                      <circle cx="11.5" cy="11" r="1.5" fill="currentColor" stroke="none" />
                      <path d="M4 7h3M7 7V3h3M7 7v4h3" strokeLinejoin="round" />
                    </svg>
                    Tree
                  </button>
                  {treePopoverOpen && (
                    <div ref={treePopRef} className="practice-tree-pop" role="dialog" aria-label="Chapter tree" data-testid="practice-tree-pop">
                      <div className="practice-tree-pop-head">
                        <span className="practice-tree-pop-title">{chapterTree.chapter.name}</span>
                        <button
                          type="button"
                          className="text-button session-map-btn"
                          data-testid="chapter-map-open"
                          onClick={() => {
                            setTreePopOpen(false)
                            setMapOpen(true)
                          }}
                        >
                          Map
                        </button>
                      </div>
                      <ChapterTree
                        data={chapterTree}
                        onPickLeaf={(leafId) => {
                          setTreePopOpen(false)
                          onPickLine(leafId)
                        }}
                        onScope={(nodeId) => {
                          setTreePopOpen(false)
                          onScope(nodeId)
                        }}
                      />
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </PracticeHeader>
        {sheet.open && (
          <SessionSheet id={sheet.id} label="Session" onClose={sheet.hide}>
            {chapterTree !== null && (
              <div className="session-sheet-head">
                <span className="session-sheet-title">{chapterTree.chapter.name}</span>
                <button
                  type="button"
                  className="text-button session-map-btn"
                  data-testid="chapter-map-open"
                  onClick={() => {
                    sheet.hide()
                    setMapOpen(true)
                  }}
                >
                  Tree map
                </button>
              </div>
            )}
            {chapters.list.length > 0 && (
              <ChapterList
                chapters={chapters.list}
                current={chapters.current}
                onPick={(id) => {
                  sheet.hide()
                  if (id !== chapters.current) onPickChapter(id)
                }}
              />
            )}
            {chapterTree !== null && (
              <div className="session-sheet-tree">
                <ChapterTree
                  data={chapterTree}
                  onPickLeaf={(leafId) => {
                    sheet.hide()
                    onPickLine(leafId)
                  }}
                  onScope={(nodeId) => {
                    sheet.hide()
                    onScope(nodeId)
                  }}
                />
              </div>
            )}
          </SessionSheet>
        )}
        <div className="practice-board" data-reviewing={reviewing || undefined} data-coach-demo={boardSessionActive || undefined}>
          <Board
            fen={boardFen}
            orientation={side}
            coachMarks={coach.coachMarks}
            options={{
              id: 'practice',
              ...input.options,
              onPieceDrag: (args) => {
                setUserDragging(true)
                input.options.onPieceDrag(args)
              },
              onPieceDragCancel: () => {
                setUserDragging(false)
                input.options.onPieceDragCancel()
              },
              onPieceDrop: (args) => {
                setUserDragging(false)
                return input.options.onPieceDrop(args)
              },
              onSquareClick,
              squareStyles,
              ...(reduced
                ? { showAnimations: false }
                : boardSessionActive
                  ? { animationDurationInMs: BOARD_SLIDE_MS }
                  : !reviewing && replayed
                    ? { animationDurationInMs: REPLAY_ANIMATION_MS }
                    : {}),
            }}
          >
            {fork && forkVisible && !boardSessionActive && <ForkOverlay fork={fork} orientation={side} now={shownPly > fork.ply} />}
          </Board>
        </div>
        <PracticeFoot
          left={
            typedMove.typing ? (
              <>
                <TypedMove fen={drill.fen} onMove={typed} onClose={typedMove.close} />
                {footLeft}
              </>
            ) : (
              footLeft
            )
          }
        >
          {(!stopped || complete) && (
            <span className="practice-step" role="group" aria-label="Step through moves">
              <button
                type="button"
                className="practice-step-btn"
                data-testid="practice-step-back"
                aria-label="Step back"
                title="Step back (←)"
                disabled={!canStepBack || boardSessionActive}
                onClick={stepBack}
              >
                <StepIcon kind="prev" />
              </button>
              <button
                type="button"
                className="practice-step-btn"
                data-testid="practice-step-forward"
                data-live={reviewing || undefined}
                aria-label="Step forward"
                title="Step forward (→)"
                disabled={!canStepForward || boardSessionActive}
                onClick={stepForward}
              >
                <StepIcon kind="next" />
              </button>
            </span>
          )}
          {whyNote !== undefined && (
            <button
              type="button"
              data-testid="practice-why"
              aria-expanded={noteAt === whyPly}
              title="Why (W)"
              onClick={() => toggleNote(whyPly)}
            >
              Why
            </button>
          )}
          {playing && (
            <>
              {/* Gone once the ladder has nothing left to give; between your moves it waits, naming no rung. */}
              {rungs.next !== null && (
                <button
                  type="button"
                  data-testid="practice-hint"
                  disabled={!yourMove || expected === null || reviewing || boardSessionActive}
                  onClick={hint}
                >
                  Hint{yourKey !== null && <span className="hint-rung"> {rungs.next}</span>}
                </button>
              )}
              <button type="button" data-testid="practice-skip" onClick={onSkip}>
                Skip
              </button>
            </>
          )}
          {complete && completed && (
            <>
              <button type="button" data-testid="practice-review" onClick={onReviewLine} {...pauseNext}>
                Review
              </button>
              <button type="button" data-testid="practice-play-on" onClick={onPlayOn} {...pauseNext}>
                Play on
              </button>
              {/* The line's last position on Lichess's analysis board (ui-ux 8.3): only once it's played, so it can't
                  look up a move you are asked for. */}
              <a href={lichessAnalysisUrl(drill.fen, side)} target="_blank" rel="noopener noreferrer" data-testid="practice-analyse" {...pauseNext}>
                Analyse
              </a>
            </>
          )}
          {complete && !stopped && (
            <button
              type="button"
              className="practice-next-btn"
              data-primary
              data-advancing={autoAdvancing || undefined}
              data-testid="practice-next"
              onClick={onNextLine}
            >
              Next <EnterKey />
            </button>
          )}
          {/* A stop's one action is the primary one, with ↵ as Next has; Review anyway beside Next chapter stays plain.
              With another opening due, its link is the one action and the stop's own stay beside it, plain. */}
          {stop === 'chapter-done' && (
            <button type="button" data-testid="practice-review-anyway" onClick={onReviewAnyway}>
              Review anyway
            </button>
          )}
          {own !== null && (
            <button type="button" data-primary={ownPrimary || undefined} data-testid={own.testId} onClick={own.run}>
              {own.label}
              {ownPrimary && (
                <>
                  {' '}
                  <EnterKey />
                </>
              )}
            </button>
          )}
          {next !== null && (
            <a href={next.href} data-primary data-testid="practice-next-opening">
              Next: {next.name} · {next.due} due <EnterKey />
            </a>
          )}
        </PracticeFoot>
        {!wide && <VoiceCoachPanel coach={coach} context={tutorContext} mode="practice" compact />}
      </section>
      {wide && (
        <SessionPanel
          listHead={picker}
          chapterTree={chapterTree}
          onPickLeaf={onPickLine}
          onScope={onScope}
          onOpenMap={chapterTree !== null ? () => setMapOpen(true) : undefined}
        />
      )}
      {chapterTree !== null && (
        <ChapterMapDialog
          open={mapDialogOpen}
          data={chapterTree}
          onClose={() => setMapOpen(false)}
          onPickLeaf={onPickLine}
          onScope={onScope}
        />
      )}
      <p className="visually-hidden" role="status" data-testid="practice-live">
        <span data-testid="practice-heard">{heard}</span>
        {heard !== '' && ' '}
        <span data-testid="drill-status">{status}</span>
        {detail !== '' && <span data-testid="practice-result">{sessionDone ? '. ' : ' '}{detail}</span>}
      </p>
    </div>
  )
}

/**
 * An opened note is shown whole: on a phone a long one can run past the room kept for the foot, so the shell scrolls
 * it into view above the bar (its scroll padding); where it already shows, nothing moves.
 */
function showWhole(note: HTMLElement | null): void {
  note?.scrollIntoView({ block: 'nearest' })
}
