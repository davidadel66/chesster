import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createEngine, engineSupported, engineUrlParam } from '../game/engine'
import type { BotEngine } from '../game/engine'
import { prefersReducedMotion } from '../motion'
import type { ChapterTreeData } from '../practice/chapterTree'
import { emptyProgress } from '../progress/progress'
import type { Progress } from '../progress/progress'
import type { EvalTable, NoteTable, OpeningTree } from '../tree/types'
import type { TutorContext } from '../tutor/context'
import { TutorApiError, createTutorHarness } from '../tutor/harness'
import type { TutorHarness } from '../tutor/harness'
import { createTutorToolExecutor } from '../tutor/tools'
import type { AnalysePositionFn, BoardDirective, DemoFrame } from '../tutor/tools'
import { VoiceError, createVoiceController } from '../tutor/voice'
import type { VoiceController, VoiceControllerOptions } from '../tutor/voice'
import type { CoachMarks } from './StudyBoard'

export type CoachPhase = 'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking' | 'error'

export interface CoachDemo {
  startFen: string
  moves: DemoFrame[]
  /** 0 = startFen; 1..moves.length = after moves[step - 1]. */
  step: number
  playing: boolean
  caption: string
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
  /** Optional chapter tree for chapter overview and navigation directives. */
  chapterTree?: ChapterTreeData | null
  /** Optional progress record for completion and anti-spoiler checks inside tools. */
  progress?: Progress
  /** Handler for `navigate_practice` directives (Practice mode). */
  onNavigate?: (directive: Extract<BoardDirective, { type: 'navigate' }>) => void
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
  micLevel: number
  outputLevel: number
  statusWhisper: string | null
  subtitle: string | null
  captionsOn: boolean
  canReplay: boolean
  errorMessage: string | null
  coachMarks: CoachMarks | null
  demo: CoachDemo | null
  /** Convenience FEN for the active demo frame, or null when no demo is active. */
  demoFen: string | null
  /** Convenience UCI move for the active demo frame (step >= 1), or null. */
  demoLastMoveUci: string | null
  /** True while Voice Coach is listening, transcribing, thinking, speaking, or showing a demo. */
  active: boolean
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

/**
 * Picks 1–2 concise, spoiler-safe one-tap spoken prompts tailored to the exact moment
 * (right after a slip, at a fork/branch divergence, inspecting a move, or default plan).
 */
export function buildQuickTriggers(context: TutorContext): QuickTrigger[] {
  const { repertoire, position } = context

  if (repertoire.lastSlip !== null) {
    const tried = repertoire.lastSlip.triedSan
    const triggers: QuickTrigger[] = [
      {
        label: `Why not ${tried}?`,
        prompt: repertoire.answerHidden
          ? `Why is ${tried} not the repertoire move here? Explain the concrete problem without giving away the answer.`
          : `Why is ${tried} not the repertoire move here? Explain the concrete problem.`,
      },
    ]
    if (repertoire.answerHidden) {
      triggers.push({
        label: 'Idea hint',
        prompt: 'Give me a short conceptual hint for the right plan here without naming or revealing the move.',
      })
    }
    return triggers
  }

  if (repertoire.fork !== null) {
    return [
      {
        label: 'Compare lines',
        prompt: `Compare ${repertoire.fork.earlierMove} and ${repertoire.fork.nowMove} here and explain what changes in our plan.`,
      },
      {
        label: 'Coach plan',
        prompt: repertoire.answerHidden
          ? 'What is the key strategic idea I should look for here without spoiling the exact move?'
          : 'Explain the main plan in this position.',
      },
    ]
  }

  if (repertoire.siblings.length >= 2) {
    return [
      {
        label: 'Compare lines',
        prompt: 'Compare the sibling branches at this fork and explain how our plans differ.',
      },
      {
        label: 'Coach plan',
        prompt: repertoire.answerHidden
          ? 'What is the key strategic idea I should look for here without spoiling the exact move?'
          : 'Explain the main plan in this position.',
      },
    ]
  }

  if (!repertoire.answerHidden && position.movesSan.length > 0) {
    const lastSan = position.movesSan[position.movesSan.length - 1]
    return [
      {
        label: `Why ${lastSan}?`,
        prompt: `Why is ${lastSan} played here, and what is the main plan going forward?`,
      },
    ]
  }

  return [
    {
      label: 'Coach plan',
      prompt: repertoire.answerHidden
        ? 'What is the key strategic idea I should look for here without naming or revealing the move?'
        : 'Explain the main plan and piece placement in this position.',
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
      return { message: 'Microphone access was blocked — try a quick prompt or allow mic access.', unconfigured: false }
    }
    if (err.code === 'unsupported') {
      return { message: 'Microphone capture is unavailable here — tap a quick prompt instead.', unconfigured: false }
    }
    return { message: err.message || 'Could not hear that clearly — please try again.', unconfigured: false }
  }
  if (err instanceof Error && err.message.trim()) {
    return { message: err.message, unconfigured: false }
  }
  return { message: 'Voice Coach ran into a snag — please try again.', unconfigured: false }
}

interface TurnUiState {
  scopeKey: string
  phase: CoachPhase
  statusWhisper: string | null
  subtitle: string | null
  errorMessage: string | null
}

interface LiveSnapshot {
  context: TutorContext
  chapterTree: ChapterTreeData | null
  progress: Progress | undefined
  onNavigate: UseVoiceCoachOptions['onNavigate']
  phase: CoachPhase
  configured: boolean | null
  voiceOptions: Partial<VoiceControllerOptions> | undefined
  fetchFn: typeof globalThis.fetch | undefined
  engineUrl: string | undefined
  scopeKey: string
  positionFen: string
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
  /** Queued `navigate_practice` directive flushed only after Round 2 + spoken confirmation finish (avoids remounting PracticePanel mid-turn). */
  pendingNavigate: NavigateDirective | null
  /** Scope key that owns the cached replay audio; cleared whenever opening/chapter changes. */
  replayableScope: string | null
  harnessEntry: {
    tree: OpeningTree
    evals: EvalTable
    notes: NoteTable
    endpoint: string | undefined
    fetchFn: typeof globalThis.fetch | undefined
    harness: TutorHarness
  } | null
}

/**
 * React hook wiring Chesster's voice-over-first chess coach:
 * lazy Stockfish WASM worker + deterministic tool executor + SSE harness + gapless voice controller.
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
    engineUrl,
    voiceOptions,
    harnessEndpoint,
    fetch: fetchFn,
  } = options

  // Use stable chapter identity (not redacted `context.chapter.nodeId`) so `answerHidden` flips never reset active speech/history mid-line.
  const chapterKey =
    chapterTree?.chapter.id ?? (context.chapter ? `${context.chapter.move}|${context.chapter.name}` : '')
  const scopeKey = `${context.opening.id}::${chapterKey}`
  const positionFen = context.position.fen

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
  // Tagged with `(scopeKey, fen)` so board marks & demos auto-clear immediately when opening/chapter or FEN changes.
  const [marksEntry, setMarksEntry] = useState<{ scopeKey: string; fen: string; marks: CoachMarks } | null>(null)
  const [demoEntry, setDemoEntry] = useState<{ scopeKey: string; fen: string; demo: CoachDemo } | null>(null)

  const sameScope = turnUi.scopeKey === scopeKey
  const phase: CoachPhase = sameScope ? turnUi.phase : 'idle'
  const statusWhisper = sameScope ? turnUi.statusWhisper : null
  const subtitle = sameScope ? turnUi.subtitle : null
  const errorMessage = sameScope ? turnUi.errorMessage : null
  const canReplay = replayEntry !== null && replayEntry.scopeKey === scopeKey && replayEntry.epoch === currentEpoch
  const coachMarks =
    marksEntry !== null && marksEntry.scopeKey === scopeKey && marksEntry.fen === positionFen
      ? marksEntry.marks
      : null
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
    voiceOptions,
    fetchFn,
    engineUrl,
    scopeKey,
    positionFen,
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
      voiceOptions,
      fetchFn,
      engineUrl,
      scopeKey,
      positionFen,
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
    pendingNavigate: null,
    replayableScope: null,
    harnessEntry: null,
  })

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

  const handleDirective = useCallback((directive: BoardDirective) => {
    const rt = runtimeRef.current
    if (!rt.mounted) return
    const snap = liveRef.current
    const targetScope = rt.activeTurnScope ?? snap.scopeKey
    const targetFen = rt.activeTurnFen ?? snap.positionFen
    if (directive.type === 'marks') {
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
    if (directive.type === 'navigate') {
      // Defer Practice navigation until Round 2 + spoken confirmation complete so PracticePanel does not unmount mid-turn.
      rt.pendingNavigate = directive
    }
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
      onListeningChange: (st) => {
        extra.onListeningChange?.(st)
        if (!rt.mounted || rt.voice !== controller) return
        setMicLevel(st.micLevel)
        if (st.listening) {
          patchTurnUi({ phase: 'listening', statusWhisper: null })
        } else if (st.transcribing) {
          patchTurnUi({ phase: 'transcribing', statusWhisper: 'Understanding…' })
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
          patchTurnUi({ phase: 'speaking', statusWhisper: null, subtitle: st.activeSubtitle })
        } else {
          patchTurnUi({ subtitle: st.activeSubtitle })
        }
      },
    })
    rt.voice = controller
    return controller
  }, [patchTurnUi])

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

  // Check `/api/tutor/status` once on mount and clean up audio, requests, and lazy Stockfish on unmount.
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
      rt.abort?.abort()
      rt.abort = null
      rt.activeTurnContext = null
      rt.activeTurnFen = null
      rt.activeTurnScope = null
      rt.pendingNavigate = null
      rt.replayableScope = null
      rt.voice?.dispose()
      rt.voice = null
      rt.engine?.dispose()
      rt.engine = null
    }
  }, [ensureVoice])

  const stop = useCallback(() => {
    const rt = runtimeRef.current
    rt.turnGen++
    rt.abort?.abort()
    rt.abort = null
    rt.activeTurnContext = null
    rt.activeTurnFen = null
    rt.activeTurnScope = null
    rt.pendingNavigate = null
    rt.voice?.cancelListening()
    rt.voice?.stopSpeaking()
    patchTurnUi({ phase: 'idle', statusWhisper: null, errorMessage: null, subtitle: null })
    setMicLevel(0)
    setOutputLevel(0)
    if (rt.voice?.canReplay() && rt.replayableScope === liveRef.current.scopeKey) {
      setReplayEntry({ scopeKey: liveRef.current.scopeKey, epoch: currentEpochRef.current })
    }
  }, [patchTurnUi])

  // Auto-reset harness history, dispose cached replay audio & halt in-flight requests whenever openingId or chapterNodeId changes.
  const prevScopeRef = useRef(scopeKey)
  useEffect(() => {
    if (prevScopeRef.current === scopeKey) return
    prevScopeRef.current = scopeKey
    const rt = runtimeRef.current
    rt.turnGen++
    rt.abort?.abort()
    rt.abort = null
    rt.activeTurnContext = null
    rt.activeTurnFen = null
    rt.activeTurnScope = null
    rt.pendingNavigate = null
    rt.replayableScope = null
    const oldVoice = rt.voice
    rt.voice = null
    oldVoice?.dispose()
    rt.harnessEntry?.harness.reset()
  }, [scopeKey])

  // Auto-step through demo moves (~900ms per move) while Coach narrates.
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

  const ensureConfigured = useCallback(async (): Promise<boolean> => {
    const rt = runtimeRef.current
    if (liveRef.current.configured === true) return true
    if (liveRef.current.configured === false) {
      patchTurnUi({ phase: 'error', statusWhisper: null, errorMessage: UNCONFIGURED_WHISPER })
      return false
    }
    const st = await ensureVoice().checkStatus()
    if (!rt.mounted) return false
    setConfigured(st.configured)
    if (!st.configured) {
      patchTurnUi({ phase: 'error', statusWhisper: null, errorMessage: UNCONFIGURED_WHISPER })
      return false
    }
    return true
  }, [ensureVoice, patchTurnUi])

  const runPrompt = useCallback(
    async (prompt: string) => {
      const cleaned = prompt.trim()
      if (!cleaned) return

      const rt = runtimeRef.current
      const gen = ++rt.turnGen
      rt.abort?.abort()
      rt.abort = null
      rt.pendingNavigate = null
      rt.voice?.cancelListening()
      rt.voice?.stopSpeaking()

      // Freeze the position context at ask-time so mid-turn board moves never cross-contaminate tools or marks.
      const turnCtx = liveRef.current.context
      const turnFen = liveRef.current.positionFen
      const turnScope = liveRef.current.scopeKey
      const turnEpoch = currentEpochRef.current
      rt.activeTurnContext = turnCtx
      rt.activeTurnFen = turnFen
      rt.activeTurnScope = turnScope

      const ok = await ensureConfigured()
      if (!ok || !rt.mounted || gen !== rt.turnGen) {
        if (rt.turnGen === gen) {
          rt.activeTurnContext = null
          rt.activeTurnFen = null
          rt.activeTurnScope = null
        }
        return
      }

      setMarksEntry(null)
      setDemoEntry(null)
      patchTurnUi({
        phase: 'thinking',
        statusWhisper: 'Reading the position…',
        subtitle: null,
        errorMessage: null,
      })

      const ac = new AbortController()
      rt.abort = ac
      const voice = ensureVoice()
      const harness = ensureHarness()

      try {
        const result = await harness.ask(cleaned, turnCtx, {
          signal: ac.signal,
          onStatus: (whisper) => {
            if (!rt.mounted || gen !== rt.turnGen) return
            patchTurnUi({ statusWhisper: whisper })
          },
          onSentence: (sentence) => {
            if (!rt.mounted || gen !== rt.turnGen) return
            voice.enqueueSentence(sentence)
          },
        })
        if (!rt.mounted || gen !== rt.turnGen) return

        if (result.spokenText) {
          await voice.flushPlayback()
        }
        if (!rt.mounted || gen !== rt.turnGen) return
        if (voice.canReplay()) {
          rt.replayableScope = turnScope
          setReplayEntry({ scopeKey: turnScope, epoch: turnEpoch })
        }
        patchTurnUi({ phase: 'idle', statusWhisper: null, subtitle: null })

        // Flush any deferred `navigate_practice` directive now that Round 2 + spoken confirmation finished.
        const nav = rt.pendingNavigate
        rt.pendingNavigate = null
        if (nav !== null) {
          liveRef.current.onNavigate?.(nav)
        }
      } catch (err) {
        if (rt.turnGen === gen) rt.pendingNavigate = null
        if (!rt.mounted || gen !== rt.turnGen) return
        if (ac.signal.aborted || isAbortError(err)) {
          patchTurnUi({ phase: 'idle', statusWhisper: null })
          return
        }
        const formatted = formatVoiceError(err)
        if (formatted.unconfigured) setConfigured(false)
        patchTurnUi({ phase: 'error', statusWhisper: null, errorMessage: formatted.message })
      } finally {
        if (rt.abort === ac) rt.abort = null
        if (rt.turnGen === gen) {
          rt.activeTurnContext = null
          rt.activeTurnFen = null
          rt.activeTurnScope = null
        }
      }
    },
    [ensureConfigured, ensureVoice, ensureHarness, patchTurnUi],
  )

  const askPrompt = useCallback(
    (prompt: string) => {
      void runPrompt(prompt)
    },
    [runPrompt],
  )

  const startVoiceTurn = useCallback(async () => {
    const rt = runtimeRef.current
    const gen = ++rt.turnGen
    rt.abort?.abort()
    rt.abort = null
    rt.pendingNavigate = null
    rt.voice?.stopSpeaking()
    patchTurnUi({ errorMessage: null, statusWhisper: null })

    const ok = await ensureConfigured()
    if (!ok || !rt.mounted || gen !== rt.turnGen) return

    const voice = ensureVoice()
    try {
      const transcript = await voice.startListening({
        vocabulary: buildVocabulary(liveRef.current.context),
      })
      if (!rt.mounted || gen !== rt.turnGen) return
      const trimmed = transcript.trim()
      if (!trimmed) {
        patchTurnUi({ phase: 'idle', statusWhisper: null })
        return
      }
      await runPrompt(trimmed)
    } catch (err) {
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
    if (cur === 'listening') {
      // Tap while listening finishes capture early so the user's question sends right away.
      runtimeRef.current.voice?.stopListening()
      return
    }
    if (cur === 'transcribing' || cur === 'thinking' || cur === 'speaking') {
      // Instant barge-in stop while active.
      stop()
      return
    }
    void startVoiceTurn()
  }, [stop, startVoiceTurn])

  const replay = useCallback(() => {
    const cur = liveRef.current.phase
    if (cur === 'listening' || cur === 'transcribing' || cur === 'thinking') return
    const rt = runtimeRef.current
    const voice = rt.voice
    const curScope = liveRef.current.scopeKey
    if (!voice || !voice.canReplay() || rt.replayableScope !== curScope) return
    const gen = ++rt.turnGen
    const curEpoch = currentEpochRef.current
    rt.activeTurnScope = curScope
    patchTurnUi({ phase: 'speaking', errorMessage: null, statusWhisper: null })
    void voice.replayLast().finally(() => {
      if (rt.turnGen === gen) rt.activeTurnScope = null
      if (!rt.mounted || gen !== rt.turnGen) return
      if (voice.canReplay() && rt.replayableScope === curScope) {
        setReplayEntry({ scopeKey: curScope, epoch: curEpoch })
      }
      patchTurnUi({ phase: 'idle', subtitle: null })
    })
  }, [patchTurnUi])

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
  }, [])

  const clearMarks = useCallback(() => {
    setMarksEntry(null)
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
    setTurnUi((prev) =>
      prev.scopeKey === curScope
        ? { ...prev, errorMessage: null, phase: prev.phase === 'error' ? 'idle' : prev.phase }
        : prev,
    )
  }, [])

  const demoFen = demo === null ? null : demo.step === 0 ? demo.startFen : demo.moves[demo.step - 1].fen
  const demoLastMoveUci = demo === null || demo.step === 0 ? null : demo.moves[demo.step - 1].uci
  const active = (phase !== 'idle' && phase !== 'error') || demo !== null

  return {
    phase,
    configured,
    micLevel,
    outputLevel,
    statusWhisper,
    subtitle,
    captionsOn,
    canReplay,
    errorMessage,
    coachMarks,
    demo,
    demoFen,
    demoLastMoveUci,
    active,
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
