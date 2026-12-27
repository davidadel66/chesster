import { DEFAULT_TTS_INSTRUCTIONS } from './prompt'

export const DEFAULT_STATUS_ENDPOINT = '/api/tutor/status'
export const DEFAULT_TRANSCRIBE_ENDPOINT = '/api/tutor/transcribe'
export const DEFAULT_SPEAK_ENDPOINT = '/api/tutor/speak'

const DEFAULT_SILENCE_MS = 1_600
const DEFAULT_MAX_DURATION_MS = 20_000
const SPEECH_LEVEL_THRESHOLD = 0.04
const LEVEL_POLL_MS = 50
const MAX_STT_PROMPT_CHARS = 1_800

const DEFAULT_CONTINUOUS_SPEECH_THRESHOLD = 0.045
const DEFAULT_CONTINUOUS_MIN_SPEECH_MS = 350
const DEFAULT_CONTINUOUS_SILENCE_MS = 1_100
const DEFAULT_CONTINUOUS_MAX_SEGMENT_MS = 12_000
const DEFAULT_POST_SPEECH_COOLDOWN_MS = 350
const SHORT_SPIKE_ABORT_SILENCE_MS = 400

export type TranscribeAudioFormat = 'wav' | 'webm' | 'mp3' | 'ogg' | 'm4a'

export interface TutorStatus {
  configured: boolean
  chatModel: string
  sttModel: string
  ttsModel: string
  ttsVoice: string
}

export interface VoicePlaybackState {
  speaking: boolean
  activeSubtitle: string | null
  outputLevel: number
}

export interface VoiceListeningState {
  listening: boolean
  transcribing: boolean
  micLevel: number
}

export interface SpeechQueueItem {
  text: string
  /** Optional whiteboard beat index synced to the exact moment this audio item starts playing. */
  beatIndex?: number
}

export interface ListenOptions {
  /** Extra chess-domain vocabulary (current opening, chapter, and variation names) for STT accuracy. */
  vocabulary?: string[]
  /** Optional BCP-47 language code (e.g. "en"). */
  language?: string
  /** Post-speech quiet duration before auto-stopping, in ms (default 1600). */
  silenceMs?: number
  /** Maximum recording length, in ms (default 20000). */
  maxDurationMs?: number
  /** Optional interim transcript updates when browser SpeechRecognition fallback is active. */
  onInterim?: (text: string) => void
}

export interface ContinuousListenOptions {
  /** Extra chess-domain vocabulary (current opening, chapter, variation names) or live getter. */
  vocabulary?: string[] | (() => string[])
  /** Optional BCP-47 language code (e.g. "en"). */
  language?: string
  /** Normalized RMS threshold (0..1) above which audio counts as speech (default 0.045). */
  speechThreshold?: number
  /** Minimum speech duration (ms) before keeping a segment (default 350). */
  minSpeechMs?: number
  /** Post-speech silence duration (ms) before slicing and transcribing (default 1100). */
  silenceMs?: number
  /** Maximum utterance duration (ms) before force-slicing (default 12000). */
  maxSegmentMs?: number
  /** Cooldown (ms) after Coach finishes speaking before mic resumes accepting speech (default 350). */
  postSpeechCooldownMs?: number
  /** Fired for every non-noise transcribed user utterance. */
  onUtterance: (text: string) => void
  /** Optional callback when continuous listening encounters a fatal mic/capture error. */
  onError?: (err: VoiceError) => void
}

export interface AudioPlayerHandle {
  /** Starts playback; invoke `onStart` strictly when audio output begins and resolve when playback finishes or is stopped. */
  play: (callbacks: { onStart: () => void; onLevel?: (level: number) => void }) => Promise<void>
  /** Immediately halts audio playback and releases resources. */
  stop: () => void
}

export interface AudioCaptureOptions {
  silenceMs: number
  maxDurationMs: number
  onLevel: (level: number) => void
}

export interface AudioCaptureHandle {
  /** Resolves with the recorded audio Blob + format, or `null` when cancelled. */
  done: Promise<{ blob: Blob; format: TranscribeAudioFormat } | null>
  /** Finishes recording and emits the captured Blob. */
  stop: () => void
  /** Cancels recording without emitting audio. */
  cancel: () => void
}

export interface ContinuousAudioSegment {
  blob: Blob
  format: TranscribeAudioFormat
}

export interface ContinuousAudioCaptureOptions {
  speechThreshold: number
  minSpeechMs: number
  silenceMs: number
  maxSegmentMs: number
  /** Returns true while Coach audio is playing or within post-speech cooldown so speaker bleed is ignored. */
  isGated: () => boolean
  onLevel: (level: number) => void
  onSegment: (segment: ContinuousAudioSegment) => void
  onError: (err: VoiceError) => void
}

export interface ContinuousAudioCaptureHandle {
  /** Resolves once microphone monitoring has started (or rejects on mic permission/support failure). */
  ready: Promise<void>
  /** Stops monitoring, discards any active recorder, closes AudioContext, stops all MediaStreamTracks, and clears timers. */
  stop: () => void
}

export interface SpeechSynthesisVoiceLike {
  name: string
  lang: string
  default?: boolean
  localService?: boolean
}

export interface SpeechSynthesisUtteranceLike {
  text: string
  lang: string
  rate: number
  voice: SpeechSynthesisVoiceLike | null
  onstart: (() => void) | null
  onend: (() => void) | null
  onerror: ((e?: unknown) => void) | null
}

export interface SpeechSynthesisLike {
  speak: (utterance: SpeechSynthesisUtteranceLike) => void
  cancel: () => void
  getVoices?: () => SpeechSynthesisVoiceLike[]
}

export interface SpeechRecognitionAlternativeLike {
  transcript: string
}

export interface SpeechRecognitionResultLike {
  isFinal: boolean
  length: number
  [index: number]: SpeechRecognitionAlternativeLike
}

export interface SpeechRecognitionEventLike {
  resultIndex: number
  results: {
    length: number
    [index: number]: SpeechRecognitionResultLike
  }
}

export interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: SpeechRecognitionEventLike) => void) | null
  onerror: ((e: { error?: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

export type SpeechRecognitionCtor = new () => SpeechRecognitionLike

export class VoiceError extends Error {
  readonly code: 'unconfigured' | 'mic_denied' | 'unsupported' | 'transcribe_failed'
  readonly status?: number

  constructor(
    code: 'unconfigured' | 'mic_denied' | 'unsupported' | 'transcribe_failed',
    message: string,
    status?: number,
  ) {
    super(message)
    this.name = 'VoiceError'
    this.code = code
    if (status !== undefined) this.status = status
  }
}

export interface VoiceControllerOptions {
  statusEndpoint?: string
  transcribeEndpoint?: string
  speakEndpoint?: string
  /** Optional initial server configuration state (auto-checked lazily via `/api/tutor/status` when omitted). */
  configured?: boolean
  /** Voice style instructions sent to `/api/tutor/speak`. */
  ttsInstructions?: string
  /** Speech playback speed multiplier (default 1.0). */
  ttsSpeed?: number
  onPlaybackChange?: (state: VoicePlaybackState) => void
  onListeningChange?: (state: VoiceListeningState) => void
  /** Fired at the exact moment a beat-tagged speech item begins playing (both MP3 and speechSynthesis fallback). */
  onBeatStart?: (beatIndex: number) => void
  fetch?: typeof globalThis.fetch
  /** Test/browser seam for playing MP3 blobs. */
  createAudioPlayer?: (blob: Blob) => AudioPlayerHandle
  /** Test/browser seam for capturing one-shot microphone audio. */
  captureAudio?: (opts: AudioCaptureOptions) => AudioCaptureHandle
  /** Test/browser seam for hands-free continuous VAD microphone monitoring. */
  captureContinuousAudio?: (opts: ContinuousAudioCaptureOptions) => ContinuousAudioCaptureHandle
  /** Test/browser seam for SpeechSynthesis fallback. */
  speechSynthesis?: SpeechSynthesisLike | null
  /** Test/browser seam for creating utterances when using custom SpeechSynthesis mocks in Node. */
  createUtterance?: (text: string) => SpeechSynthesisUtteranceLike
  /** Test/browser seam for SpeechRecognition fallback. */
  speechRecognitionCtor?: SpeechRecognitionCtor | null
  /** Safety timeout (ms) before resolving a stuck SpeechSynthesis utterance that never fires onstart/onend (default 1000). */
  speechFallbackStartTimeoutMs?: number
  /** Default post-speech cooldown (ms) before continuous mic resumes after Coach stops speaking (default 350). */
  postSpeechCooldownMs?: number
}

export interface VoiceController {
  checkStatus: () => Promise<TutorStatus>
  /** Starts listening for a spoken question; resolves with the final transcript (or "" when cancelled/empty). */
  startListening: (opts?: ListenOptions) => Promise<string>
  /** Ends recording early and transcribes the captured audio. */
  stopListening: () => void
  /** Cancels recording immediately without transcribing. */
  cancelListening: () => void
  /** Starts hands-free continuous echo-cancelled VAD listening while Live Tutor is active and unmuted. */
  startContinuousListening: (opts: ContinuousListenOptions) => Promise<void>
  /** Stops continuous VAD listening and releases microphone tracks, AudioContext, recorders, and timers. */
  stopContinuousListening: () => void
  /** Whether hands-free continuous listening is currently active. */
  isContinuousListening: () => boolean
  /** Queues a spoken sentence; prefetches sentence N+1 while sentence N plays. */
  enqueueSentence: (sentence: string) => void
  /** Queues a spoken item optionally tagged with a whiteboard `beatIndex`; prefetches N+1 and fires `onBeatStart` on start. */
  enqueueSpeechItem: (item: SpeechQueueItem) => void
  /** Resolves once all currently queued sentences finish playing (or immediately if idle/stopped). */
  flushPlayback: () => Promise<void>
  /** Instant barge-in stop: halts active audio/TTS, cancels prefetches, clears activeSubtitle. */
  stopSpeaking: () => void
  /** Replays the most recent spoken explanation using cached MP3 blobs ($0 API cost). */
  replayLast: () => Promise<void>
  /** Whether a previous explanation is cached and ready to replay. */
  canReplay: () => boolean
  getPlaybackState: () => VoicePlaybackState
  getListeningState: () => VoiceListeningState
  dispose: () => void
}

const EMPTY_STATUS: TutorStatus = {
  configured: false,
  chatModel: '',
  sttModel: '',
  ttsModel: '',
  ttsVoice: '',
}

const SHORT_COMMAND_WORDS: ReadonlySet<string> = new Set([
  'why',
  'hint',
  'stop',
  'repeat',
  'explain',
  'help',
  'replay',
  'show',
  'what',
  'how',
  'more',
  'back',
  'next',
  'focus',
  'pause',
  'quiet',
  'mute',
  'start',
  'reset',
  'check',
  'undo',
  'clear',
])

const FILLER_WORDS: ReadonlySet<string> = new Set([
  'uh',
  'uhh',
  'uhhh',
  'um',
  'umm',
  'ummm',
  'er',
  'erm',
  'ah',
  'ahh',
  'ahhh',
  'oh',
  'ooh',
  'oooh',
  'hm',
  'hmm',
  'hmmm',
  'hmmmm',
  'mm',
  'mmm',
  'mmmm',
  'mhm',
  'mmhmm',
  'uhhuh',
  'huh',
  'okay',
  'ok',
  'k',
  'yeah',
  'yep',
  'yup',
  'nah',
  'nope',
  'alright',
  'well',
  'so',
  'like',
  'sigh',
  'cough',
  'laughter',
  'applause',
  'music',
  'noise',
  'silence',
  'inaudible',
])

const SELF_TALK_PHRASES: ReadonlySet<string> = new Set([
  'let me see',
  'let me think',
  'wait let me think',
  'wait let me see',
  'wait a second',
  'wait a sec',
  'wait a minute',
  'one second',
  'one sec',
  'hold on',
  'hang on',
  'just a second',
  'give me a second',
  'i see',
  'got it',
  'interesting',
  'right right',
  'all right',
  'alright then',
  'okay then',
  'oh right',
  'oh nice',
  'oh okay',
  'oh ok',
  'nice',
  'cool',
  'sure',
  'wait',
])

/**
 * Fast client-side noise filter for hands-free continuous VAD transcripts.
 * Ignores empty strings, single-character artifacts, non-speech tags, pure filler grunts
 * (e.g. "uh", "um", "hmm", "oh", "okay"), and unmistakable thinking-aloud self-talk
 * (e.g. "wait let me think", "let me see", "hold on") while always passing through commands
 * ("why", "hint", "stop", "repeat", "explain", "compare", "show") and real questions/moves.
 */
export function isLikelyNoise(text: string): boolean {
  const stripped = text
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[♪♫]/g, ' ')
    .trim()
  if (!stripped) return true
  const words = stripped.toLowerCase().match(/[a-z0-9]+/g)
  if (!words || words.length === 0) return true
  const totalChars = words.reduce((acc, w) => acc + w.length, 0)
  if (totalChars <= 1) return true
  if (words.some((w) => SHORT_COMMAND_WORDS.has(w))) return false
  if (words.every((w) => FILLER_WORDS.has(w))) return true
  if (stripped.includes('?')) return false
  // Strip leading/trailing fillers (e.g. "hmm wait let me think okay" -> "wait let me think") and check self-talk list.
  let start = 0
  let end = words.length
  while (start < end && FILLER_WORDS.has(words[start])) start++
  while (end > start && FILLER_WORDS.has(words[end - 1])) end--
  const corePhrase = words.slice(start, end).join(' ')
  return SELF_TALK_PHRASES.has(corePhrase)
}

/** Fetches `/api/tutor/status` once; returns `{ configured: false, ... }` gracefully on any error. */
export async function checkTutorStatus(opts?: {
  endpoint?: string
  fetch?: typeof globalThis.fetch
  signal?: AbortSignal
}): Promise<TutorStatus> {
  const endpoint = opts?.endpoint ?? DEFAULT_STATUS_ENDPOINT
  const fetchFn = opts?.fetch ?? globalThis.fetch
  try {
    const res = await fetchFn(endpoint, {
      method: 'GET',
      ...(opts?.signal ? { signal: opts.signal } : {}),
    })
    if (!res.ok) return { ...EMPTY_STATUS }
    const data = (await res.json()) as Partial<TutorStatus>
    return {
      configured: Boolean(data.configured),
      chatModel: typeof data.chatModel === 'string' ? data.chatModel : '',
      sttModel: typeof data.sttModel === 'string' ? data.sttModel : '',
      ttsModel: typeof data.ttsModel === 'string' ? data.ttsModel : '',
      ttsVoice: typeof data.ttsVoice === 'string' ? data.ttsVoice : '',
    }
  } catch {
    return { ...EMPTY_STATUS }
  }
}

const CORE_CHESS_VOCAB =
  'Chess coaching vocabulary: knight, bishop, rook, queen, pawn, king, castles kingside, castles queenside, en passant, fianchetto, pin, fork, skewer, tempo, gambit, checkmate, Italian Game, Two Knights Defense, Fried Liver, Polerio, Bogoljubow, Colman, Blackburne, Traxler, Ruy Lopez, Scotch, London System, Queen\'s Gambit, Sicilian, French, Caro-Kann, Scandinavian, Dutch, e4, e5, d4, d5, c4, c5, c6, f7, Nf3, Nc6, Bc4, Nf6, Ng5, Na5, Bb5, Qf3, Bb7, Rb8, Ba4, Bd3.'

/** Builds a chess-domain vocabulary hint prompt for `/api/tutor/transcribe`. */
export function buildChessSttPrompt(vocabulary?: readonly string[]): string {
  const extras = (vocabulary ?? [])
    .map((v) => v.trim())
    .filter((v) => v.length > 0)
  const unique = [...new Set(extras)]
  const combined = unique.length > 0 ? `${CORE_CHESS_VOCAB} Current context: ${unique.join(', ')}.` : CORE_CHESS_VOCAB
  return combined.slice(0, MAX_STT_PROMPT_CHARS)
}

/** Converts a Blob into a clean single-line base64 string accepted by `/api/tutor/transcribe`. */
export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  if (bytes.length === 0) return ''
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

/** Maps a browser MediaRecorder MIME type to the API wire contract audio format. */
export function mimeToAudioFormat(mimeType: string): TranscribeAudioFormat {
  const lower = mimeType.toLowerCase()
  if (lower.includes('ogg')) return 'ogg'
  if (lower.includes('mp4') || lower.includes('m4a') || lower.includes('aac')) return 'm4a'
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3'
  if (lower.includes('wav')) return 'wav'
  return 'webm'
}

function defaultSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof globalThis === 'undefined') return null
  const g = globalThis as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor
    webkitSpeechRecognition?: SpeechRecognitionCtor
  }
  return g.SpeechRecognition ?? g.webkitSpeechRecognition ?? null
}

function defaultSpeechSynthesis(): SpeechSynthesisLike | null {
  if (typeof globalThis === 'undefined') return null
  const synth = (globalThis as unknown as { speechSynthesis?: SpeechSynthesisLike }).speechSynthesis
  return synth && typeof synth.speak === 'function' ? synth : null
}

function defaultCreateUtterance(text: string): SpeechSynthesisUtteranceLike {
  if (typeof SpeechSynthesisUtterance === 'function') {
    return new SpeechSynthesisUtterance(text) as unknown as SpeechSynthesisUtteranceLike
  }
  return {
    text,
    lang: 'en-US',
    rate: 1,
    voice: null,
    onstart: null,
    onend: null,
    onerror: null,
  }
}

function pickEnglishVoice(synth: SpeechSynthesisLike): SpeechSynthesisVoiceLike | null {
  const voices = synth.getVoices?.() ?? []
  if (voices.length === 0) return null
  const english = voices.filter((v) => v.lang.toLowerCase().startsWith('en'))
  if (english.length === 0) return null
  const preferred = english.find((v) =>
    /samantha|google us english|natural|enhanced|daniel|alex|aria|guy/i.test(v.name),
  )
  return preferred ?? english.find((v) => v.default) ?? english[0]
}

function createBrowserAudioPlayer(blob: Blob): AudioPlayerHandle {
  let audio: HTMLAudioElement | null = null
  let objectUrl: string | null = null
  let audioCtx: AudioContext | null = null
  let levelTimer: ReturnType<typeof setInterval> | null = null
  let settled = false
  let resolveDone: (() => void) | null = null

  const cleanup = () => {
    if (levelTimer !== null) {
      clearInterval(levelTimer)
      levelTimer = null
    }
    if (audio) {
      audio.onplay = null
      audio.onended = null
      audio.onerror = null
      try {
        audio.pause()
        audio.src = ''
      } catch {
        // Ignore cleanup errors
      }
      audio = null
    }
    if (audioCtx) {
      audioCtx.close().catch(() => {})
      audioCtx = null
    }
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl)
      objectUrl = null
    }
  }

  const finish = () => {
    if (settled) return
    settled = true
    cleanup()
    resolveDone?.()
    resolveDone = null
  }

  return {
    play({ onStart, onLevel }) {
      return new Promise<void>((resolve) => {
        resolveDone = resolve
        if (typeof Audio !== 'function' || typeof URL.createObjectURL !== 'function') {
          onStart()
          finish()
          return
        }
        objectUrl = URL.createObjectURL(blob)
        const el = new Audio(objectUrl)
        audio = el
        let started = false
        const attachAnalyser = (ctx: AudioContext) => {
          if (settled || audio !== el) return
          const source = ctx.createMediaElementSource(el)
          const analyser = ctx.createAnalyser()
          analyser.fftSize = 256
          source.connect(analyser)
          analyser.connect(ctx.destination)
          const buf = new Uint8Array(analyser.fftSize)
          let smoothed = 0
          levelTimer = setInterval(() => {
            analyser.getByteTimeDomainData(buf)
            let sum = 0
            for (let i = 0; i < buf.length; i++) {
              const v = (buf[i] - 128) / 128
              sum += v * v
            }
            const rms = Math.min(1, Math.sqrt(sum / buf.length) * 3.5)
            smoothed = smoothed * 0.6 + rms * 0.4
            onLevel?.(smoothed)
          }, LEVEL_POLL_MS)
        }

        const markStarted = () => {
          if (started || settled) return
          started = true
          onStart()
          // Optional Web Audio output analyser for smooth Coach Orb pulsing while speaking.
          // Never attach createMediaElementSource while AudioContext is suspended (would mute <audio>).
          if (onLevel && typeof AudioContext === 'function') {
            try {
              const ctx = new AudioContext()
              audioCtx = ctx
              if (ctx.state === 'running') {
                attachAnalyser(ctx)
              } else {
                onLevel(0.45)
                ctx
                  .resume()
                  .then(() => {
                    if (!settled && audio === el && ctx.state === 'running') {
                      attachAnalyser(ctx)
                    } else if (audioCtx === ctx) {
                      ctx.close().catch(() => {})
                      audioCtx = null
                    }
                  })
                  .catch(() => {
                    if (audioCtx === ctx) {
                      ctx.close().catch(() => {})
                      audioCtx = null
                    }
                  })
              }
            } catch {
              // Fall back cleanly if AudioContext is blocked or unsupported
              onLevel(0.45)
            }
          }
        }

        el.onplay = markStarted
        el.onended = finish
        el.onerror = finish

        const playPromise = el.play()
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise.then(markStarted).catch(finish)
        }
      })
    },
    stop: finish,
  }
}

function pickRecorderMimeType(): string {
  if (typeof MediaRecorder !== 'function' || typeof MediaRecorder.isTypeSupported !== 'function') return ''
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ]
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? ''
}

function createBrowserAudioCapture(opts: AudioCaptureOptions): AudioCaptureHandle {
  let stream: MediaStream | null = null
  let recorder: MediaRecorder | null = null
  let audioCtx: AudioContext | null = null
  let pollTimer: ReturnType<typeof setInterval> | null = null
  let maxTimer: ReturnType<typeof setTimeout> | null = null
  let cancelled = false
  let stopped = false

  const cleanup = () => {
    if (pollTimer !== null) {
      clearInterval(pollTimer)
      pollTimer = null
    }
    if (maxTimer !== null) {
      clearTimeout(maxTimer)
      maxTimer = null
    }
    if (audioCtx) {
      audioCtx.close().catch(() => {})
      audioCtx = null
    }
    if (stream) {
      for (const track of stream.getTracks()) track.stop()
      stream = null
    }
    opts.onLevel(0)
  }

  const stopRecorder = () => {
    if (stopped) {
      if (!recorder || recorder.state === 'inactive') cleanup()
      return
    }
    stopped = true
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop()
      } catch {
        cleanup()
      }
    } else {
      cleanup()
    }
  }

  const done = (async (): Promise<{ blob: Blob; format: TranscribeAudioFormat } | null> => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder !== 'function'
    ) {
      throw new VoiceError('unsupported', 'Microphone recording is not supported in this browser.')
    }

    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch {
      throw new VoiceError('mic_denied', 'Microphone permission was denied.')
    }

    // If stop() or cancel() was called while getUserMedia was pending, release tracks immediately and bail.
    if (cancelled || stopped) {
      cleanup()
      return null
    }

    const mimeType = pickRecorderMimeType()
    const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
    recorder = rec
    const chunks: BlobPart[] = []
    rec.ondataavailable = (ev: BlobEvent) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data)
    }

    // Monitor mic level via AudioContext AnalyserNode + auto-stop after post-speech silence
    if (typeof AudioContext === 'function') {
      try {
        const ctx = new AudioContext()
        audioCtx = ctx
        const source = ctx.createMediaStreamSource(stream)
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 512
        source.connect(analyser)
        const data = new Uint8Array(analyser.fftSize)
        let smoothed = 0
        let heardSpeech = false
        let quietSince = 0

        pollTimer = setInterval(() => {
          analyser.getByteTimeDomainData(data)
          let sum = 0
          for (let i = 0; i < data.length; i++) {
            const v = (data[i] - 128) / 128
            sum += v * v
          }
          const rms = Math.min(1, Math.sqrt(sum / data.length) * 4)
          smoothed = smoothed * 0.65 + rms * 0.35
          opts.onLevel(smoothed)

          const now = Date.now()
          if (smoothed >= SPEECH_LEVEL_THRESHOLD) {
            heardSpeech = true
            quietSince = 0
          } else if (heardSpeech) {
            if (quietSince === 0) quietSince = now
            else if (now - quietSince >= opts.silenceMs) stopRecorder()
          }
        }, LEVEL_POLL_MS)
      } catch {
        // Continue recording without AnalyserNode metering
      }
    }

    maxTimer = setTimeout(() => stopRecorder(), opts.maxDurationMs)

    return await new Promise<{ blob: Blob; format: TranscribeAudioFormat } | null>((resolve) => {
      let settled = false
      const settle = (value: { blob: Blob; format: TranscribeAudioFormat } | null) => {
        if (settled) return
        settled = true
        cleanup()
        resolve(value)
      }
      rec.onstop = () => {
        const finalMime = rec.mimeType || mimeType || 'audio/webm'
        if (cancelled || chunks.length === 0) {
          settle(null)
          return
        }
        settle({
          blob: new Blob(chunks, { type: finalMime }),
          format: mimeToAudioFormat(finalMime),
        })
      }
      rec.onerror = () => settle(null)
      try {
        rec.start(150)
      } catch {
        settle(null)
      }
    })
  })()

  return {
    done,
    stop: stopRecorder,
    cancel: () => {
      cancelled = true
      stopRecorder()
      if (!recorder || recorder.state === 'inactive') cleanup()
    },
  }
}

function createBrowserContinuousCapture(opts: ContinuousAudioCaptureOptions): ContinuousAudioCaptureHandle {
  let stream: MediaStream | null = null
  let audioCtx: AudioContext | null = null
  let pollTimer: ReturnType<typeof setInterval> | null = null
  let activeRecorder: { rec: MediaRecorder; setEmit: (emit: boolean) => void } | null = null
  let stopped = false

  const stopActiveRecorder = (shouldEmit: boolean) => {
    const entry = activeRecorder
    if (!entry) return
    entry.setEmit(shouldEmit)
    activeRecorder = null
    if (entry.rec.state !== 'inactive') {
      try {
        entry.rec.stop()
      } catch {
        // Ignore recorder stop errors
      }
    }
  }

  const cleanup = () => {
    stopped = true
    if (pollTimer !== null) {
      clearInterval(pollTimer)
      pollTimer = null
    }
    stopActiveRecorder(false)
    if (audioCtx) {
      audioCtx.close().catch(() => {})
      audioCtx = null
    }
    if (stream) {
      for (const track of stream.getTracks()) track.stop()
      stream = null
    }
    opts.onLevel(0)
  }

  const ready = (async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder !== 'function' ||
      typeof AudioContext !== 'function'
    ) {
      throw new VoiceError('unsupported', 'Hands-free microphone monitoring is not supported in this browser.')
    }

    let acquired: MediaStream
    try {
      acquired = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
    } catch {
      throw new VoiceError('mic_denied', 'Microphone permission was denied.')
    }

    if (stopped) {
      for (const track of acquired.getTracks()) track.stop()
      return
    }
    stream = acquired

    const ctx = new AudioContext()
    audioCtx = ctx
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {})
    }
    const source = ctx.createMediaStreamSource(stream)
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 512
    source.connect(analyser)

    const mimeType = pickRecorderMimeType()
    const data = new Uint8Array(analyser.fftSize)
    let smoothed = 0
    let segmentStart = 0
    let speechMs = 0
    let quietSince = 0

    const startSegmentRecorder = () => {
      if (stopped || !stream || activeRecorder) return
      let rec: MediaRecorder
      try {
        rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      } catch {
        return
      }
      let emitThisSegment = false
      const chunks: BlobPart[] = []
      const entry = {
        rec,
        setEmit: (emit: boolean) => {
          emitThisSegment = emit
        },
      }
      rec.ondataavailable = (ev: BlobEvent) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data)
      }
      rec.onstop = () => {
        const shouldEmit = emitThisSegment && !stopped && chunks.length > 0
        if (!shouldEmit) return
        const finalMime = rec.mimeType || mimeType || 'audio/webm'
        opts.onSegment({
          blob: new Blob(chunks, { type: finalMime }),
          format: mimeToAudioFormat(finalMime),
        })
      }
      rec.onerror = () => {
        if (activeRecorder === entry) {
          activeRecorder = null
        }
      }
      activeRecorder = entry
      try {
        rec.start(150)
      } catch {
        if (activeRecorder === entry) activeRecorder = null
      }
    }

    const resetVad = () => {
      segmentStart = 0
      speechMs = 0
      quietSince = 0
    }

    pollTimer = setInterval(() => {
      if (stopped) return
      if (opts.isGated()) {
        smoothed = 0
        opts.onLevel(0)
        if (activeRecorder) {
          stopActiveRecorder(false)
          resetVad()
        }
        return
      }

      analyser.getByteTimeDomainData(data)
      let sum = 0
      for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128
        sum += v * v
      }
      const rms = Math.min(1, Math.sqrt(sum / data.length) * 4)
      smoothed = smoothed * 0.6 + rms * 0.4
      opts.onLevel(smoothed)

      const now = Date.now()
      const aboveThreshold = smoothed >= opts.speechThreshold

      if (!activeRecorder) {
        if (aboveThreshold) {
          segmentStart = now
          speechMs = LEVEL_POLL_MS
          quietSince = 0
          startSegmentRecorder()
        }
        return
      }

      if (aboveThreshold) {
        speechMs += LEVEL_POLL_MS
        quietSince = 0
      } else {
        if (quietSince === 0) quietSince = now
        const quietFor = now - quietSince
        if (speechMs >= opts.minSpeechMs && quietFor >= opts.silenceMs) {
          stopActiveRecorder(true)
          resetVad()
          return
        }
        if (speechMs < opts.minSpeechMs && quietFor >= Math.min(opts.silenceMs, SHORT_SPIKE_ABORT_SILENCE_MS)) {
          stopActiveRecorder(false)
          resetVad()
          return
        }
      }

      if (segmentStart > 0 && now - segmentStart >= opts.maxSegmentMs) {
        stopActiveRecorder(speechMs >= opts.minSpeechMs)
        resetVad()
      }
    }, LEVEL_POLL_MS)
  })()

  return {
    ready,
    stop: cleanup,
  }
}

interface QueuedSentence {
  text: string
  beatIndex?: number
  blobPromise: Promise<Blob | null> | null
  cachedBlob: Blob | null
  abortController: AbortController | null
  forceFallback: boolean
  turnEntry: CachedTurnSentence | null
}

interface CachedTurnSentence {
  text: string
  beatIndex?: number
  cachedBlob: Blob | null
}

/**
 * Creates the browser audio capture and gapless voice-over playback controller for Chesster's Voice Coach.
 * - Prefetches `/api/tutor/speak` MP3 audio for sentence N+1 while sentence N plays
 * - Strictly syncs `activeSubtitle` and whiteboard `onBeatStart(beatIndex)` to audio playback start
 * - Supports hands-free continuous echo-cancelled VAD listening with auto-gating while speaking
 * - Supports instant barge-in `stopSpeaking()` and instant $0 `replayLast()` via cached MP3 blobs
 * - Falls back automatically to Web Speech API (`SpeechRecognition` + `speechSynthesis`) when unconfigured
 */
export function createVoiceController(options: VoiceControllerOptions = {}): VoiceController {
  const statusEndpoint = options.statusEndpoint ?? DEFAULT_STATUS_ENDPOINT
  const transcribeEndpoint = options.transcribeEndpoint ?? DEFAULT_TRANSCRIBE_ENDPOINT
  const speakEndpoint = options.speakEndpoint ?? DEFAULT_SPEAK_ENDPOINT
  const fetchFn = options.fetch ?? globalThis.fetch
  const createAudioPlayer = options.createAudioPlayer ?? createBrowserAudioPlayer
  const captureAudio = options.captureAudio ?? createBrowserAudioCapture
  const captureContinuousAudio = options.captureContinuousAudio ?? createBrowserContinuousCapture
  const ttsInstructions = options.ttsInstructions ?? DEFAULT_TTS_INSTRUCTIONS
  const ttsSpeed = options.ttsSpeed ?? 1.0
  const speechFallbackStartTimeoutMs = Math.max(20, options.speechFallbackStartTimeoutMs ?? 1_000)
  const defaultPostSpeechCooldownMs = Math.max(0, options.postSpeechCooldownMs ?? DEFAULT_POST_SPEECH_COOLDOWN_MS)

  let configured: boolean | undefined = options.configured
  let statusPromise: Promise<TutorStatus> | null = null
  let sttUseFallback = options.configured === false
  let ttsUseFallback = options.configured === false
  let disposed = false

  // Listening state (one-shot)
  let listeningState: VoiceListeningState = { listening: false, transcribing: false, micLevel: 0 }
  let listenGen = 0
  let activeStopListening: (() => void) | null = null
  let activeCancelListening: (() => void) | null = null
  let activeTranscribeAbort: AbortController | null = null

  // Continuous hands-free VAD state
  let continuousGen = 0
  let continuousActive = false
  let activeStopContinuous: (() => void) | null = null
  const activeContinuousAborts = new Set<AbortController>()
  let continuousTranscribingCount = 0

  // Playback state
  let playbackState: VoicePlaybackState = { speaking: false, activeSubtitle: null, outputLevel: 0 }
  let playbackGeneration = 0
  let lastSpeakingEndedAt = 0
  let queue: QueuedSentence[] = []
  let activeItem: QueuedSentence | null = null
  let processing = false
  let activePlayer: AudioPlayerHandle | null = null
  let activeUtteranceFinish: (() => void) | null = null
  let turnOpen = false
  let closingTurn = false
  let currentTurn: CachedTurnSentence[] = []
  let lastTurn: CachedTurnSentence[] = []
  let isReplaying = false
  let flushWaiters: Array<() => void> = []

  const getSynth = (): SpeechSynthesisLike | null =>
    options.speechSynthesis !== undefined ? options.speechSynthesis : defaultSpeechSynthesis()
  const getUtterance = (text: string): SpeechSynthesisUtteranceLike =>
    options.createUtterance ? options.createUtterance(text) : defaultCreateUtterance(text)
  const getRecognitionCtor = (): SpeechRecognitionCtor | null =>
    options.speechRecognitionCtor !== undefined ? options.speechRecognitionCtor : defaultSpeechRecognitionCtor()

  const emitListening = (patch: Partial<VoiceListeningState>) => {
    listeningState = { ...listeningState, ...patch }
    options.onListeningChange?.({ ...listeningState })
  }

  const emitPlayback = (patch: Partial<VoicePlaybackState>) => {
    const wasSpeaking = playbackState.speaking
    playbackState = { ...playbackState, ...patch }
    if (wasSpeaking && !playbackState.speaking) {
      lastSpeakingEndedAt = Date.now()
    }
    options.onPlaybackChange?.({ ...playbackState })
  }

  const resolveFlushWaiters = () => {
    const waiters = flushWaiters
    flushWaiters = []
    for (const w of waiters) w()
  }

  const checkStatus = async (): Promise<TutorStatus> => {
    if (!statusPromise) {
      statusPromise = checkTutorStatus({ endpoint: statusEndpoint, fetch: fetchFn }).then((st) => {
        configured = st.configured
        if (!st.configured) {
          sttUseFallback = true
          ttsUseFallback = true
        }
        return st
      })
    }
    return statusPromise
  }

  const fetchSpeechBlob = (item: QueuedSentence, gen: number): Promise<Blob | null> => {
    if (item.cachedBlob) return Promise.resolve(item.cachedBlob)
    if (item.forceFallback || ttsUseFallback || configured === false) return Promise.resolve(null)

    const ac = new AbortController()
    item.abortController = ac

    return (async (): Promise<Blob | null> => {
      try {
        const res = await fetchFn(speakEndpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            input: item.text,
            instructions: ttsInstructions,
            speed: ttsSpeed,
          }),
          signal: ac.signal,
        })
        if (gen !== playbackGeneration) return null
        if (res.status === 503) {
          ttsUseFallback = true
          return null
        }
        if (!res.ok) return null
        const blob = await res.blob()
        if (gen !== playbackGeneration) return null
        if (blob.size === 0) return null
        item.cachedBlob = blob
        if (item.turnEntry) item.turnEntry.cachedBlob = blob
        return blob
      } catch {
        return null
      } finally {
        if (item.abortController === ac) item.abortController = null
      }
    })()
  }

  /** Ensures the immediate head item in `queue` (sentence N+1 while N plays, or sentence 1 when idle) is prefetched. */
  const ensurePrefetchNext = (gen: number) => {
    const next = queue[0]
    if (!next || next.blobPromise !== null) return
    next.blobPromise = fetchSpeechBlob(next, gen)
  }

  const speakWithFallback = (text: string, gen: number, beatIndex?: number): Promise<void> => {
    const synth = getSynth()
    if (!synth) {
      if (gen === playbackGeneration) {
        if (beatIndex !== undefined) options.onBeatStart?.(beatIndex)
        emitPlayback({ speaking: true, activeSubtitle: text, outputLevel: 0.4 })
      }
      return Promise.resolve()
    }
    return new Promise<void>((resolve) => {
      let done = false
      let started = false
      let startGuard: ReturnType<typeof setTimeout> | null = null
      let endGuard: ReturnType<typeof setTimeout> | null = null

      const finish = () => {
        if (done) return
        done = true
        if (startGuard !== null) {
          clearTimeout(startGuard)
          startGuard = null
        }
        if (endGuard !== null) {
          clearTimeout(endGuard)
          endGuard = null
        }
        if (activeUtteranceFinish === finish) activeUtteranceFinish = null
        resolve()
      }
      activeUtteranceFinish = finish
      const utt = getUtterance(text)
      utt.lang = 'en-US'
      utt.rate = Math.max(0.5, Math.min(2, ttsSpeed))
      const voice = pickEnglishVoice(synth)
      if (voice) utt.voice = voice
      utt.onstart = () => {
        if (done || gen !== playbackGeneration) return
        started = true
        if (startGuard !== null) {
          clearTimeout(startGuard)
          startGuard = null
        }
        if (beatIndex !== undefined) options.onBeatStart?.(beatIndex)
        emitPlayback({ speaking: true, activeSubtitle: text, outputLevel: 0.5 })
        endGuard = setTimeout(finish, Math.max(10_000, text.length * 160))
      }
      utt.onend = finish
      utt.onerror = finish

      // Guard against headless/0-voice browsers where speechSynthesis.speak() never fires onstart/onend/onerror.
      startGuard = setTimeout(() => {
        if (started || done) return
        if (gen === playbackGeneration) {
          if (beatIndex !== undefined) options.onBeatStart?.(beatIndex)
          emitPlayback({ speaking: true, activeSubtitle: text, outputLevel: 0.4 })
        }
        try {
          synth.cancel()
        } catch {
          // Ignore cancel errors
        }
        finish()
      }, speechFallbackStartTimeoutMs)

      try {
        synth.speak(utt)
      } catch {
        finish()
      }
    })
  }

  const runPlaybackLoop = async (gen: number) => {
    processing = true
    try {
      while (queue.length > 0 && gen === playbackGeneration) {
        const item = queue.shift()!
        activeItem = item
        // Kick off fetch for this item if not already prefetched, AND immediately prefetch N+1!
        const blobPromise = item.blobPromise ?? fetchSpeechBlob(item, gen)
        item.blobPromise = blobPromise
        ensurePrefetchNext(gen)

        const blob = await blobPromise
        if (gen !== playbackGeneration) break

        // Ensure N+1 is prefetched if a new sentence arrived while waiting on N's audio bytes
        ensurePrefetchNext(gen)

        if (blob) {
          const player = createAudioPlayer(blob)
          activePlayer = player
          await player.play({
            onStart: () => {
              if (gen !== playbackGeneration) return
              if (item.beatIndex !== undefined) {
                options.onBeatStart?.(item.beatIndex)
              }
              emitPlayback({ speaking: true, activeSubtitle: item.text, outputLevel: 0.5 })
              ensurePrefetchNext(gen)
            },
            onLevel: (level) => {
              if (gen !== playbackGeneration) return
              emitPlayback({ outputLevel: Math.max(0, Math.min(1, level)) })
            },
          })
          if (activePlayer === player) activePlayer = null
        } else {
          await speakWithFallback(item.text, gen, item.beatIndex)
        }
        if (activeItem === item) activeItem = null
      }
    } finally {
      if (gen === playbackGeneration) {
        activeItem = null
        processing = false
        if (!isReplaying && currentTurn.length > 0) {
          lastTurn = currentTurn.map((c) => ({ ...c }))
        }
        if (closingTurn) {
          turnOpen = false
          closingTurn = false
        }
        isReplaying = false
        emitPlayback({ speaking: false, activeSubtitle: null, outputLevel: 0 })
        resolveFlushWaiters()
      }
    }
  }

  const stopSpeaking = () => {
    playbackGeneration++
    // Abort any active or prefetched TTS requests
    activeItem?.abortController?.abort()
    activeItem = null
    for (const item of queue) {
      item.abortController?.abort()
    }
    queue = []
    if (activePlayer) {
      const p = activePlayer
      activePlayer = null
      p.stop()
    }
    const synth = getSynth()
    if (synth) {
      try {
        synth.cancel()
      } catch {
        // Ignore cancel errors
      }
    }
    if (activeUtteranceFinish) {
      const finish = activeUtteranceFinish
      activeUtteranceFinish = null
      finish()
    }
    if (!isReplaying && currentTurn.length > 0) {
      lastTurn = currentTurn.map((c) => ({ ...c }))
    }
    turnOpen = false
    closingTurn = false
    isReplaying = false
    processing = false
    emitPlayback({ speaking: false, activeSubtitle: null, outputLevel: 0 })
    resolveFlushWaiters()
  }

  const enqueueSpeechItem = ({ text, beatIndex }: SpeechQueueItem) => {
    if (disposed) return
    const clean = text.trim()
    if (!clean) return
    // Keep accumulating into currentTurn across slow-stream pauses until stopSpeaking() or flushPlayback() finishes.
    if (!turnOpen) {
      currentTurn = []
      isReplaying = false
      turnOpen = true
    }
    closingTurn = false
    const gen = playbackGeneration
    const turnEntry: CachedTurnSentence = {
      text: clean,
      ...(beatIndex !== undefined ? { beatIndex } : {}),
      cachedBlob: null,
    }
    currentTurn.push(turnEntry)
    const item: QueuedSentence = {
      text: clean,
      ...(beatIndex !== undefined ? { beatIndex } : {}),
      blobPromise: null,
      cachedBlob: null,
      abortController: null,
      forceFallback: false,
      turnEntry,
    }
    queue.push(item)

    if (!processing) {
      void runPlaybackLoop(gen)
    } else if (queue.length === 1) {
      // N is currently playing and this is N+1: start prefetching immediately!
      ensurePrefetchNext(gen)
    }
  }

  const enqueueSentence = (sentence: string) => {
    enqueueSpeechItem({ text: sentence })
  }

  const flushPlayback = (): Promise<void> => {
    if (!processing && queue.length === 0) {
      if (!isReplaying && currentTurn.length > 0) {
        lastTurn = currentTurn.map((c) => ({ ...c }))
      }
      turnOpen = false
      closingTurn = false
      return Promise.resolve()
    }
    closingTurn = true
    return new Promise<void>((resolve) => {
      flushWaiters.push(resolve)
    })
  }

  const replayLast = async (): Promise<void> => {
    if (disposed || lastTurn.length === 0) return
    const snapshot = lastTurn.map((c) => ({ ...c }))
    stopSpeaking()
    const gen = playbackGeneration
    isReplaying = true
    queue = snapshot.map((entry) => ({
      text: entry.text,
      ...(entry.beatIndex !== undefined ? { beatIndex: entry.beatIndex } : {}),
      blobPromise: entry.cachedBlob ? Promise.resolve(entry.cachedBlob) : null,
      cachedBlob: entry.cachedBlob,
      abortController: null,
      forceFallback: entry.cachedBlob === null && ttsUseFallback,
      turnEntry: entry,
    }))
    await runPlaybackLoop(gen)
  }

  const listenWithSpeechRecognition = (opts: ListenOptions, myGen: number): Promise<string> => {
    if (disposed || myGen !== listenGen) return Promise.resolve('')
    const Ctor = getRecognitionCtor()
    if (!Ctor) {
      return Promise.reject(
        new VoiceError('unsupported', 'Speech recognition is not supported in this browser.'),
      )
    }

    return new Promise<string>((resolve, reject) => {
      const rec = new Ctor()
      rec.lang = opts.language ?? 'en-US'
      rec.continuous = false
      rec.interimResults = true
      rec.maxAlternatives = 1

      let finalTranscript = ''
      let latestInterim = ''
      let cancelled = false
      let finished = false
      const maxTimer = setTimeout(() => {
        try {
          rec.stop()
        } catch {
          // Ignore
        }
      }, opts.maxDurationMs ?? DEFAULT_MAX_DURATION_MS)

      const cleanup = () => {
        clearTimeout(maxTimer)
        activeStopListening = null
        activeCancelListening = null
        emitListening({ listening: false, transcribing: false, micLevel: 0 })
      }

      const finish = (text: string) => {
        if (finished) return
        finished = true
        cleanup()
        resolve(text)
      }

      activeStopListening = () => {
        try {
          rec.stop()
        } catch {
          finish(finalTranscript.trim() || latestInterim.trim())
        }
      }
      activeCancelListening = () => {
        cancelled = true
        try {
          rec.abort()
        } catch {
          // Ignore
        }
        finish('')
      }

      rec.onresult = (ev: SpeechRecognitionEventLike) => {
        let interim = ''
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const res = ev.results[i]
          const part = res[0]?.transcript ?? ''
          if (res.isFinal) finalTranscript += `${part} `
          else interim += part
        }
        if (interim.trim()) {
          latestInterim = interim.trim()
          opts.onInterim?.(latestInterim)
        }
      }

      rec.onerror = (ev: { error?: string }) => {
        if (finished) return
        if (cancelled || ev.error === 'aborted' || ev.error === 'no-speech') {
          finish('')
          return
        }
        finished = true
        cleanup()
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          reject(new VoiceError('mic_denied', 'Microphone permission was denied.'))
        } else {
          reject(new VoiceError('transcribe_failed', `Speech recognition error: ${ev.error ?? 'unknown'}`))
        }
      }

      rec.onend = () => {
        if (cancelled) finish('')
        else finish((finalTranscript.trim() || latestInterim.trim()).trim())
      }

      emitListening({ listening: true, transcribing: false, micLevel: 0.25 })
      try {
        rec.start()
      } catch (err) {
        finished = true
        cleanup()
        reject(new VoiceError('transcribe_failed', err instanceof Error ? err.message : 'Failed to start recognition.'))
      }
    })
  }

  const stopContinuousListening = () => {
    continuousGen++
    continuousActive = false
    continuousTranscribingCount = 0
    if (activeStopContinuous) {
      const fn = activeStopContinuous
      activeStopContinuous = null
      fn()
    }
    for (const ac of activeContinuousAborts) {
      ac.abort()
    }
    activeContinuousAborts.clear()
    if (!activeCancelListening && !activeStopListening) {
      emitListening({ listening: false, transcribing: false, micLevel: 0 })
    }
  }

  const cancelListening = () => {
    listenGen++
    if (activeCancelListening) {
      const fn = activeCancelListening
      activeCancelListening = null
      activeStopListening = null
      fn()
    }
    if (activeTranscribeAbort) {
      activeTranscribeAbort.abort()
      activeTranscribeAbort = null
    }
    if (!continuousActive) {
      emitListening({ listening: false, transcribing: false, micLevel: 0 })
    }
  }

  const stopListening = () => {
    if (activeStopListening) {
      activeStopListening()
    }
  }

  const startListening = async (opts: ListenOptions = {}): Promise<string> => {
    if (continuousActive) stopContinuousListening()
    cancelListening()
    if (disposed) return ''
    const myGen = listenGen

    // Check server status lazily once when configured state is unknown
    if (configured === undefined) {
      await checkStatus()
      if (disposed || myGen !== listenGen) return ''
    }

    if (sttUseFallback || configured === false) {
      return listenWithSpeechRecognition(opts, myGen)
    }

    const silenceMs = opts.silenceMs ?? DEFAULT_SILENCE_MS
    const maxDurationMs = opts.maxDurationMs ?? DEFAULT_MAX_DURATION_MS

    let handle: AudioCaptureHandle
    try {
      handle = captureAudio({
        silenceMs,
        maxDurationMs,
        onLevel: (micLevel) => {
          if (!disposed && myGen === listenGen) emitListening({ micLevel })
        },
      })
    } catch (err) {
      if (err instanceof VoiceError && err.code === 'unsupported' && getRecognitionCtor()) {
        return listenWithSpeechRecognition(opts, myGen)
      }
      throw err
    }

    let cancelled = false
    activeStopListening = () => handle.stop()
    activeCancelListening = () => {
      cancelled = true
      handle.cancel()
    }
    emitListening({ listening: true, transcribing: false, micLevel: 0 })

    let captured: { blob: Blob; format: TranscribeAudioFormat } | null
    try {
      captured = await handle.done
    } catch (err) {
      activeStopListening = null
      activeCancelListening = null
      emitListening({ listening: false, transcribing: false, micLevel: 0 })
      if (disposed || cancelled || myGen !== listenGen) return ''
      if (err instanceof VoiceError && err.code === 'unsupported' && getRecognitionCtor()) {
        return listenWithSpeechRecognition(opts, myGen)
      }
      throw err
    }

    activeStopListening = null
    if (disposed || cancelled || myGen !== listenGen || !captured) {
      activeCancelListening = null
      emitListening({ listening: false, transcribing: false, micLevel: 0 })
      return ''
    }

    const ac = new AbortController()
    activeTranscribeAbort = ac
    activeCancelListening = () => {
      cancelled = true
      ac.abort()
    }
    emitListening({ listening: false, transcribing: true, micLevel: 0 })

    try {
      const data = await blobToBase64(captured.blob)
      if (!data || cancelled || disposed || myGen !== listenGen) return ''
      const res = await fetchFn(transcribeEndpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          data,
          format: captured.format,
          prompt: buildChessSttPrompt(opts.vocabulary),
          ...(opts.language ? { language: opts.language } : {}),
        }),
        signal: ac.signal,
      })
      if (cancelled || disposed || myGen !== listenGen) return ''
      if (res.status === 503) {
        sttUseFallback = true
        configured = false
        throw new VoiceError('unconfigured', 'Voice transcription is unconfigured on the server.', 503)
      }
      if (!res.ok) {
        throw new VoiceError('transcribe_failed', `Transcription failed (HTTP ${res.status}).`, res.status)
      }
      const json = (await res.json()) as { text?: unknown }
      return typeof json.text === 'string' ? json.text.trim() : ''
    } catch (err) {
      if (cancelled || disposed || myGen !== listenGen || (err instanceof Error && err.name === 'AbortError')) return ''
      throw err
    } finally {
      if (activeTranscribeAbort === ac) activeTranscribeAbort = null
      if (myGen === listenGen) {
        activeCancelListening = null
        emitListening({ listening: false, transcribing: false, micLevel: 0 })
      }
    }
  }

  const startContinuousListening = async (opts: ContinuousListenOptions): Promise<void> => {
    stopContinuousListening()
    cancelListening()
    if (disposed) return

    const myGen = ++continuousGen
    continuousActive = true

    if (configured === undefined) {
      await checkStatus()
      if (disposed || !continuousActive || myGen !== continuousGen) return
    }

    const cooldownMs = Math.max(0, opts.postSpeechCooldownMs ?? defaultPostSpeechCooldownMs)
    const isGated = () =>
      playbackState.speaking || (lastSpeakingEndedAt > 0 && Date.now() - lastSpeakingEndedAt < cooldownMs)
    const resolveVocabulary = () => (typeof opts.vocabulary === 'function' ? opts.vocabulary() : opts.vocabulary)

    const startRecognitionContinuous = () => {
      const Ctor = getRecognitionCtor()
      if (!Ctor) {
        continuousActive = false
        emitListening({ listening: false, transcribing: false, micLevel: 0 })
        throw new VoiceError('unsupported', 'Hands-free speech recognition is not supported in this browser.')
      }

      let stopped = false
      let restartTimer: ReturnType<typeof setTimeout> | null = null
      let currentRec: SpeechRecognitionLike | null = null

      const clearRestart = () => {
        if (restartTimer !== null) {
          clearTimeout(restartTimer)
          restartTimer = null
        }
      }

      const startOnce = () => {
        if (stopped || disposed || !continuousActive || myGen !== continuousGen) return
        const rec = new Ctor()
        currentRec = rec
        rec.lang = opts.language ?? 'en-US'
        rec.continuous = true
        rec.interimResults = false
        rec.maxAlternatives = 1

        rec.onresult = (ev: SpeechRecognitionEventLike) => {
          if (stopped || disposed || !continuousActive || myGen !== continuousGen) return
          if (isGated()) return
          let combined = ''
          for (let i = ev.resultIndex; i < ev.results.length; i++) {
            const res = ev.results[i]
            if (res.isFinal) {
              combined += `${res[0]?.transcript ?? ''} `
            }
          }
          const clean = combined.trim()
          if (clean && !isLikelyNoise(clean)) {
            opts.onUtterance(clean)
          }
        }

        rec.onerror = (ev: { error?: string }) => {
          if (stopped || disposed || myGen !== continuousGen) return
          if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
            stopped = true
            clearRestart()
            continuousActive = false
            activeStopContinuous = null
            emitListening({ listening: false, transcribing: false, micLevel: 0 })
            opts.onError?.(new VoiceError('mic_denied', 'Microphone permission was denied.'))
          }
        }

        rec.onend = () => {
          if (stopped || disposed || !continuousActive || myGen !== continuousGen) return
          clearRestart()
          restartTimer = setTimeout(() => {
            restartTimer = null
            startOnce()
          }, 250)
        }

        try {
          rec.start()
        } catch {
          // Retry briefly if recognition is still winding down
          clearRestart()
          restartTimer = setTimeout(() => {
            restartTimer = null
            startOnce()
          }, 400)
        }
      }

      activeStopContinuous = () => {
        stopped = true
        clearRestart()
        if (currentRec) {
          const rec = currentRec
          currentRec = null
          try {
            rec.abort()
          } catch {
            // Ignore abort errors
          }
        }
      }

      emitListening({ listening: true, transcribing: false, micLevel: 0 })
      startOnce()
    }

    if (sttUseFallback || configured === false) {
      startRecognitionContinuous()
      return
    }

    const transcribeSegment = async (segment: ContinuousAudioSegment) => {
      if (disposed || !continuousActive || myGen !== continuousGen || isGated()) return
      const ac = new AbortController()
      activeContinuousAborts.add(ac)
      continuousTranscribingCount++
      emitListening({ listening: false, transcribing: true, micLevel: 0 })

      try {
        const data = await blobToBase64(segment.blob)
        if (!data || disposed || !continuousActive || myGen !== continuousGen) return
        const res = await fetchFn(transcribeEndpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            data,
            format: segment.format,
            prompt: buildChessSttPrompt(resolveVocabulary()),
            ...(opts.language ? { language: opts.language } : {}),
          }),
          signal: ac.signal,
        })
        if (disposed || !continuousActive || myGen !== continuousGen) return
        if (res.status === 503) {
          sttUseFallback = true
          configured = false
          stopContinuousListening()
          opts.onError?.(new VoiceError('unconfigured', 'Voice transcription is unconfigured on the server.', 503))
          return
        }
        if (!res.ok) return
        const json = (await res.json()) as { text?: unknown }
        const text = typeof json.text === 'string' ? json.text.trim() : ''
        if (!text || isLikelyNoise(text)) return
        if (disposed || !continuousActive || myGen !== continuousGen) return
        opts.onUtterance(text)
      } catch {
        // Ignore aborted or transient segment transcription errors in continuous ambient mode
      } finally {
        activeContinuousAborts.delete(ac)
        continuousTranscribingCount = Math.max(0, continuousTranscribingCount - 1)
        if (!disposed && continuousActive && myGen === continuousGen && continuousTranscribingCount === 0) {
          emitListening({ listening: true, transcribing: false, micLevel: 0 })
        }
      }
    }

    let handle: ContinuousAudioCaptureHandle
    try {
      handle = captureContinuousAudio({
        speechThreshold: opts.speechThreshold ?? DEFAULT_CONTINUOUS_SPEECH_THRESHOLD,
        minSpeechMs: opts.minSpeechMs ?? DEFAULT_CONTINUOUS_MIN_SPEECH_MS,
        silenceMs: opts.silenceMs ?? DEFAULT_CONTINUOUS_SILENCE_MS,
        maxSegmentMs: opts.maxSegmentMs ?? DEFAULT_CONTINUOUS_MAX_SEGMENT_MS,
        isGated,
        onLevel: (micLevel) => {
          if (!disposed && continuousActive && myGen === continuousGen && continuousTranscribingCount === 0) {
            emitListening({ micLevel })
          }
        },
        onSegment: (segment) => {
          void transcribeSegment(segment)
        },
        onError: (err) => {
          if (disposed || myGen !== continuousGen) return
          stopContinuousListening()
          opts.onError?.(err)
        },
      })
    } catch (err) {
      if (err instanceof VoiceError && err.code === 'unsupported' && getRecognitionCtor()) {
        startRecognitionContinuous()
        return
      }
      continuousActive = false
      emitListening({ listening: false, transcribing: false, micLevel: 0 })
      throw err
    }

    activeStopContinuous = () => handle.stop()

    try {
      await handle.ready
    } catch (err) {
      handle.stop()
      if (myGen !== continuousGen || disposed) return
      activeStopContinuous = null
      if (err instanceof VoiceError && err.code === 'unsupported' && getRecognitionCtor()) {
        startRecognitionContinuous()
        return
      }
      continuousActive = false
      emitListening({ listening: false, transcribing: false, micLevel: 0 })
      throw err
    }

    if (disposed || !continuousActive || myGen !== continuousGen) {
      handle.stop()
      return
    }
    emitListening({ listening: true, transcribing: false, micLevel: 0 })
  }

  return {
    checkStatus,
    startListening,
    stopListening,
    cancelListening,
    startContinuousListening,
    stopContinuousListening,
    isContinuousListening: () => continuousActive,
    enqueueSentence,
    enqueueSpeechItem,
    flushPlayback,
    stopSpeaking,
    replayLast,
    canReplay: () => lastTurn.length > 0,
    getPlaybackState: () => ({ ...playbackState }),
    getListeningState: () => ({ ...listeningState }),
    dispose() {
      disposed = true
      stopContinuousListening()
      cancelListening()
      stopSpeaking()
      currentTurn = []
      lastTurn = []
    },
  }
}
