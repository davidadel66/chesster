import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createEngine, engineSupported, engineUrlParam } from '../game/engine'
import type { BotEngine } from '../game/engine'
import { prefersReducedMotion } from '../motion'
import type { ChapterTreeData } from '../practice/chapterTree'
import { emptyProgress } from '../progress/progress'
import type { Progress } from '../progress/progress'
import type { EvalTable, NoteTable, OpeningTree } from '../tree/types'
import type { TutorContext } from '../tutor/context'
import { TutorApiError, cleanForSpeech, createTutorHarness } from '../tutor/harness'
import type { TutorHarness } from '../tutor/harness'
import type { TutorTurnKind } from '../tutor/prompt'
import { createTutorToolExecutor } from '../tutor/tools'
import type { AnalysePositionFn, BoardDirective, DemoFrame, WhiteboardBeat } from '../tutor/tools'
import { VoiceError, createVoiceController } from '../tutor/voice'
import type { VoiceController, VoiceControllerOptions } from '../tutor/voice'
import type { CoachMarks } from './StudyBoard'

export type CoachPhase = 'idle' | 'listening' | 'transcribing' | 'thinking' | 'teaching' | 'speaking' | 'error'

export interface CoachDemo {
  startFen: string
  moves: DemoFrame[]
  /** 0 = startFen; 1..moves.length = after moves[step - 1]. */
  step: number
  playing: boolean
  caption: string
}

export interface CoachWhiteboard {
  beats: WhiteboardBeat[]
  beatIndex: number
  moveStep: number
  fen: string
  lastMoveUci: string | null
  marks: CoachMarks | null
  active: boolean
}

export interface QuickTrigger {
  label: string
  prompt: string
}

export interface UseVoiceCoachOptions {
  /** Live, spoiler-safe TutorContext snapshot for the current board position. */
  context: TutorContext
  tree: OpeningTree
  evals: EvalTable
  notes: NoteTable
  /** Optional chapter tree for chapter overview, subline detection, and navigation directives. */
  chapterTree?: ChapterTreeData | null
  /** Optional progress record for completion and anti-spoiler checks inside tools. */
  progress?: Progress
  /** Handler for `navigate_practice` directives (Practice mode). */
  onNavigate?: (directive: Extract<BoardDirective, { type: 'navigate' }>) => void
  /** Optional explicit subline/branch identity for proactive branch-switch detection (auto-derived when omitted). */
  branchKey?: string | null
  /** Optional human-readable subline/branch label for proactive branch-switch narration (auto-derived when omitted). */
  branchLabel?: string | null
  /** Optional readiness gate for proactive triggers (defaults to true; set false during fast auto-replay). */
  proactiveReady?: boolean
  /** Set true while the student is actively dragging a piece so proactive speech never interrupts mid-move. */
  userDragging?: boolean
  /** Optional slip count at the current ply (when omitted, repeated slips at the same FEN are tracked automatically). */
  slipCount?: number
  /** Minimum quiet breathing room (ms) between proactive voiceovers (default 12000). */
  proactiveCooldownMs?: number
  /** Persist Live Tutor toggle and proactive dedup across line-switch remounts (default true). */
  persistSession?: boolean
  /** Optional Stockfish worker URL override (defaults to `engineUrlParam()`). */
  engineUrl?: string
  /** Optional overrides / test seams for `createVoiceController`. */
  voiceOptions?: Partial<VoiceControllerOptions>
  /** Optional chat endpoint override for `createTutorHarness`. */
  harnessEndpoint?: string
  /** Optional fetch implementation override. */
  fetch?: typeof globalThis.fetch
}

export interface VoiceCoachState {
  phase: CoachPhase
  configured: boolean | null
  /** Dynamic hands-free Live Tutor mode ON/OFF. */
  tutorMode: boolean
  /** Mutes hands-free mic while keeping proactive branch/slip coaching active. */
  micMuted: boolean
  /** Enables/disables proactive chapter intro, branch-switch, and slip voiceovers while Live Tutor is ON. */
  proactiveOn: boolean
  micLevel: number
  outputLevel: number
  statusWhisper: string | null
  subtitle: string | null
  captionsOn: boolean
  canReplay: boolean
  errorMessage: string | null
  coachMarks: CoachMarks | null
  /** Synchronized beat-by-beat whiteboard session, or null when inactive. */
  whiteboard: CoachWhiteboard | null
  demo: CoachDemo | null
  /** Convenience FEN for the active whiteboard or demo frame, or null when neither is active. */
  demoFen: string | null
  /** Convenience UCI move for the active whiteboard or demo frame, or null. */
  demoLastMoveUci: string | null
  /**
   * True while Voice Coach is actively busy (transcribing, thinking, speaking, teaching,
   * one-shot push-to-talk listening, whiteboard active, or demo active).
   * Remains FALSE during passive hands-free Live Tutor ambient listening so board timers run freely.
   */
  active: boolean
  toggleTutorMode: () => void
  toggleMicMute: () => void
  toggleProactive: () => void
  /** Single quiet fallback action to explain the current position/slip on the whiteboard. */
  explainNow: () => void
  stepWhiteboardBack: () => void
  stepWhiteboardForward: () => void
  exitWhiteboard: () => void
  stepDemoBack: () => void
  stepDemoForward: () => void
  exitDemo: () => void
  clearMarks: () => void
  toggleVoice: () => void
  askPrompt: (prompt: string) => void
  stop: () => void
  replay: () => void
  toggleCaptions: () => void
  dismissError: () => void
}

export const CAPTIONS_STORAGE_KEY = 'chesster.coach.captions'
export const UNCONFIGURED_WHISPER = 'Set OPENROUTER_API_KEY in .env or .env.local to enable Voice Coach'
export const DEMO_STEP_MS = 900
const DEMO_FIRST_STEP_MS = 450
export const WHITEBOARD_MOVE_MS = 650
const WHITEBOARD_FIRST_MOVE_MS = 220
export const WHITEBOARD_HOLD_MS = 1_800
export const PROACTIVE_COOLDOWN_MS = 12_000
const PROACTIVE_DEBOUNCE_MS = 280
const PROACTIVE_SLIP_DEBOUNCE_MS = 220

interface PositionSlipTracker {
  count: number
  activeUci: string | null
  fired: boolean
}

/** Shared session store so Live Tutor mode & proactive dedup survive PracticePanel/ExplorePanel line remounts. */
interface LiveTutorSessionStore {
  tutorMode: boolean
  micMuted: boolean
  proactiveOn: boolean
  introducedScopes: Set<string>
  lastBranchByScope: Map<string, { key: string; label: string }>
  /** Timestamp of last `[PROACTIVE_BRANCH_SWITCH]` to throttle rapid repeated branch-hopping without blocking slips or new chapters. */
  lastBranchSwitchAt: number
  shownUnconfiguredOnce: boolean
}

function createEmptySessionStore(): LiveTutorSessionStore {
  return {
    tutorMode: false,
    micMuted: false,
    proactiveOn: true,
    introducedScopes: new Set(),
    lastBranchByScope: new Map(),
    lastBranchSwitchAt: 0,
    shownUnconfiguredOnce: false,
  }
}

let sharedSessionStore: LiveTutorSessionStore = createEmptySessionStore()

/** Resets persisted Live Tutor session state (useful between automated tests). */
export function resetVoiceCoachSession(): void {
  sharedSessionStore = createEmptySessionStore()
}

function buildExplainPrompt(context: TutorContext): string {
  const { repertoire, position } = context
  if (repertoire.lastSlip !== null) {
    const tried = repertoire.lastSlip.triedSan
    return repertoire.answerHidden
      ? `Why is ${tried} not the repertoire move here? Show why it fails on the whiteboard without giving away the hidden answer.`
      : `Why is ${tried} not the repertoire move here? Show the concrete refutation on the whiteboard.`
  }
  if (repertoire.fork !== null) {
    return repertoire.answerHidden
      ? `Explain what changed between ${repertoire.fork.earlierMove} and ${repertoire.fork.nowMove} on the whiteboard without revealing the hidden move.`
      : `Compare ${repertoire.fork.earlierMove} and ${repertoire.fork.nowMove} on the whiteboard and explain what changes in our plan.`
  }
  if (repertoire.siblings.length >= 2) {
    return repertoire.answerHidden
      ? 'Explain the key strategic idea at this fork on the whiteboard without spoiling the exact move.'
      : 'Explain this position and how the main sibling lines differ on the whiteboard.'
  }
  if (!repertoire.answerHidden && position.movesSan.length > 0) {
    const lastSan = position.movesSan[position.movesSan.length - 1]
    return `Explain why ${lastSan} is played here and what the main plan is on the whiteboard.`
  }
  return repertoire.answerHidden
    ? 'Explain why we are here and what strategic goal I should aim for on the whiteboard, without naming or revealing the hidden move.'
    : 'Explain the goal and main plan in this position on the whiteboard.'
}

/**
 * Returns a single clear fallback trigger when Live Tutor is off or muted:
 * `"Why not <slip>?"` right after a slip, or `"Explain this"` otherwise.
 */
export function buildQuickTriggers(context: TutorContext): QuickTrigger[] {
  if (context.repertoire.lastSlip !== null) {
    return [
      {
        label: `Why not ${context.repertoire.lastSlip.triedSan}?`,
        prompt: buildExplainPrompt(context),
      },
    ]
  }
  return [
    {
      label: 'Explain this',
      prompt: buildExplainPrompt(context),
    },
  ]
}

function readCaptionsPref(): boolean {
  try {
    const raw = globalThis.localStorage?.getItem(CAPTIONS_STORAGE_KEY)
    if (raw === '0' || raw === 'false') return false
    return true
  } catch {
    return true
  }
}

function writeCaptionsPref(on: boolean): void {
  try {
    globalThis.localStorage?.setItem(CAPTIONS_STORAGE_KEY, on ? 'true' : 'false')
  } catch {
    // Ignore private-browsing / quota errors.
  }
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError'
}

function buildVocabulary(ctx: TutorContext): string[] {
  const words: string[] = [ctx.opening.name]
  if (ctx.chapter?.name) words.push(ctx.chapter.name)
  if (ctx.repertoire.lineName) words.push(ctx.repertoire.lineName)
  if (ctx.repertoire.lastSlip?.triedSan) words.push(ctx.repertoire.lastSlip.triedSan)
  for (const sib of ctx.repertoire.siblings) {
    if (sib.name) words.push(sib.name)
    words.push(sib.moveLabel)
  }
  for (const san of ctx.position.movesSan.slice(-8)) {
    words.push(san)
  }
  return words
}

function formatVoiceError(err: unknown): { message: string; unconfigured: boolean } {
  if (err instanceof TutorApiError) {
    if (err.status === 503 || err.code === 'unconfigured') {
      return { message: UNCONFIGURED_WHISPER, unconfigured: true }
    }
    return { message: err.message || 'Voice Coach could not reach the server.', unconfigured: false }
  }
  if (err instanceof VoiceError) {
    if (err.code === 'unconfigured') {
      return { message: UNCONFIGURED_WHISPER, unconfigured: true }
    }
    if (err.code === 'mic_denied') {
      return { message: 'Microphone access was blocked — proactive voiceovers stay active, or allow mic access.', unconfigured: false }
    }
    if (err.code === 'unsupported') {
      return { message: 'Microphone capture is unavailable here — tap Explain this instead.', unconfigured: false }
    }
    return { message: err.message || 'Could not hear that clearly — please try again.', unconfigured: false }
  }
  if (err instanceof Error && err.message.trim()) {
    return { message: err.message, unconfigured: false }
  }
  return { message: 'Voice Coach ran into a snag — please try again.', unconfigured: false }
}

/**
 * Derives the major subline identity and label for proactive branch-switch detection.
 * Uses `chapterTree.activeSublineId` directly when a chapter tree is present so sibling leaves
 * inside the same subline (e.g. `8…Bb7` -> `8…Be7`) NEVER trigger a branch switch.
 */
function deriveBranchInfo(
  explicitKey: string | null | undefined,
  explicitLabel: string | null | undefined,
  chapterTree: ChapterTreeData | null,
  context: TutorContext,
): { key: string | null; label: string } {
  if (explicitKey !== undefined) {
    return {
      key: explicitKey,
      label: explicitLabel ?? explicitKey ?? '',
    }
  }

  if (chapterTree) {
    const sublineId = chapterTree.activeSublineId
    if (!sublineId) return { key: null, label: '' }
    const group = chapterTree.groups.find((g) => g.id === sublineId)
    const pathSeg = chapterTree.activePath.find((p) => p.nodeId === sublineId)
    const label =
      explicitLabel ??
      (group
        ? group.name
          ? `${group.name} (${group.moveLabel})`
          : group.moveLabel
        : pathSeg
          ? pathSeg.name
            ? `${pathSeg.name} (${pathSeg.moveLabel})`
            : pathSeg.moveLabel
          : sublineId)
    return { key: sublineId, label }
  }

  const ancestry = context.repertoire.branchAncestry
  if (ancestry.length >= 2) {
    const seg = ancestry[1]
    const label = explicitLabel ?? (seg.name ? `${seg.name} (${seg.moveLabel})` : seg.moveLabel)
    return { key: `anc:${seg.moveLabel}`, label }
  }
  return { key: null, label: '' }
}

/** True when `lastSlip` represents a meaningful mistake rather than an equal ("also good") alternative. */
function isMeaningfulSlip(slip: TutorContext['repertoire']['lastSlip']): boolean {
  if (!slip) return false
  if (slip.note && /is also good/i.test(slip.note)) return false
  if (typeof slip.costCp === 'number' && slip.costCp <= 20) return false
  return true
}

function buildProactiveIntroPrompt(ctx: TutorContext): string {
  const chapterPart = ctx.chapter ? `${ctx.chapter.name} (${ctx.chapter.move})` : ctx.opening.name
  return ctx.repertoire.answerHidden
    ? `Give a brief 1 to 2 sentence GM overview of the broader strategic battle and core goal in ${chapterPart} (calling get_chapter_overview if helpful) with clean whiteboard marks. Do not reveal the hidden move.`
    : `Give a brief 1 to 2 sentence GM overview of the broader strategic battle and core goal in ${chapterPart} (calling get_chapter_overview if helpful) with clean whiteboard marks.`
}

function buildProactiveBranchSwitchPrompt(ctx: TutorContext, fromLabel: string, toLabel: string): string {
  const shift = fromLabel ? `from ${fromLabel} to ${toLabel}` : `into ${toLabel}`
  return ctx.repertoire.answerHidden
    ? `The learner just moved into a different major subline ${shift}. Call compare_siblings or get_chapter_overview if helpful, then explain in 1 to 2 crisp sentences with whiteboard marks how the strategic trade-off and motif shifted here without spoiling the hidden move.`
    : `The learner just moved into a different major subline ${shift}. Call compare_siblings or get_chapter_overview if helpful, then explain in 1 to 2 crisp sentences with whiteboard marks how the strategic trade-off and motif shifted at the fork.`
}

function buildProactiveSlipPrompt(ctx: TutorContext): string {
  const tried = ctx.repertoire.lastSlip?.triedSan ?? 'that move'
  return ctx.repertoire.answerHidden
    ? `The learner slipped a second time on this move, most recently with ${tried}. Verify ${tried} with evaluate_move and give a crisp 1 to 2 sentence strategic and tactical whiteboard explanation showing why it runs into trouble, without revealing the hidden repertoire move.`
    : `The learner slipped a second time on this move, most recently with ${tried}. Verify ${tried} with evaluate_move and give a crisp 1 to 2 sentence strategic and tactical whiteboard refutation showing why it runs into trouble.`
}

const VOICE_STOP_COMMAND_RE = /^(?:stop|quiet|be quiet|shut up|pause|cancel|never ?mind)[.!?,\s]*$/i
const VOICE_REPLAY_COMMAND_RE = /^(?:repeat|replay|say that again|one more time)[.!?,\s]*$/i

interface TurnUiState {
  scopeKey: string
  phase: CoachPhase
  statusWhisper: string | null
  subtitle: string | null
  errorMessage: string | null
}

interface WhiteboardEntry {
  scopeKey: string
  fen: string
  beats: WhiteboardBeat[]
  beatIndex: number
  moveStep: number
  started: boolean
  animating: boolean
  manual: boolean
  playbackDone: boolean
}

interface LiveSnapshot {
  context: TutorContext
  chapterTree: ChapterTreeData | null
  progress: Progress | undefined
  onNavigate: UseVoiceCoachOptions['onNavigate']
  phase: CoachPhase
  configured: boolean | null
  tutorMode: boolean
  micMuted: boolean
  proactiveOn: boolean
  voiceOptions: Partial<VoiceControllerOptions> | undefined
  fetchFn: typeof globalThis.fetch | undefined
  engineUrl: string | undefined
  scopeKey: string
  positionFen: string
  branchKey: string | null
  branchLabel: string
  whiteboardEntry: WhiteboardEntry | null
}

type NavigateDirective = Extract<BoardDirective, { type: 'navigate' }>

interface RuntimeHandles {
  mounted: boolean
  turnGen: number
  abort: AbortController | null
  voice: VoiceController | null
  engine: BotEngine | null
  /** Frozen position snapshot for the currently running Coach turn so mid-turn moves never corrupt tool results or directives. */
  activeTurnContext: TutorContext | null
  activeTurnFen: string | null
  activeTurnScope: string | null
  activeTurnIsProactive: boolean
  activeTurnHasWhiteboard: boolean
  activeTurnHadDirective: boolean
  inFlightTurn: boolean
  replayingWhiteboard: boolean
  /** Queued `navigate_practice` directive flushed only after Round 2 + spoken confirmation finish. */
  pendingNavigate: NavigateDirective | null
  /** Scope key that owns the cached replay audio; cleared whenever opening/chapter changes. */
  replayableScope: string | null
  /** Cached whiteboard beats associated with the last turn for $0 synced Replay. */
  replayableWhiteboard: { scopeKey: string; fen: string; beats: WhiteboardBeat[] } | null
  harnessEntry: {
    tree: OpeningTree
    evals: EvalTable
    notes: NoteTable
    endpoint: string | undefined
    fetchFn: typeof globalThis.fetch | undefined
    harness: TutorHarness
  } | null
}

interface RunPromptOptions {
  turnKind?: TutorTurnKind
  proactive?: boolean
  onCommitted?: () => void
}

/**
 * React hook wiring Chesster's dynamic Live Tutor and synchronized whiteboard coach:
 * hands-free echo-cancelled VAD + `[NO_RESPONSE]` silence gate + proactive transitions +
 * beat-synced `teach_on_board` whiteboard choreography + lazy Stockfish WASM + gapless voice controller.
 */
export function useVoiceCoach(options: UseVoiceCoachOptions): VoiceCoachState {
  const {
    context,
    tree,
    evals,
    notes,
    chapterTree = null,
    progress,
    onNavigate,
    branchKey: explicitBranchKey,
    branchLabel: explicitBranchLabel,
    proactiveReady = true,
    userDragging = false,
    slipCount: explicitSlipCount,
    proactiveCooldownMs = PROACTIVE_COOLDOWN_MS,
    persistSession = true,
    engineUrl,
    voiceOptions,
    harnessEndpoint,
    fetch: fetchFn,
  } = options

  const localStoreRef = useRef<LiveTutorSessionStore | null>(null)
  const getSessionStore = useCallback((): LiveTutorSessionStore => {
    if (persistSession) return sharedSessionStore
    if (localStoreRef.current === null) {
      localStoreRef.current = createEmptySessionStore()
    }
    return localStoreRef.current
  }, [persistSession])

  // Use stable chapter identity (not redacted `context.chapter.nodeId`) so `answerHidden` flips never reset active speech/history mid-line.
  const chapterKey =
    chapterTree?.chapter.id ?? (context.chapter ? `${context.chapter.move}|${context.chapter.name}` : '')
  const scopeKey = `${context.opening.id}::${chapterKey}`
  const positionFen = context.position.fen
  const viewingHistory = context.position.viewingHistory

  const derivedBranch = deriveBranchInfo(explicitBranchKey, explicitBranchLabel, chapterTree, context)
  const branchKey = derivedBranch.key
  const branchLabel = derivedBranch.label

  const slip = context.repertoire.lastSlip
  const meaningfulSlipUci = slip !== null && isMeaningfulSlip(slip) ? slip.triedUci : null

  const [tutorMode, setTutorMode] = useState<boolean>(() => (persistSession ? sharedSessionStore.tutorMode : false))
  const [micMuted, setMicMuted] = useState<boolean>(() => (persistSession ? sharedSessionStore.micMuted : false))
  const [proactiveOn, setProactiveOn] = useState<boolean>(() => (persistSession ? sharedSessionStore.proactiveOn : true))

  const [turnUi, setTurnUi] = useState<TurnUiState>(() => ({
    scopeKey,
    phase: 'idle',
    statusWhisper: null,
    subtitle: null,
    errorMessage: null,
  }))
  const [configured, setConfigured] = useState<boolean | null>(() =>
    voiceOptions?.configured !== undefined ? voiceOptions.configured : null,
  )
  const [micLevel, setMicLevel] = useState(0)
  const [outputLevel, setOutputLevel] = useState(0)
  const [captionsOn, setCaptionsOn] = useState<boolean>(readCaptionsPref)
  // Scoped to `(scopeKey, epoch)` so opening/chapter switches immediately hide stale Replay from prior scopes.
  const [replayEntry, setReplayEntry] = useState<{ scopeKey: string; epoch: number } | null>(null)
  const [scopeEpoch, setScopeEpoch] = useState<{ scopeKey: string; epoch: number }>({ scopeKey, epoch: 0 })
  if (scopeEpoch.scopeKey !== scopeKey) {
    setScopeEpoch({ scopeKey, epoch: scopeEpoch.epoch + 1 })
  }
  const currentEpoch = scopeEpoch.epoch
  // Tagged with `(scopeKey, fen)` so board marks, demos & whiteboards auto-clear when opening/chapter or FEN changes.
  const [marksEntry, setMarksEntry] = useState<{ scopeKey: string; fen: string; marks: CoachMarks } | null>(null)
  const [demoEntry, setDemoEntry] = useState<{ scopeKey: string; fen: string; demo: CoachDemo } | null>(null)
  const [whiteboardEntry, setWhiteboardEntry] = useState<WhiteboardEntry | null>(null)

  const sameScope = turnUi.scopeKey === scopeKey
  const phase: CoachPhase = sameScope ? turnUi.phase : 'idle'
  const statusWhisper = sameScope ? turnUi.statusWhisper : null
  const subtitle = sameScope ? turnUi.subtitle : null
  const errorMessage = sameScope ? turnUi.errorMessage : null
  const canReplay = replayEntry !== null && replayEntry.scopeKey === scopeKey && replayEntry.epoch === currentEpoch

  const activeWhiteboardEntry =
    whiteboardEntry !== null && whiteboardEntry.scopeKey === scopeKey && whiteboardEntry.fen === positionFen
      ? whiteboardEntry
      : null
  const whiteboard: CoachWhiteboard | null = (() => {
    if (!activeWhiteboardEntry) return null
    const beat = activeWhiteboardEntry.beats[activeWhiteboardEntry.beatIndex]
    if (!beat) return null
    const step = Math.max(0, Math.min(beat.moves.length, activeWhiteboardEntry.moveStep))
    const fen = step === 0 ? beat.startFen : beat.moves[step - 1].fen
    const lastMoveUci = step === 0 ? null : beat.moves[step - 1].uci
    const marks: CoachMarks | null =
      activeWhiteboardEntry.started && (beat.arrows.length > 0 || beat.squares.length > 0)
        ? { arrows: beat.arrows, squares: beat.squares }
        : null
    return {
      beats: activeWhiteboardEntry.beats,
      beatIndex: activeWhiteboardEntry.beatIndex,
      moveStep: step,
      fen,
      lastMoveUci,
      marks,
      active: true,
    }
  })()

  const standaloneMarks =
    marksEntry !== null && marksEntry.scopeKey === scopeKey && marksEntry.fen === positionFen
      ? marksEntry.marks
      : null
  const coachMarks: CoachMarks | null = whiteboard !== null ? whiteboard.marks : standaloneMarks

  const demo =
    demoEntry !== null && demoEntry.scopeKey === scopeKey && demoEntry.fen === positionFen
      ? demoEntry.demo
      : null

  const liveRef = useRef<LiveSnapshot>({
    context,
    chapterTree,
    progress,
    onNavigate,
    phase,
    configured,
    tutorMode,
    micMuted,
    proactiveOn,
    voiceOptions,
    fetchFn,
    engineUrl,
    scopeKey,
    positionFen,
    branchKey,
    branchLabel,
    whiteboardEntry: activeWhiteboardEntry,
  })
  const currentEpochRef = useRef(currentEpoch)
  useLayoutEffect(() => {
    currentEpochRef.current = currentEpoch
    liveRef.current = {
      context,
      chapterTree,
      progress,
      onNavigate,
      phase,
      configured,
      tutorMode,
      micMuted,
      proactiveOn,
      voiceOptions,
      fetchFn,
      engineUrl,
      scopeKey,
      positionFen,
      branchKey,
      branchLabel,
      whiteboardEntry: activeWhiteboardEntry,
    }
  })

  const runtimeRef = useRef<RuntimeHandles>({
    mounted: true,
    turnGen: 0,
    abort: null,
    voice: null,
    engine: null,
    activeTurnContext: null,
    activeTurnFen: null,
    activeTurnScope: null,
    activeTurnIsProactive: false,
    activeTurnHasWhiteboard: false,
    activeTurnHadDirective: false,
    inFlightTurn: false,
    replayingWhiteboard: false,
    pendingNavigate: null,
    replayableScope: null,
    replayableWhiteboard: null,
    harnessEntry: null,
  })
  const slipTrackerRef = useRef<Map<string, PositionSlipTracker>>(new Map())

  const restingPhase = useCallback((): CoachPhase => {
    const snap = liveRef.current
    const voice = runtimeRef.current.voice
    if (snap.tutorMode && !snap.micMuted && voice?.isContinuousListening()) {
      return 'listening'
    }
    return 'idle'
  }, [])

  const patchTurnUi = useCallback((patch: Partial<Omit<TurnUiState, 'scopeKey'>>) => {
    const curScope = liveRef.current.scopeKey
    setTurnUi((prev) =>
      prev.scopeKey === curScope
        ? { ...prev, ...patch }
        : {
            scopeKey: curScope,
            phase: 'idle',
            statusWhisper: null,
            subtitle: null,
            errorMessage: null,
            ...patch,
          },
    )
  }, [])

  const analysePosition = useCallback<AnalysePositionFn>(async (fen, opts) => {
    if (!engineSupported()) return { lines: [] }
    const rt = runtimeRef.current
    if (rt.engine === null) {
      rt.engine = createEngine(liveRef.current.engineUrl ?? engineUrlParam())
    }
    try {
      return await rt.engine.analysePosition(fen, opts)
    } catch (err) {
      if (!isAbortError(err)) {
        rt.engine?.dispose()
        rt.engine = null
      }
      throw err
    }
  }, [])

  const ensureVoice = useCallback((): VoiceController => {
    const rt = runtimeRef.current
    if (rt.voice !== null) return rt.voice
    const snap = liveRef.current
    const extra = snap.voiceOptions ?? {}
    const customFetch = snap.fetchFn
    const initialConfigured = extra.configured !== undefined ? extra.configured : snap.configured ?? undefined
    const controller = createVoiceController({
      ...extra,
      ...(initialConfigured !== undefined ? { configured: initialConfigured } : {}),
      ...(customFetch ? { fetch: customFetch } : {}),
      onBeatStart: (beatIndex) => {
        extra.onBeatStart?.(beatIndex)
        if (!rt.mounted || rt.voice !== controller) return
        const reduced = prefersReducedMotion()
        setWhiteboardEntry((entry) => {
          if (entry === null) return entry
          const idx = Math.max(0, Math.min(entry.beats.length - 1, beatIndex))
          const beat = entry.beats[idx]
          return {
            ...entry,
            beatIndex: idx,
            moveStep: reduced ? beat.moves.length : 0,
            started: true,
            animating: !reduced && beat.moves.length > 0,
            manual: false,
            playbackDone: false,
          }
        })
        patchTurnUi({ phase: 'teaching', statusWhisper: null })
      },
      onListeningChange: (st) => {
        extra.onListeningChange?.(st)
        if (!rt.mounted || rt.voice !== controller) return
        setMicLevel(st.micLevel)
        if (st.transcribing) {
          if (!rt.inFlightTurn) {
            patchTurnUi({ phase: 'transcribing', statusWhisper: 'Understanding…' })
          }
        } else if (st.listening) {
          // Do not overwrite thinking/speaking/teaching while a turn is actively running.
          if (!rt.inFlightTurn) {
            const cur = liveRef.current.phase
            if (cur !== 'speaking' && cur !== 'teaching' && cur !== 'thinking') {
              patchTurnUi({ phase: 'listening', statusWhisper: null })
            }
          }
        } else if (!rt.inFlightTurn && liveRef.current.phase === 'listening') {
          patchTurnUi({ phase: 'idle', statusWhisper: null })
        }
      },
      onPlaybackChange: (st) => {
        extra.onPlaybackChange?.(st)
        if (!rt.mounted || rt.voice !== controller) return
        setOutputLevel(st.outputLevel)
        if (st.speaking) {
          const ownScope = rt.activeTurnScope ?? liveRef.current.scopeKey
          rt.replayableScope = ownScope
          setReplayEntry({ scopeKey: ownScope, epoch: currentEpochRef.current })
          const nextPhase: CoachPhase =
            rt.activeTurnHasWhiteboard || rt.replayingWhiteboard ? 'teaching' : 'speaking'
          patchTurnUi({ phase: nextPhase, statusWhisper: null, subtitle: st.activeSubtitle })
        } else {
          patchTurnUi({ subtitle: st.activeSubtitle })
        }
      },
    })
    rt.voice = controller
    return controller
  }, [patchTurnUi])

  const handleDirective = useCallback(
    (directive: BoardDirective) => {
      const rt = runtimeRef.current
      if (!rt.mounted) return
      const snap = liveRef.current
      const targetScope = rt.activeTurnScope ?? snap.scopeKey
      const targetFen = rt.activeTurnFen ?? snap.positionFen
      if (directive.type === 'marks') {
        rt.activeTurnHadDirective = true
        rt.replayableWhiteboard = null
        setWhiteboardEntry(null)
        if (directive.clear || (directive.arrows.length === 0 && directive.squares.length === 0)) {
          setMarksEntry(null)
        } else {
          setMarksEntry({
            scopeKey: targetScope,
            fen: targetFen,
            marks: { arrows: directive.arrows, squares: directive.squares },
          })
        }
        return
      }
      if (directive.type === 'demo') {
        if (directive.moves.length === 0) return
        const reduced = prefersReducedMotion()
        rt.activeTurnHadDirective = true
        rt.replayableWhiteboard = null
        setWhiteboardEntry(null)
        setDemoEntry({
          scopeKey: targetScope,
          fen: targetFen,
          demo: {
            startFen: directive.startFen,
            moves: directive.moves,
            step: reduced ? directive.moves.length : 0,
            playing: !reduced,
            caption: directive.caption,
          },
        })
        return
      }
      if (directive.type === 'whiteboard') {
        if (directive.beats.length === 0) return
        const voice = ensureVoice()
        if (!rt.activeTurnHasWhiteboard) {
          voice.stopSpeaking()
        }
        rt.activeTurnHadDirective = true
        rt.activeTurnHasWhiteboard = true
        rt.replayableWhiteboard = { scopeKey: targetScope, fen: targetFen, beats: directive.beats }
        setMarksEntry(null)
        setDemoEntry(null)
        setWhiteboardEntry({
          scopeKey: targetScope,
          fen: targetFen,
          beats: directive.beats,
          beatIndex: 0,
          moveStep: 0,
          started: false,
          animating: false,
          manual: false,
          playbackDone: false,
        })
        directive.beats.forEach((beat, idx) => {
          const spoken = cleanForSpeech(beat.say)
          if (spoken) {
            voice.enqueueSpeechItem({ text: spoken, beatIndex: idx })
          }
        })
        return
      }
      if (directive.type === 'navigate') {
        // Defer Practice navigation until spoken confirmation finishes so PracticePanel does not unmount mid-turn.
        rt.pendingNavigate = directive
      }
    },
    [ensureVoice],
  )

  const ensureHarness = useCallback((): TutorHarness => {
    const rt = runtimeRef.current
    const cur = rt.harnessEntry
    if (
      cur !== null &&
      cur.tree === tree &&
      cur.evals === evals &&
      cur.notes === notes &&
      cur.endpoint === harnessEndpoint &&
      cur.fetchFn === fetchFn
    ) {
      return cur.harness
    }
    const executor = createTutorToolExecutor({
      getContext: () => rt.activeTurnContext ?? liveRef.current.context,
      tree,
      evals,
      notes,
      analysePosition,
      onDirective: handleDirective,
      getChapterTree: () => liveRef.current.chapterTree,
      getProgress: () => liveRef.current.progress ?? emptyProgress(),
    })
    const harness = createTutorHarness({
      ...(harnessEndpoint !== undefined ? { endpoint: harnessEndpoint } : {}),
      ...(fetchFn !== undefined ? { fetch: fetchFn } : {}),
      executor,
    })
    rt.harnessEntry = { tree, evals, notes, endpoint: harnessEndpoint, fetchFn, harness }
    return harness
  }, [tree, evals, notes, harnessEndpoint, fetchFn, analysePosition, handleDirective])

  // Check `/api/tutor/status` once on mount and clean up audio, mic streams, requests, and lazy Stockfish on unmount.
  useEffect(() => {
    const rt = runtimeRef.current
    rt.mounted = true
    const controller = ensureVoice()
    let cancelled = false

    if (liveRef.current.voiceOptions?.configured === undefined) {
      void controller.checkStatus().then((st) => {
        if (!cancelled && rt.mounted) {
          setConfigured(st.configured)
        }
      })
    }

    return () => {
      cancelled = true
      rt.mounted = false
      rt.turnGen++
      rt.inFlightTurn = false
      rt.abort?.abort()
      rt.abort = null
      rt.activeTurnContext = null
      rt.activeTurnFen = null
      rt.activeTurnScope = null
      rt.activeTurnIsProactive = false
      rt.activeTurnHasWhiteboard = false
      rt.replayingWhiteboard = false
      rt.pendingNavigate = null
      rt.replayableScope = null
      rt.replayableWhiteboard = null
      rt.voice?.dispose()
      rt.voice = null
      rt.engine?.dispose()
      rt.engine = null
    }
  }, [ensureVoice])

  const stop = useCallback(() => {
    const rt = runtimeRef.current
    rt.turnGen++
    rt.inFlightTurn = false
    rt.abort?.abort()
    rt.abort = null
    rt.activeTurnContext = null
    rt.activeTurnFen = null
    rt.activeTurnScope = null
    rt.activeTurnIsProactive = false
    rt.activeTurnHasWhiteboard = false
    rt.replayingWhiteboard = false
    rt.pendingNavigate = null
    rt.voice?.cancelListening()
    rt.voice?.stopSpeaking()
    setWhiteboardEntry(null)
    patchTurnUi({ phase: restingPhase(), statusWhisper: null, errorMessage: null, subtitle: null })
    setOutputLevel(0)
    if (!rt.voice?.isContinuousListening()) {
      setMicLevel(0)
    }
    if (rt.voice?.canReplay() && rt.replayableScope === liveRef.current.scopeKey) {
      setReplayEntry({ scopeKey: liveRef.current.scopeKey, epoch: currentEpochRef.current })
    }
  }, [patchTurnUi, restingPhase])

  // Reset harness history, stale replay audio & in-flight turns when openingId or chapter changes (keeps Live Tutor mic open!).
  const prevScopeRef = useRef(scopeKey)
  useEffect(() => {
    if (prevScopeRef.current === scopeKey) return
    prevScopeRef.current = scopeKey
    const rt = runtimeRef.current
    rt.turnGen++
    rt.inFlightTurn = false
    rt.abort?.abort()
    rt.abort = null
    rt.activeTurnContext = null
    rt.activeTurnFen = null
    rt.activeTurnScope = null
    rt.activeTurnIsProactive = false
    rt.activeTurnHasWhiteboard = false
    rt.replayingWhiteboard = false
    rt.pendingNavigate = null
    rt.replayableScope = null
    rt.replayableWhiteboard = null
    rt.voice?.cancelListening()
    rt.voice?.stopSpeaking()
    rt.harnessEntry?.harness.reset()
  }, [scopeKey])

  // Cancel active proactive turns and exit active/replaying whiteboard playback immediately when the board position moves on.
  const prevFenRef = useRef(positionFen)
  useEffect(() => {
    if (prevFenRef.current === positionFen) return
    prevFenRef.current = positionFen
    const rt = runtimeRef.current
    const shouldHalt =
      rt.activeTurnIsProactive ||
      rt.activeTurnHasWhiteboard ||
      rt.replayingWhiteboard ||
      liveRef.current.whiteboardEntry !== null
    if (shouldHalt) {
      rt.turnGen++
      rt.inFlightTurn = false
      rt.abort?.abort()
      rt.abort = null
      rt.activeTurnContext = null
      rt.activeTurnFen = null
      rt.activeTurnScope = null
      rt.activeTurnIsProactive = false
      rt.activeTurnHasWhiteboard = false
      rt.replayingWhiteboard = false
      rt.pendingNavigate = null
      rt.voice?.stopSpeaking()
      setWhiteboardEntry(null)
      patchTurnUi({ phase: restingPhase(), statusWhisper: null, subtitle: null })
    }
  }, [positionFen, patchTurnUi, restingPhase])

  // Auto-step through standalone demo moves (~900ms per move) while Coach narrates.
  const demoPlaying = demo !== null && demo.playing && demo.step < demo.moves.length
  const demoStep = demo?.step ?? -1
  const demoStartFen = demo?.startFen ?? ''
  useEffect(() => {
    if (!demoPlaying) return
    const delay = demoStep === 0 && demoStartFen === positionFen ? DEMO_FIRST_STEP_MS : DEMO_STEP_MS
    const timer = setTimeout(() => {
      setDemoEntry((entry) => {
        if (entry === null || !entry.demo.playing) return entry
        const nextStep = Math.min(entry.demo.moves.length, entry.demo.step + 1)
        return {
          ...entry,
          demo: {
            ...entry.demo,
            step: nextStep,
            playing: nextStep < entry.demo.moves.length,
          },
        }
      })
    }, delay)
    return () => clearTimeout(timer)
  }, [demoPlaying, demoStep, demoStartFen, positionFen])

  // Auto-animate moves inside the active whiteboard beat (~650ms per move, instant under reduced motion).
  const wbBeat = activeWhiteboardEntry ? activeWhiteboardEntry.beats[activeWhiteboardEntry.beatIndex] ?? null : null
  const wbAnimating =
    activeWhiteboardEntry !== null &&
    wbBeat !== null &&
    activeWhiteboardEntry.animating &&
    activeWhiteboardEntry.moveStep < wbBeat.moves.length
  const wbBeatIndex = activeWhiteboardEntry?.beatIndex ?? -1
  const wbMoveStep = activeWhiteboardEntry?.moveStep ?? -1
  useEffect(() => {
    if (!wbAnimating) return
    const delay = wbMoveStep === 0 ? WHITEBOARD_FIRST_MOVE_MS : WHITEBOARD_MOVE_MS
    const timer = setTimeout(() => {
      setWhiteboardEntry((entry) => {
        if (entry === null || !entry.animating) return entry
        const beat = entry.beats[entry.beatIndex]
        if (!beat) return entry
        const nextStep = Math.min(beat.moves.length, entry.moveStep + 1)
        return {
          ...entry,
          moveStep: nextStep,
          animating: nextStep < beat.moves.length,
        }
      })
    }, delay)
    return () => clearTimeout(timer)
  }, [wbAnimating, wbBeatIndex, wbMoveStep])

  // Hold the final whiteboard position briefly (1800ms) after playback ends unless user manually stepped beats.
  const wbShouldHoldDismiss =
    activeWhiteboardEntry !== null && activeWhiteboardEntry.playbackDone && !activeWhiteboardEntry.manual
  useEffect(() => {
    if (!wbShouldHoldDismiss) return
    const timer = setTimeout(() => {
      setWhiteboardEntry((entry) => (entry !== null && entry.playbackDone && !entry.manual ? null : entry))
    }, WHITEBOARD_HOLD_MS)
    return () => clearTimeout(timer)
  }, [wbShouldHoldDismiss])

  const ensureConfigured = useCallback(
    async (opts?: { silentIfUnconfigured?: boolean }): Promise<boolean> => {
      const rt = runtimeRef.current
      const store = getSessionStore()
      const showUnconfigured = () => {
        if (opts?.silentIfUnconfigured && store.shownUnconfiguredOnce) return
        store.shownUnconfiguredOnce = true
        patchTurnUi({ phase: 'error', statusWhisper: null, errorMessage: UNCONFIGURED_WHISPER })
      }
      if (liveRef.current.configured === true) return true
      if (liveRef.current.configured === false) {
        showUnconfigured()
        return false
      }
      const st = await ensureVoice().checkStatus()
      if (!rt.mounted) return false
      setConfigured(st.configured)
      if (!st.configured) {
        showUnconfigured()
        return false
      }
      return true
    },
    [ensureVoice, getSessionStore, patchTurnUi],
  )

  const runPrompt = useCallback(
    async (prompt: string, runOpts?: RunPromptOptions) => {
      const cleaned = prompt.trim()
      if (!cleaned) return

      const turnKind: TutorTurnKind = runOpts?.turnKind ?? 'direct'
      const isProactive = runOpts?.proactive === true
      const isAmbient = turnKind === 'ambient'

      const rt = runtimeRef.current
      const gen = ++rt.turnGen
      rt.inFlightTurn = true
      rt.abort?.abort()
      rt.abort = null
      rt.pendingNavigate = null
      rt.activeTurnIsProactive = isProactive
      rt.activeTurnHasWhiteboard = false
      rt.activeTurnHadDirective = false
      rt.replayingWhiteboard = false
      rt.voice?.cancelListening()
      if (!isAmbient) {
        rt.voice?.stopSpeaking()
      }

      // Freeze the position context at ask-time so mid-turn board moves never cross-contaminate tools or marks.
      const turnCtx = liveRef.current.context
      const turnFen = liveRef.current.positionFen
      const turnScope = liveRef.current.scopeKey
      const turnEpoch = currentEpochRef.current
      rt.activeTurnContext = turnCtx
      rt.activeTurnFen = turnFen
      rt.activeTurnScope = turnScope

      const ok = await ensureConfigured({ silentIfUnconfigured: isProactive || isAmbient })
      if (!ok || !rt.mounted || gen !== rt.turnGen) {
        if (rt.turnGen === gen) {
          rt.inFlightTurn = false
          rt.activeTurnContext = null
          rt.activeTurnFen = null
          rt.activeTurnScope = null
          rt.activeTurnIsProactive = false
          rt.activeTurnHadDirective = false
        }
        return
      }

      if (!isAmbient) {
        setMarksEntry(null)
        setDemoEntry(null)
        setWhiteboardEntry(null)
        rt.replayableWhiteboard = null
      }
      patchTurnUi({
        phase: 'thinking',
        statusWhisper: isAmbient ? 'Checking…' : 'Reading the position…',
        ...(isAmbient ? {} : { subtitle: null }),
        errorMessage: null,
      })

      const ac = new AbortController()
      rt.abort = ac
      const voice = ensureVoice()
      const harness = ensureHarness()
      let committed = false
      let ambientClearedStale = false
      const commitOnce = () => {
        if (committed) return
        committed = true
        runOpts?.onCommitted?.()
      }

      try {
        const result = await harness.ask(cleaned, turnCtx, {
          signal: ac.signal,
          turnKind,
          onStatus: (whisper) => {
            if (!rt.mounted || gen !== rt.turnGen) return
            patchTurnUi({ statusWhisper: whisper })
          },
          onSentence: (sentence) => {
            if (!rt.mounted || gen !== rt.turnGen) return
            // Avoid double-speaking if teach_on_board already queued synchronized beat narration.
            if (rt.activeTurnHasWhiteboard) return
            if (isAmbient && !ambientClearedStale) {
              ambientClearedStale = true
              voice.stopSpeaking()
              if (!rt.activeTurnHadDirective) {
                rt.replayableWhiteboard = null
                setWhiteboardEntry(null)
                setDemoEntry(null)
                setMarksEntry(null)
              }
            }
            commitOnce()
            voice.enqueueSentence(sentence)
          },
        })
        if (!rt.mounted || gen !== rt.turnGen) return

        if (result.silent) {
          patchTurnUi({ phase: restingPhase(), statusWhisper: null })
          return
        }

        commitOnce()
        if (result.spokenText || rt.activeTurnHasWhiteboard) {
          await voice.flushPlayback()
        }
        if (!rt.mounted || gen !== rt.turnGen) return

        if (rt.activeTurnHasWhiteboard) {
          setWhiteboardEntry((entry) => {
            if (!entry || entry.scopeKey !== turnScope || entry.fen !== turnFen) return entry
            const beat = entry.beats[entry.beatIndex]
            return {
              ...entry,
              moveStep: beat ? beat.moves.length : entry.moveStep,
              animating: false,
              playbackDone: true,
            }
          })
        }
        if (turnKind === 'proactive_branch_switch') {
          getSessionStore().lastBranchSwitchAt = Date.now()
        }
        if (voice.canReplay()) {
          rt.replayableScope = turnScope
          setReplayEntry({ scopeKey: turnScope, epoch: turnEpoch })
        }
        patchTurnUi({ phase: restingPhase(), statusWhisper: null, subtitle: null })

        // Flush any deferred `navigate_practice` directive now that spoken confirmation finished.
        const nav = rt.pendingNavigate
        rt.pendingNavigate = null
        if (nav !== null) {
          liveRef.current.onNavigate?.(nav)
        }
      } catch (err) {
        if (rt.turnGen === gen) rt.pendingNavigate = null
        if (!rt.mounted || gen !== rt.turnGen) return
        if (ac.signal.aborted || isAbortError(err)) {
          patchTurnUi({ phase: restingPhase(), statusWhisper: null })
          return
        }
        const formatted = formatVoiceError(err)
        if (formatted.unconfigured) setConfigured(false)
        if (isProactive && formatted.unconfigured && getSessionStore().shownUnconfiguredOnce) {
          patchTurnUi({ phase: restingPhase(), statusWhisper: null })
          return
        }
        if (formatted.unconfigured) getSessionStore().shownUnconfiguredOnce = true
        patchTurnUi({ phase: 'error', statusWhisper: null, errorMessage: formatted.message })
      } finally {
        if (rt.abort === ac) rt.abort = null
        if (rt.turnGen === gen) {
          rt.inFlightTurn = false
          rt.activeTurnContext = null
          rt.activeTurnFen = null
          rt.activeTurnScope = null
          rt.activeTurnIsProactive = false
          rt.activeTurnHasWhiteboard = false
        }
      }
    },
    [ensureConfigured, ensureVoice, ensureHarness, getSessionStore, patchTurnUi, restingPhase],
  )

  const replay = useCallback(() => {
    const cur = liveRef.current.phase
    if (cur === 'transcribing' || cur === 'thinking') return
    if (!liveRef.current.tutorMode && cur === 'listening') return
    const rt = runtimeRef.current
    const voice = rt.voice
    const curScope = liveRef.current.scopeKey
    const curFen = liveRef.current.positionFen
    if (!voice || !voice.canReplay() || rt.replayableScope !== curScope) return
    const gen = ++rt.turnGen
    const curEpoch = currentEpochRef.current
    rt.inFlightTurn = true
    rt.activeTurnScope = curScope
    const savedWb = rt.replayableWhiteboard
    const hasWbReplay = savedWb !== null && savedWb.scopeKey === curScope && savedWb.fen === curFen
    rt.replayingWhiteboard = hasWbReplay
    if (hasWbReplay) {
      setWhiteboardEntry({
        scopeKey: curScope,
        fen: curFen,
        beats: savedWb.beats,
        beatIndex: 0,
        moveStep: 0,
        started: false,
        animating: false,
        manual: false,
        playbackDone: false,
      })
    }
    patchTurnUi({
      phase: hasWbReplay ? 'teaching' : 'speaking',
      errorMessage: null,
      statusWhisper: null,
    })
    void voice.replayLast().finally(() => {
      if (rt.turnGen === gen) {
        rt.inFlightTurn = false
        rt.activeTurnScope = null
        rt.replayingWhiteboard = false
      }
      if (!rt.mounted || gen !== rt.turnGen) return
      if (hasWbReplay) {
        setWhiteboardEntry((entry) => {
          if (!entry || entry.scopeKey !== curScope || entry.fen !== curFen) return entry
          const beat = entry.beats[entry.beatIndex]
          return {
            ...entry,
            moveStep: beat ? beat.moves.length : entry.moveStep,
            animating: false,
            playbackDone: true,
          }
        })
      }
      if (voice.canReplay() && rt.replayableScope === curScope) {
        setReplayEntry({ scopeKey: curScope, epoch: curEpoch })
      }
      patchTurnUi({ phase: restingPhase(), subtitle: null })
    })
  }, [patchTurnUi, restingPhase])

  // Manage hands-free continuous echo-cancelled VAD while Live Tutor is ON and unmuted.
  useEffect(() => {
    const rt = runtimeRef.current
    if (!tutorMode || micMuted || configured === false) {
      rt.voice?.stopContinuousListening()
      if (!rt.inFlightTurn && liveRef.current.phase === 'listening') {
        patchTurnUi({ phase: 'idle', statusWhisper: null })
      }
      return
    }
    // Wait for initial `/api/tutor/status` check before opening mic so unconfigured setups never flap.
    if (configured === null) return

    let cancelled = false
    const voice = ensureVoice()
    void voice
      .startContinuousListening({
        vocabulary: () => buildVocabulary(liveRef.current.context),
        onUtterance: (text) => {
          if (cancelled || !rt.mounted || !liveRef.current.tutorMode) return
          const trimmed = text.trim()
          if (!trimmed) return
          if (VOICE_STOP_COMMAND_RE.test(trimmed)) {
            stop()
            return
          }
          // Never let ambient self-talk abort an already in-flight user or coach turn.
          if (rt.inFlightTurn) return
          if (VOICE_REPLAY_COMMAND_RE.test(trimmed) && rt.voice?.canReplay()) {
            replay()
            return
          }
          void runPrompt(trimmed, { turnKind: 'ambient', proactive: false })
        },
        onError: (err) => {
          if (cancelled || !rt.mounted) return
          const formatted = formatVoiceError(err)
          if (formatted.unconfigured) {
            setConfigured(false)
            const store = getSessionStore()
            if (!store.shownUnconfiguredOnce) {
              store.shownUnconfiguredOnce = true
              patchTurnUi({ phase: 'error', statusWhisper: null, errorMessage: formatted.message })
            }
            return
          }
          // Mic denied/unsupported: mute mic cleanly while keeping proactive coaching alive!
          getSessionStore().micMuted = true
          setMicMuted(true)
          patchTurnUi({ phase: 'error', statusWhisper: null, errorMessage: formatted.message })
        },
      })
      .catch((err) => {
        if (cancelled || !rt.mounted) return
        const formatted = formatVoiceError(err)
        if (formatted.unconfigured) {
          setConfigured(false)
          const store = getSessionStore()
          if (!store.shownUnconfiguredOnce) {
            store.shownUnconfiguredOnce = true
            patchTurnUi({ phase: 'error', statusWhisper: null, errorMessage: formatted.message })
          }
          return
        }
        getSessionStore().micMuted = true
        setMicMuted(true)
        patchTurnUi({ phase: 'error', statusWhisper: null, errorMessage: formatted.message })
      })

    return () => {
      cancelled = true
      voice.stopContinuousListening()
    }
  }, [tutorMode, micMuted, configured, ensureVoice, getSessionStore, patchTurnUi, replay, runPrompt, stop])

  // Track repeated slips per-mount (never leaking across lines/retries) so 1st slip stays quiet and 2nd slip triggers help.
  useEffect(() => {
    const trackerMap = slipTrackerRef.current
    const posKey = `${scopeKey}|${positionFen}`
    if (meaningfulSlipUci === null) {
      const existing = trackerMap.get(posKey)
      if (existing) existing.activeUci = null
      return
    }
    const existing = trackerMap.get(posKey) ?? { count: 0, activeUci: null, fired: false }
    if (existing.activeUci !== meaningfulSlipUci) {
      existing.count += 1
      existing.activeUci = meaningfulSlipUci
      trackerMap.set(posKey, existing)
    }
  }, [scopeKey, positionFen, meaningfulSlipUci])

  // Proactive Live Tutor auto-triggers (restrained: give the student space to think, never speak at random moments).
  useEffect(() => {
    if (
      !tutorMode ||
      !proactiveOn ||
      !proactiveReady ||
      userDragging ||
      viewingHistory ||
      configured !== true
    ) {
      return
    }
    const rt = runtimeRef.current
    const store = getSessionStore()
    const trackerMap = slipTrackerRef.current
    const posKey = `${scopeKey}|${positionFen}`

    const isBusy = () => {
      const cur = liveRef.current.phase
      return (
        rt.inFlightTurn ||
        cur === 'thinking' ||
        cur === 'speaking' ||
        cur === 'teaching' ||
        cur === 'transcribing'
      )
    }

    const withinBranchCooldown = () =>
      store.lastBranchSwitchAt > 0 && Date.now() - store.lastBranchSwitchAt < proactiveCooldownMs

    // 1. Repeated slip trigger: NEVER interrupt on a 1st slip — only step in on a 2nd+ slip at the same move!
    if (meaningfulSlipUci !== null) {
      const tracker = trackerMap.get(posKey) ?? { count: 1, activeUci: meaningfulSlipUci, fired: false }
      // Treat caller-supplied explicitSlipCount as authoritative when provided.
      const effectiveCount = explicitSlipCount !== undefined ? explicitSlipCount : tracker.count
      if (effectiveCount < 2 || tracker.fired || isBusy()) {
        return
      }
      const targetPosKey = posKey
      const timer = setTimeout(() => {
        if (!rt.mounted || !liveRef.current.tutorMode || !liveRef.current.proactiveOn) return
        const latest = trackerMap.get(targetPosKey)
        if (isBusy() || latest?.fired) return
        void runPrompt(buildProactiveSlipPrompt(liveRef.current.context), {
          turnKind: 'proactive_slip',
          proactive: true,
          onCommitted: () => {
            const cur = trackerMap.get(targetPosKey) ?? {
              count: effectiveCount,
              activeUci: meaningfulSlipUci,
              fired: true,
            }
            cur.fired = true
            trackerMap.set(targetPosKey, cur)
          },
        })
      }, PROACTIVE_SLIP_DEBOUNCE_MS)
      return () => clearTimeout(timer)
    }

    // 2. Tutor start / chapter switch intro (fires ONCE per scopeKey; never blocked by prior chapter's cooldown)
    if (!store.introducedScopes.has(scopeKey)) {
      if (isBusy()) return
      const targetScope = scopeKey
      const initialBranch = branchKey ? { key: branchKey, label: branchLabel } : null
      const timer = setTimeout(() => {
        if (!rt.mounted || !liveRef.current.tutorMode || !liveRef.current.proactiveOn) return
        if (isBusy() || store.introducedScopes.has(targetScope)) return
        void runPrompt(buildProactiveIntroPrompt(liveRef.current.context), {
          turnKind: 'proactive_intro',
          proactive: true,
          onCommitted: () => {
            store.introducedScopes.add(targetScope)
            if (initialBranch) {
              store.lastBranchByScope.set(targetScope, initialBranch)
            }
          },
        })
      }, PROACTIVE_DEBOUNCE_MS)
      return () => clearTimeout(timer)
    }

    // 3. Major subline switch trigger (uses ChapterTreeData.activeSublineId; cooldown only throttles rapid branch-hopping)
    if (branchKey !== null) {
      const prevBranch = store.lastBranchByScope.get(scopeKey)
      if (!prevBranch) {
        store.lastBranchByScope.set(scopeKey, { key: branchKey, label: branchLabel })
        return
      }
      if (prevBranch.key !== branchKey) {
        const toBranch = { key: branchKey, label: branchLabel }
        if (withinBranchCooldown()) {
          // Quietly record the new major subline during rapid branch-hopping so the coach never bursts in randomly later.
          store.lastBranchByScope.set(scopeKey, toBranch)
          return
        }
        if (isBusy()) return
        const fromLabel = prevBranch.label
        const targetScope = scopeKey
        const timer = setTimeout(() => {
          if (!rt.mounted || !liveRef.current.tutorMode || !liveRef.current.proactiveOn) return
          if (isBusy() || withinBranchCooldown()) return
          const latestPrev = store.lastBranchByScope.get(targetScope)
          if (latestPrev?.key === toBranch.key) return
          void runPrompt(buildProactiveBranchSwitchPrompt(liveRef.current.context, fromLabel, toBranch.label), {
            turnKind: 'proactive_branch_switch',
            proactive: true,
            onCommitted: () => {
              store.lastBranchByScope.set(targetScope, toBranch)
              store.lastBranchSwitchAt = Date.now()
            },
          })
        }, PROACTIVE_DEBOUNCE_MS)
        return () => clearTimeout(timer)
      }
    }
  }, [
    tutorMode,
    proactiveOn,
    proactiveReady,
    userDragging,
    viewingHistory,
    configured,
    scopeKey,
    positionFen,
    branchKey,
    branchLabel,
    meaningfulSlipUci,
    explicitSlipCount,
    proactiveCooldownMs,
    getSessionStore,
    runPrompt,
  ])

  const askPrompt = useCallback(
    (prompt: string) => {
      void runPrompt(prompt, { turnKind: 'direct', proactive: false })
    },
    [runPrompt],
  )

  const explainNow = useCallback(() => {
    const prompt = buildExplainPrompt(liveRef.current.context)
    void runPrompt(prompt, { turnKind: 'direct', proactive: false })
  }, [runPrompt])

  const toggleTutorMode = useCallback(() => {
    const store = getSessionStore()
    const next = !liveRef.current.tutorMode
    store.tutorMode = next
    setTutorMode(next)
    if (!next) {
      runtimeRef.current.voice?.stopContinuousListening()
      stop()
      patchTurnUi({ phase: 'idle', statusWhisper: null, subtitle: null, errorMessage: null })
      return
    }
    // Turning Live Tutor ON: verify server status cleanly (show setup whisper once if unconfigured).
    void ensureConfigured({ silentIfUnconfigured: true })
  }, [ensureConfigured, getSessionStore, patchTurnUi, stop])

  const toggleMicMute = useCallback(() => {
    const store = getSessionStore()
    const next = !liveRef.current.micMuted
    store.micMuted = next
    setMicMuted(next)
    if (next) {
      runtimeRef.current.voice?.stopContinuousListening()
      setMicLevel(0)
      if (!runtimeRef.current.inFlightTurn && liveRef.current.phase === 'listening') {
        patchTurnUi({ phase: 'idle', statusWhisper: null })
      }
    }
  }, [getSessionStore, patchTurnUi])

  const toggleProactive = useCallback(() => {
    const store = getSessionStore()
    const next = !liveRef.current.proactiveOn
    store.proactiveOn = next
    setProactiveOn(next)
  }, [getSessionStore])

  const startVoiceTurn = useCallback(async () => {
    const rt = runtimeRef.current
    const gen = ++rt.turnGen
    rt.inFlightTurn = true
    rt.abort?.abort()
    rt.abort = null
    rt.pendingNavigate = null
    rt.voice?.stopSpeaking()
    patchTurnUi({ errorMessage: null, statusWhisper: null })

    const ok = await ensureConfigured()
    if (!ok || !rt.mounted || gen !== rt.turnGen) {
      if (rt.turnGen === gen) rt.inFlightTurn = false
      return
    }

    const voice = ensureVoice()
    try {
      const transcript = await voice.startListening({
        vocabulary: buildVocabulary(liveRef.current.context),
      })
      if (!rt.mounted || gen !== rt.turnGen) return
      const trimmed = transcript.trim()
      if (!trimmed) {
        rt.inFlightTurn = false
        patchTurnUi({ phase: 'idle', statusWhisper: null })
        return
      }
      await runPrompt(trimmed, { turnKind: 'direct', proactive: false })
    } catch (err) {
      if (rt.turnGen === gen) rt.inFlightTurn = false
      if (!rt.mounted || gen !== rt.turnGen) return
      if (isAbortError(err)) {
        patchTurnUi({ phase: 'idle', statusWhisper: null })
        return
      }
      const formatted = formatVoiceError(err)
      if (formatted.unconfigured) setConfigured(false)
      patchTurnUi({ phase: 'error', statusWhisper: null, errorMessage: formatted.message })
    }
  }, [ensureConfigured, ensureVoice, patchTurnUi, runPrompt])

  const toggleVoice = useCallback(() => {
    const cur = liveRef.current.phase
    if (liveRef.current.tutorMode) {
      if (cur === 'transcribing' || cur === 'thinking' || cur === 'speaking' || cur === 'teaching') {
        stop()
        return
      }
      toggleMicMute()
      return
    }
    if (cur === 'listening') {
      // Tap while one-shot listening finishes capture early so the user's question sends right away.
      runtimeRef.current.voice?.stopListening()
      return
    }
    if (cur === 'transcribing' || cur === 'thinking' || cur === 'speaking' || cur === 'teaching') {
      // Instant barge-in stop while active.
      stop()
      return
    }
    void startVoiceTurn()
  }, [stop, toggleMicMute, startVoiceTurn])

  const stepWhiteboard = useCallback(
    (delta: -1 | 1) => {
      const current = liveRef.current.whiteboardEntry
      if (current === null || current.beats.length === 0) return
      const nextIdx = Math.max(0, Math.min(current.beats.length - 1, current.beatIndex + delta))
      const beat = current.beats[nextIdx]
      if (!beat) return

      const rt = runtimeRef.current
      if (rt.inFlightTurn || liveRef.current.phase === 'teaching' || liveRef.current.phase === 'speaking') {
        rt.turnGen++
        rt.inFlightTurn = false
        rt.abort?.abort()
        rt.abort = null
        rt.activeTurnContext = null
        rt.activeTurnFen = null
        rt.activeTurnScope = null
        rt.activeTurnIsProactive = false
        rt.activeTurnHasWhiteboard = false
        rt.replayingWhiteboard = false
        rt.pendingNavigate = null
        rt.voice?.stopSpeaking()
      }

      const nextSay = cleanForSpeech(beat.say)
      setWhiteboardEntry((entry) => {
        if (entry === null) return null
        const clamped = Math.max(0, Math.min(entry.beats.length - 1, nextIdx))
        const targetBeat = entry.beats[clamped]
        return {
          ...entry,
          beatIndex: clamped,
          moveStep: targetBeat ? targetBeat.moves.length : 0,
          started: true,
          animating: false,
          manual: true,
          playbackDone: true,
        }
      })
      patchTurnUi({ subtitle: nextSay || null, statusWhisper: null, phase: restingPhase() })
    },
    [patchTurnUi, restingPhase],
  )

  const stepWhiteboardBack = useCallback(() => {
    stepWhiteboard(-1)
  }, [stepWhiteboard])

  const stepWhiteboardForward = useCallback(() => {
    stepWhiteboard(1)
  }, [stepWhiteboard])

  const exitWhiteboard = useCallback(() => {
    const rt = runtimeRef.current
    setWhiteboardEntry(null)
    setDemoEntry(null)
    if (rt.inFlightTurn && (rt.activeTurnHasWhiteboard || rt.replayingWhiteboard)) {
      rt.turnGen++
      rt.inFlightTurn = false
      rt.abort?.abort()
      rt.abort = null
      rt.activeTurnContext = null
      rt.activeTurnFen = null
      rt.activeTurnScope = null
      rt.activeTurnIsProactive = false
      rt.activeTurnHasWhiteboard = false
      rt.replayingWhiteboard = false
      rt.pendingNavigate = null
      rt.voice?.stopSpeaking()
      patchTurnUi({ phase: restingPhase(), statusWhisper: null, subtitle: null })
      return
    }
    if (liveRef.current.phase === 'teaching') {
      rt.voice?.stopSpeaking()
      patchTurnUi({ phase: restingPhase(), statusWhisper: null, subtitle: null })
    } else if (liveRef.current.phase === 'idle' || liveRef.current.phase === 'listening') {
      patchTurnUi({ subtitle: null })
    }
  }, [patchTurnUi, restingPhase])

  const stepDemoBack = useCallback(() => {
    setDemoEntry((entry) =>
      entry === null
        ? null
        : { ...entry, demo: { ...entry.demo, playing: false, step: Math.max(0, entry.demo.step - 1) } },
    )
  }, [])

  const stepDemoForward = useCallback(() => {
    setDemoEntry((entry) =>
      entry === null
        ? null
        : {
            ...entry,
            demo: { ...entry.demo, playing: false, step: Math.min(entry.demo.moves.length, entry.demo.step + 1) },
          },
    )
  }, [])

  const exitDemo = useCallback(() => {
    setDemoEntry(null)
    setWhiteboardEntry(null)
  }, [])

  const clearMarks = useCallback(() => {
    setMarksEntry(null)
    setWhiteboardEntry(null)
  }, [])

  const toggleCaptions = useCallback(() => {
    setCaptionsOn((prev) => {
      const next = !prev
      writeCaptionsPref(next)
      return next
    })
  }, [])

  const dismissError = useCallback(() => {
    const curScope = liveRef.current.scopeKey
    const rest = restingPhase()
    setTurnUi((prev) =>
      prev.scopeKey === curScope
        ? { ...prev, errorMessage: null, phase: prev.phase === 'error' ? rest : prev.phase }
        : prev,
    )
  }, [restingPhase])

  const standaloneDemoFen =
    demo === null ? null : demo.step === 0 ? demo.startFen : demo.moves[demo.step - 1].fen
  const standaloneDemoLastMoveUci =
    demo === null || demo.step === 0 ? null : demo.moves[demo.step - 1].uci

  const demoFen = whiteboard !== null ? whiteboard.fen : standaloneDemoFen
  const demoLastMoveUci = whiteboard !== null ? whiteboard.lastMoveUci : standaloneDemoLastMoveUci

  // Passive hands-free Live Tutor ambient listening keeps `active = false` so Practice moves/timers run smoothly!
  const passiveAmbientListening = tutorMode && phase === 'listening' && whiteboard === null && demo === null
  const active =
    (!passiveAmbientListening && phase !== 'idle' && phase !== 'error') ||
    whiteboard !== null ||
    demo !== null

  return {
    phase,
    configured,
    tutorMode,
    micMuted,
    proactiveOn,
    micLevel,
    outputLevel,
    statusWhisper,
    subtitle,
    captionsOn,
    canReplay,
    errorMessage,
    coachMarks,
    whiteboard,
    demo,
    demoFen,
    demoLastMoveUci,
    active,
    toggleTutorMode,
    toggleMicMute,
    toggleProactive,
    explainNow,
    stepWhiteboardBack,
    stepWhiteboardForward,
    exitWhiteboard,
    stepDemoBack,
    stepDemoForward,
    exitDemo,
    clearMarks,
    toggleVoice,
    askPrompt,
    stop,
    replay,
    toggleCaptions,
    dismissError,
  }
}
