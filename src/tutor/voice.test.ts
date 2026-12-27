import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  blobToBase64,
  buildChessSttPrompt,
  checkTutorStatus,
  createVoiceController,
  mimeToAudioFormat,
} from './voice'
import type {
  AudioCaptureHandle,
  AudioPlayerHandle,
  SpeechRecognitionEventLike,
  SpeechRecognitionLike,
  SpeechSynthesisLike,
  SpeechSynthesisUtteranceLike,
  VoiceListeningState,
  VoicePlaybackState,
} from './voice'

function deferred<T = void>() {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('voice helpers', () => {
  it('checkTutorStatus parses configured status and fails gracefully on network errors', async () => {
    const okFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          configured: true,
          chatModel: 'google/gemini-2.5-flash',
          sttModel: 'openai/whisper-1',
          ttsModel: 'mistralai/voxtral-mini-tts-2603',
          ttsVoice: 'en_paul_neutral',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    )
    const status = await checkTutorStatus({ fetch: okFetch as unknown as typeof fetch })
    expect(status.configured).toBe(true)
    expect(status.ttsVoice).toBe('en_paul_neutral')

    const errFetch = vi.fn(async () => {
      throw new Error('offline')
    })
    const offline = await checkTutorStatus({ fetch: errFetch as unknown as typeof fetch })
    expect(offline.configured).toBe(false)
  })

  it('buildChessSttPrompt embeds opening context and blobToBase64/mimeToAudioFormat normalize payloads', async () => {
    const prompt = buildChessSttPrompt(['Italian Game', 'Two Knights Defense', 'Bogoljubow Variation'])
    expect(prompt).toContain('Italian Game')
    expect(prompt).toContain('Bogoljubow Variation')

    const b64 = await blobToBase64(new Blob(['hello chess'], { type: 'audio/webm' }))
    expect(b64).toBe(btoa('hello chess'))

    expect(mimeToAudioFormat('audio/webm;codecs=opus')).toBe('webm')
    expect(mimeToAudioFormat('audio/ogg;codecs=opus')).toBe('ogg')
    expect(mimeToAudioFormat('audio/mp4')).toBe('m4a')
    expect(mimeToAudioFormat('audio/wav')).toBe('wav')
  })
})

describe('createVoiceController playback pipeline', () => {
  it('prefetches sentence N+1 while sentence N plays, syncs activeSubtitle strictly to playback start, and replays at $0', async () => {
    const speakCalls: string[] = []
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { input: string }
      speakCalls.push(body.input)
      return new Response(new Blob([`mp3:${body.input}`], { type: 'audio/mpeg' }), {
        status: 200,
        headers: { 'content-type': 'audio/mpeg' },
      })
    })

    const players: Array<{
      label: string
      triggerStart: () => void
      finish: () => void
      stopped: boolean
    }> = []

    const createAudioPlayer = (blob: Blob): AudioPlayerHandle => {
      const done = deferred<void>()
      let startCb: (() => void) | null = null
      const rec = {
        label: '',
        triggerStart: () => startCb?.(),
        finish: () => done.resolve(),
        stopped: false,
      }
      void blob.text().then((t) => {
        rec.label = t
      })
      players.push(rec)
      return {
        play({ onStart }) {
          startCb = onStart
          return done.promise
        },
        stop() {
          rec.stopped = true
          done.resolve()
        },
      }
    }

    const subtitleHistory: Array<string | null> = []
    const states: VoicePlaybackState[] = []
    const voice = createVoiceController({
      configured: true,
      fetch: fetchMock as unknown as typeof fetch,
      createAudioPlayer,
      onPlaybackChange: (s) => {
        states.push(s)
        if (subtitleHistory.at(-1) !== s.activeSubtitle) subtitleHistory.push(s.activeSubtitle)
      },
    })

    voice.enqueueSentence('Sentence one.')
    voice.enqueueSentence('Sentence two.')
    voice.enqueueSentence('Sentence three.')

    // Wait for S1's player to be created
    await vi.waitFor(() => expect(players).toHaveLength(1))

    // Strict N+1 prefetch: S1 and S2 fetched immediately while S1 hasn't even finished; S3 waits!
    expect(speakCalls).toEqual(['Sentence one.', 'Sentence two.'])

    // Subtitle must NOT appear before audio actually starts!
    expect(voice.getPlaybackState().activeSubtitle).toBeNull()

    // S1 starts playing -> subtitle syncs strictly to S1
    players[0].triggerStart()
    expect(voice.getPlaybackState()).toMatchObject({ speaking: true, activeSubtitle: 'Sentence one.' })

    // S1 finishes -> S2 starts (using already-prefetched blob) AND S3 prefetch kicks off now!
    players[0].finish()
    await vi.waitFor(() => expect(players).toHaveLength(2))
    expect(speakCalls).toEqual(['Sentence one.', 'Sentence two.', 'Sentence three.'])

    players[1].triggerStart()
    expect(voice.getPlaybackState().activeSubtitle).toBe('Sentence two.')
    players[1].finish()

    await vi.waitFor(() => expect(players).toHaveLength(3))
    players[2].triggerStart()
    expect(voice.getPlaybackState().activeSubtitle).toBe('Sentence three.')
    players[2].finish()

    await voice.flushPlayback()
    expect(voice.getPlaybackState()).toEqual({ speaking: false, activeSubtitle: null, outputLevel: 0 })
    expect(subtitleHistory).toEqual(['Sentence one.', 'Sentence two.', 'Sentence three.', null])
    expect(voice.canReplay()).toBe(true)

    // Replay reuses cached MP3 blobs with ZERO new /api/tutor/speak fetches!
    const fetchCountBeforeReplay = speakCalls.length
    const replayPromise = voice.replayLast()
    await vi.waitFor(() => expect(players).toHaveLength(4))
    players[3].triggerStart()
    expect(voice.getPlaybackState().activeSubtitle).toBe('Sentence one.')
    players[3].finish()

    await vi.waitFor(() => expect(players).toHaveLength(5))
    players[4].triggerStart()
    expect(voice.getPlaybackState().activeSubtitle).toBe('Sentence two.')
    players[4].finish()

    await vi.waitFor(() => expect(players).toHaveLength(6))
    players[5].triggerStart()
    expect(voice.getPlaybackState().activeSubtitle).toBe('Sentence three.')
    players[5].finish()

    await replayPromise
    expect(speakCalls).toHaveLength(fetchCountBeforeReplay)
  })

  it('supports instant barge-in stopSpeaking() halting active audio and skipping queued sentences', async () => {
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { input: string }
      return new Response(new Blob([`mp3:${body.input}`], { type: 'audio/mpeg' }), { status: 200 })
    })

    let stoppedCount = 0
    let playCount = 0
    const createAudioPlayer = (): AudioPlayerHandle => {
      playCount++
      const done = deferred<void>()
      return {
        play({ onStart }) {
          onStart()
          return done.promise
        },
        stop() {
          stoppedCount++
          done.resolve()
        },
      }
    }

    const voice = createVoiceController({
      configured: true,
      fetch: fetchMock as unknown as typeof fetch,
      createAudioPlayer,
    })

    voice.enqueueSentence('First sentence.')
    voice.enqueueSentence('Never spoken.')

    await vi.waitFor(() => expect(playCount).toBe(1))
    expect(voice.getPlaybackState().speaking).toBe(true)

    const flush = voice.flushPlayback()
    voice.stopSpeaking()
    await flush

    expect(stoppedCount).toBe(1)
    expect(playCount).toBe(1)
    expect(voice.getPlaybackState()).toEqual({ speaking: false, activeSubtitle: null, outputLevel: 0 })
  })

  it('falls back cleanly to browser speechSynthesis with synced subtitles when /api/tutor/speak returns 503', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ error: 'Unconfigured', code: 'unconfigured' }), { status: 503 }),
    )

    const spokenUtterances: SpeechSynthesisUtteranceLike[] = []
    const synth: SpeechSynthesisLike = {
      getVoices: () => [
        { name: 'French Voice', lang: 'fr-FR' },
        { name: 'Samantha', lang: 'en-US' },
      ],
      speak(utt) {
        spokenUtterances.push(utt)
        queueMicrotask(() => {
          utt.onstart?.()
          queueMicrotask(() => utt.onend?.())
        })
      },
      cancel: vi.fn(),
    }

    const seenSubtitles: Array<string | null> = []
    const voice = createVoiceController({
      configured: true,
      fetch: fetchMock as unknown as typeof fetch,
      speechSynthesis: synth,
      onPlaybackChange: (s) => seenSubtitles.push(s.activeSubtitle),
    })

    voice.enqueueSentence('Retreat bishop to a4.')
    voice.enqueueSentence('That keeps pressure on c6.')
    await voice.flushPlayback()

    // First sentence discovered 503 and flipped ttsUseFallback=true so S2 skipped fetch!
    expect(spokenUtterances.map((u) => u.text)).toEqual([
      'Retreat bishop to a4.',
      'That keeps pressure on c6.',
    ])
    expect(spokenUtterances[0].voice?.name).toBe('Samantha')
    expect(seenSubtitles).toContain('Retreat bishop to a4.')
    expect(seenSubtitles).toContain('That keeps pressure on c6.')
    expect(seenSubtitles.at(-1)).toBeNull()
  })
})

describe('createVoiceController voice input', () => {
  it('captures audio, emits micLevel, sends base64 + chess prompt to /api/tutor/transcribe, and supports cancelListening', async () => {
    const transcribeRequests: Array<Record<string, unknown>> = []
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      transcribeRequests.push(JSON.parse(String(init?.body)))
      return new Response(JSON.stringify({ text: 'Why bishop a4 here?' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    })

    let captureDone = deferred<{ blob: Blob; format: 'webm' } | null>()
    let levelCb: ((n: number) => void) | null = null
    const captureAudio = (opts: { onLevel: (n: number) => void }): AudioCaptureHandle => {
      levelCb = opts.onLevel
      captureDone = deferred()
      return {
        done: captureDone.promise,
        stop: () => captureDone.resolve({ blob: new Blob(['fake-opus'], { type: 'audio/webm' }), format: 'webm' }),
        cancel: () => captureDone.resolve(null),
      }
    }

    const listeningEvents: VoiceListeningState[] = []
    const voice = createVoiceController({
      configured: true,
      fetch: fetchMock as unknown as typeof fetch,
      captureAudio,
      onListeningChange: (s) => listeningEvents.push(s),
    })

    const transcriptPromise = voice.startListening({
      vocabulary: ['Italian Game', 'Bogoljubow Variation'],
      language: 'en',
    })
    await vi.waitFor(() => expect(levelCb).not.toBeNull())
    levelCb!(0.65)
    voice.stopListening()

    const transcript = await transcriptPromise
    expect(transcript).toBe('Why bishop a4 here?')
    expect(transcribeRequests).toHaveLength(1)
    expect(transcribeRequests[0].format).toBe('webm')
    expect(transcribeRequests[0].data).toBe(btoa('fake-opus'))
    expect(String(transcribeRequests[0].prompt)).toContain('Bogoljubow Variation')
    expect(listeningEvents.some((e) => e.listening && e.micLevel === 0.65)).toBe(true)
    expect(listeningEvents.some((e) => e.transcribing)).toBe(true)
    expect(listeningEvents.at(-1)).toEqual({ listening: false, transcribing: false, micLevel: 0 })

    // Cancel listening resolves with empty string and skips /api/tutor/transcribe
    const cancelPromise = voice.startListening()
    await vi.waitFor(() => expect(voice.getListeningState().listening).toBe(true))
    voice.cancelListening()
    expect(await cancelPromise).toBe('')
    expect(transcribeRequests).toHaveLength(1)
  })

  it('falls back seamlessly to browser SpeechRecognition when server status is unconfigured', async () => {
    const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
      if (String(url).includes('/status')) {
        return new Response(JSON.stringify({ configured: false }), { status: 200 })
      }
      throw new Error(`Unexpected fetch to ${String(url)}`)
    })

    const recHooks = {
      started: false,
      onresult: null as ((e: SpeechRecognitionEventLike) => void) | null,
      onend: null as (() => void) | null,
    }
    class FakeRecognition implements SpeechRecognitionLike {
      lang = 'en-US'
      continuous = false
      interimResults = false
      maxAlternatives = 1
      onresult: ((e: SpeechRecognitionEventLike) => void) | null = null
      onerror: ((e: { error?: string }) => void) | null = null
      onend: (() => void) | null = null
      start() {
        recHooks.started = true
        recHooks.onresult = this.onresult
        recHooks.onend = this.onend
      }
      stop() {
        this.onend?.()
      }
      abort() {
        this.onend?.()
      }
    }

    const voice = createVoiceController({
      fetch: fetchMock as unknown as typeof fetch,
      speechRecognitionCtor: FakeRecognition,
    })

    const interims: string[] = []
    const p = voice.startListening({ onInterim: (t) => interims.push(t) })
    await vi.waitFor(() => expect(recHooks.started).toBe(true))

    recHooks.onresult?.({
      resultIndex: 0,
      results: {
        length: 1,
        0: { isFinal: false, length: 1, 0: { transcript: 'what if' } },
      },
    })
    recHooks.onresult?.({
      resultIndex: 0,
      results: {
        length: 1,
        0: { isFinal: true, length: 1, 0: { transcript: 'what if I play bishop d3' } },
      },
    })
    recHooks.onend?.()

    expect(await p).toBe('what if I play bishop d3')
    expect(interims).toEqual(['what if'])
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('preserves full turn for Replay even when sentence 1 finishes before a slow-stream sentence 2 arrives', async () => {
    const speakCalls: string[] = []
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { input: string }
      speakCalls.push(body.input)
      return new Response(new Blob([`mp3:${body.input}`], { type: 'audio/mpeg' }), { status: 200 })
    })

    const playedTexts: string[] = []
    const createAudioPlayer = (blob: Blob): AudioPlayerHandle => ({
      async play({ onStart }) {
        playedTexts.push(await blob.text())
        onStart()
      },
      stop() {},
    })

    const voice = createVoiceController({
      configured: true,
      fetch: fetchMock as unknown as typeof fetch,
      createAudioPlayer,
    })

    voice.enqueueSentence('First slow sentence.')
    // Wait until sentence 1 completely finishes playing BEFORE sentence 2 arrives!
    await vi.waitFor(() => expect(playedTexts).toEqual(['mp3:First slow sentence.']))
    await vi.waitFor(() => expect(voice.getPlaybackState().speaking).toBe(false))

    // Sentence 2 streams in later during the same turn
    voice.enqueueSentence('Second slow sentence.')
    await voice.flushPlayback()
    expect(playedTexts).toEqual(['mp3:First slow sentence.', 'mp3:Second slow sentence.'])

    // Replay must replay BOTH sentences at $0 (no new fetches!)
    const fetchesBefore = speakCalls.length
    await voice.replayLast()
    expect(speakCalls).toHaveLength(fetchesBefore)
    expect(playedTexts).toEqual([
      'mp3:First slow sentence.',
      'mp3:Second slow sentence.',
      'mp3:First slow sentence.',
      'mp3:Second slow sentence.',
    ])
  })

  it('resolves flushPlayback cleanly when headless speechSynthesis never fires onstart/onend', async () => {
    const synth: SpeechSynthesisLike = {
      getVoices: () => [],
      speak: vi.fn(), // Deliberately never fires onstart/onend/onerror (headless Linux Chromium 0 voices)
      cancel: vi.fn(),
    }
    const voice = createVoiceController({
      configured: false,
      speechSynthesis: synth,
      speechFallbackStartTimeoutMs: 30,
    })

    voice.enqueueSentence('Watch the f7 square.')
    await voice.flushPlayback()
    expect(synth.speak).toHaveBeenCalledTimes(1)
    expect(synth.cancel).toHaveBeenCalled()
    expect(voice.getPlaybackState().speaking).toBe(false)
  })

  it('does not open the microphone if cancelListening() or dispose() runs while checkStatus() is pending', async () => {
    const statusDeferred = deferred<Response>()
    const fetchMock = vi.fn(() => statusDeferred.promise)
    const captureAudio = vi.fn()

    const voice = createVoiceController({
      fetch: fetchMock as unknown as typeof fetch,
      captureAudio,
    })

    const p = voice.startListening()
    voice.cancelListening()
    statusDeferred.resolve(new Response(JSON.stringify({ configured: true }), { status: 200 }))

    expect(await p).toBe('')
    expect(captureAudio).not.toHaveBeenCalled()
  })

  it('stops mic tracks immediately and skips MediaRecorder if stopListening() is called while getUserMedia is pending', async () => {
    const gumDeferred = deferred<MediaStream>()
    const trackStop = vi.fn()
    const fakeStream = { getTracks: () => [{ stop: trackStop }] } as unknown as MediaStream
    let recorderCreated = false

    class FakeMediaRecorder {
      static isTypeSupported = () => true
      state = 'inactive'
      mimeType = 'audio/webm'
      ondataavailable: ((ev: BlobEvent) => void) | null = null
      onstop: (() => void) | null = null
      onerror: (() => void) | null = null
      constructor() {
        recorderCreated = true
      }
      start() {}
      stop() {}
    }

    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: () => gumDeferred.promise } })
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder)

    const voice = createVoiceController({
      configured: true,
      fetch: vi.fn() as unknown as typeof fetch,
    })

    const listenPromise = voice.startListening()
    // Stop while getUserMedia has NOT resolved yet!
    voice.stopListening()
    gumDeferred.resolve(fakeStream)

    expect(await listenPromise).toBe('')
    expect(trackStop).toHaveBeenCalledTimes(1)
    expect(recorderCreated).toBe(false)
  })

  it('never attaches createMediaElementSource to a suspended AudioContext so playback audio is never muted', async () => {
    const createMediaElementSource = vi.fn()
    const closeCtx = vi.fn(async () => {})
    class SuspendedAudioContext {
      state = 'suspended'
      createMediaElementSource = createMediaElementSource
      resume = vi.fn(async () => {
        // Remains suspended under autoplay policy
      })
      close = closeCtx
    }
    class FakeAudio {
      src: string
      onplay: (() => void) | null = null
      onended: (() => void) | null = null
      onerror: (() => void) | null = null
      constructor(src: string) {
        this.src = src
      }
      play() {
        queueMicrotask(() => {
          this.onplay?.()
          queueMicrotask(() => this.onended?.())
        })
        return Promise.resolve()
      }
      pause() {}
    }

    vi.stubGlobal('AudioContext', SuspendedAudioContext)
    vi.stubGlobal('Audio', FakeAudio)

    const fetchMock = vi.fn(async () =>
      new Response(new Blob(['mp3data'], { type: 'audio/mpeg' }), { status: 200 }),
    )
    const levels: number[] = []
    const voice = createVoiceController({
      configured: true,
      fetch: fetchMock as unknown as typeof fetch,
      onPlaybackChange: (s) => levels.push(s.outputLevel),
    })

    voice.enqueueSentence('Audio stays audible.')
    await voice.flushPlayback()

    expect(createMediaElementSource).not.toHaveBeenCalled()
    expect(levels.some((l) => l > 0)).toBe(true)
  })
})
