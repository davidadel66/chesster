/// <reference types="node" />
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { describe, expect, it } from 'vitest'
import { handle as chatRoute } from '../tutor/chat'
import { handle as speakRoute } from '../tutor/speak'
import { handle as statusRoute } from '../tutor/status'
import { handle as transcribeRoute } from '../tutor/transcribe'
import {
  DEFAULT_CHAT_MODEL,
  DEFAULT_STT_MODEL,
  DEFAULT_TTS_MODEL,
  DEFAULT_TTS_VOICE,
} from './openrouter'
import {
  MAX_CHAT_BODY_CHARS,
  MAX_CHAT_RAW_BYTES,
  MAX_CHAT_TOKENS,
  MAX_SPEAK_CHARS,
  MAX_SPEAK_RAW_BYTES,
  UNCONFIGURED_MESSAGE,
  handleTutorChat,
  handleTutorSpeak,
  handleTutorStatus,
  handleTutorTranscribe,
  serveTutorNodeRequest,
} from './tutor'
import type { TutorDeps } from './tutor'

const encoder = new TextEncoder()
const noSleep = async () => undefined

const configuredEnv: Record<string, string | undefined> = {
  OPENROUTER_API_KEY: 'sk-or-secret-never-leak',
}

function makeReq(path: string, method = 'POST', body?: unknown, signal?: AbortSignal): Request {
  return new Request(`http://app${path}`, {
    method,
    headers: body !== undefined ? { 'content-type': 'application/json' } : undefined,
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    ...(signal !== undefined && { signal }),
  })
}

function sseResponse(lines: string[]): Response {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const line of lines) controller.enqueue(encoder.encode(line))
      controller.close()
    },
  })
  return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } })
}

describe('GET /api/tutor/status', () => {
  it('returns configured: false with defaults when no key is set', async () => {
    const res = await statusRoute(makeReq('/api/tutor/status', 'GET'), { env: {} })
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.json()).toEqual({
      configured: false,
      chatModel: DEFAULT_CHAT_MODEL,
      sttModel: DEFAULT_STT_MODEL,
      ttsModel: DEFAULT_TTS_MODEL,
      ttsVoice: DEFAULT_TTS_VOICE,
    })
  })

  it('returns configured: true with overridden models and never leaks the API key', async () => {
    const res = await handleTutorStatus(makeReq('/api/tutor/status', 'GET'), {
      env: {
        OPENROUTER_API_KEY: 'sk-or-super-secret-token',
        OPENROUTER_TUTOR_MODEL: 'google/gemini-2.5-pro',
        OPENROUTER_TTS_VOICE: 'gb_paul_neutral',
      },
    })
    expect(res.status).toBe(200)
    const raw = await res.text()
    expect(raw).not.toContain('sk-or-super-secret-token')
    expect(JSON.parse(raw)).toEqual({
      configured: true,
      chatModel: 'google/gemini-2.5-pro',
      sttModel: DEFAULT_STT_MODEL,
      ttsModel: DEFAULT_TTS_MODEL,
      ttsVoice: 'gb_paul_neutral',
    })
  })

  it('rejects non-GET methods with 405', async () => {
    const res = await handleTutorStatus(makeReq('/api/tutor/status', 'POST', {}), { env: {} })
    expect(res.status).toBe(405)
    expect(res.headers.get('allow')).toBe('GET')
  })
})

describe('POST /api/tutor/chat', () => {
  it('returns 503 unconfigured when OPENROUTER_API_KEY is absent', async () => {
    const res = await chatRoute(
      makeReq('/api/tutor/chat', 'POST', { messages: [{ role: 'user', content: 'Hi' }] }),
      { env: {} },
    )
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: UNCONFIGURED_MESSAGE, code: 'unconfigured' })
  })

  it('validates messages, tools, maxTokens, and temperature safely', async () => {
    const deps: TutorDeps = { env: configuredEnv, sleep: noSleep }

    expect((await handleTutorChat(makeReq('/api/tutor/chat', 'POST', '{bad json'), deps)).status).toBe(400)
    expect((await handleTutorChat(makeReq('/api/tutor/chat', 'POST', { messages: [] }), deps)).status).toBe(400)
    expect(
      (await handleTutorChat(makeReq('/api/tutor/chat', 'POST', { messages: [{ role: 'wizard', content: 'hi' }] }), deps))
        .status,
    ).toBe(400)
    expect(
      (
        await handleTutorChat(
          makeReq('/api/tutor/chat', 'POST', {
            messages: [{ role: 'user', content: 'hi' }],
            maxTokens: -5,
          }),
          deps,
        )
      ).status,
    ).toBe(400)
    expect(
      (
        await handleTutorChat(
          makeReq('/api/tutor/chat', 'POST', {
            messages: [{ role: 'user', content: 'hi' }],
            temperature: 3.5,
          }),
          deps,
        )
      ).status,
    ).toBe(400)
    expect(
      (
        await handleTutorChat(
          makeReq('/api/tutor/chat', 'POST', {
            messages: [{ role: 'user', content: 'hi' }],
            tools: [{ type: 'invalid', function: { name: 'x' } }],
          }),
          deps,
        )
      ).status,
    ).toBe(400)
  })

  it('caps maxTokens at 2048 and streams SSE chunks ending in [DONE]', async () => {
    let forwardedBody: Record<string, unknown> = {}

    const res = await chatRoute(
      makeReq('/api/tutor/chat', 'POST', {
        messages: [
          { role: 'system', content: 'Coach prompt' },
          { role: 'user', content: 'Why not Ba4?' },
          {
            role: 'assistant',
            content: null,
            tool_calls: [{ id: 'c1', type: 'function', function: { name: 'evaluate_move', arguments: '{"move":"Ba4"}' } }],
          },
          { role: 'tool', tool_call_id: 'c1', content: '{"evalCp":-40}' },
        ],
        tools: [{ type: 'function', function: { name: 'evaluate_move', description: 'Eval move' } }],
        maxTokens: 9999,
        temperature: 0.3,
      }),
      {
        env: configuredEnv,
        sleep: noSleep,
        fetch: async (_url, init) => {
          forwardedBody = JSON.parse(String(init?.body)) as Record<string, unknown>
          return sseResponse([
            'data: {"choices":[{"delta":{"content":"Bishop to a4 drops e4."},"finish_reason":"stop"}]}\n',
            'data: [DONE]\n',
          ])
        },
      },
    )

    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/event-stream')
    expect(forwardedBody.max_tokens).toBe(MAX_CHAT_TOKENS)
    expect(forwardedBody.model).toBe(DEFAULT_CHAT_MODEL)

    const text = await res.text()
    expect(text).toBe(
      `data: ${JSON.stringify({ type: 'text', text: 'Bishop to a4 drops e4.' })}\n\n` +
        `data: ${JSON.stringify({ type: 'finish', reason: 'stop' })}\n\n` +
        'data: [DONE]\n\n',
    )
  })
})

describe('POST /api/tutor/transcribe', () => {
  it('returns 503 unconfigured when OPENROUTER_API_KEY is absent', async () => {
    const res = await transcribeRoute(
      makeReq('/api/tutor/transcribe', 'POST', { data: 'UklGRg==', format: 'wav' }),
      { env: {} },
    )
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: UNCONFIGURED_MESSAGE, code: 'unconfigured' })
  })

  it('rejects empty audio, data-URI prefixes, invalid formats, and payloads over 15 MB', async () => {
    const deps: TutorDeps = { env: configuredEnv, sleep: noSleep }

    expect((await handleTutorTranscribe(makeReq('/api/tutor/transcribe', 'POST', { data: '', format: 'wav' }), deps)).status).toBe(400)
    expect(
      (
        await handleTutorTranscribe(
          makeReq('/api/tutor/transcribe', 'POST', { data: 'data:audio/wav;base64,UklGRg==', format: 'wav' }),
          deps,
        )
      ).status,
    ).toBe(400)
    expect(
      (await handleTutorTranscribe(makeReq('/api/tutor/transcribe', 'POST', { data: 'not*base64!', format: 'wav' }), deps))
        .status,
    ).toBe(400)
    expect(
      (await handleTutorTranscribe(makeReq('/api/tutor/transcribe', 'POST', { data: 'UklGRg==', format: 'exe' }), deps))
        .status,
    ).toBe(400)

    // > 15 MiB decoded bytes (~20 MiB base64)
    const oversized = 'A'.repeat(20 * 1024 * 1024 + 4)
    const tooBig = await handleTutorTranscribe(
      makeReq('/api/tutor/transcribe', 'POST', { data: oversized, format: 'wav' }),
      deps,
    )
    expect(tooBig.status).toBe(413)
  })

  it('forwards valid base64 audio and returns { text }', async () => {
    let forwardedBody: Record<string, unknown> = {}
    const res = await transcribeRoute(
      makeReq('/api/tutor/transcribe', 'POST', {
        data: 'UklGRiQA',
        format: 'WEBM',
        prompt: 'Italian Game',
        language: 'en',
      }),
      {
        env: configuredEnv,
        sleep: noSleep,
        fetch: async (_url, init) => {
          forwardedBody = JSON.parse(String(init?.body)) as Record<string, unknown>
          return new Response(JSON.stringify({ text: 'Show me knight g5.' }), { status: 200 })
        },
      },
    )

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ text: 'Show me knight g5.' })
    expect(forwardedBody).toEqual({
      model: DEFAULT_STT_MODEL,
      input_audio: { data: 'UklGRiQA', format: 'webm' },
      prompt: 'Italian Game',
      language: 'en',
    })
  })
})

describe('POST /api/tutor/speak', () => {
  it('returns 503 unconfigured when OPENROUTER_API_KEY is absent', async () => {
    const res = await speakRoute(makeReq('/api/tutor/speak', 'POST', { input: 'Hello coach.' }), { env: {} })
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: UNCONFIGURED_MESSAGE, code: 'unconfigured' })
  })

  it('rejects empty input, > 2000 chars, and invalid speed', async () => {
    const deps: TutorDeps = { env: configuredEnv, sleep: noSleep }

    expect((await handleTutorSpeak(makeReq('/api/tutor/speak', 'POST', { input: '   ' }), deps)).status).toBe(400)
    expect(
      (await handleTutorSpeak(makeReq('/api/tutor/speak', 'POST', { input: 'a'.repeat(MAX_SPEAK_CHARS + 1) }), deps))
        .status,
    ).toBe(400)
    expect(
      (await handleTutorSpeak(makeReq('/api/tutor/speak', 'POST', { input: 'Hello', speed: 10 }), deps)).status,
    ).toBe(400)
  })

  it('trims input, calls OpenRouter TTS with mp3, and returns audio/mpeg bytes', async () => {
    const mp3 = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0xaa, 0xbb])
    let forwardedBody: Record<string, unknown> = {}

    const res = await speakRoute(
      makeReq('/api/tutor/speak', 'POST', {
        input: '  Castle kingside now.  ',
        instructions: 'Encouraging coach.',
        speed: 1.0,
      }),
      {
        env: configuredEnv,
        sleep: noSleep,
        fetch: async (_url, init) => {
          forwardedBody = JSON.parse(String(init?.body)) as Record<string, unknown>
          return new Response(mp3, { status: 200, headers: { 'content-type': 'audio/mpeg' } })
        },
      },
    )

    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('audio/mpeg')
    expect(forwardedBody).toEqual({
      model: DEFAULT_TTS_MODEL,
      input: 'Castle kingside now.',
      voice: DEFAULT_TTS_VOICE,
      response_format: 'mp3',
      instructions: 'Encouraging coach.',
      speed: 1.0,
    })
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(mp3)
  })

  it('propagates upstream OpenRouter errors as JSON without leaking the key', async () => {
    const res = await handleTutorSpeak(makeReq('/api/tutor/speak', 'POST', { input: 'Hello.' }), {
      env: configuredEnv,
      sleep: noSleep,
      fetch: async () => new Response(JSON.stringify({ error: { message: 'insufficient credits' } }), { status: 402 }),
    })
    expect(res.status).toBe(402)
    const body = (await res.json()) as { error: string }
    expect(body.error).toContain('insufficient credits')
    expect(body.error).not.toContain('sk-or-secret')
  })
})

describe('serveTutorNodeRequest (Vite dev server bridge)', () => {
  it('handles status, SSE chat, transcribe, speak, and passes through non-tutor routes', async () => {
    const mp3 = new Uint8Array([0xff, 0xfb, 0x90, 0x64])
    const deps: TutorDeps = {
      env: configuredEnv,
      sleep: noSleep,
      fetch: async (url) => {
        const target = String(url)
        if (target.endsWith('/chat/completions')) {
          return sseResponse([
            'data: {"choices":[{"delta":{"content":"Play d4."},"finish_reason":"stop"}]}\n',
            'data: [DONE]\n',
          ])
        }
        if (target.endsWith('/audio/transcriptions')) {
          return new Response(JSON.stringify({ text: 'Play d4' }), { status: 200 })
        }
        return new Response(mp3, { status: 200, headers: { 'content-type': 'audio/mpeg' } })
      },
    }

    const server = createServer((req, res) => {
      void serveTutorNodeRequest(req, res, deps).then((handled) => {
        if (!handled) {
          res.statusCode = 404
          res.end('fallthrough')
        }
      })
    })

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as AddressInfo
    const base = `http://127.0.0.1:${port}`

    try {
      const other = await fetch(`${base}/other`)
      expect(other.status).toBe(404)
      expect(await other.text()).toBe('fallthrough')

      const status = await fetch(`${base}/api/tutor/status`)
      expect(status.status).toBe(200)
      expect(await status.json()).toMatchObject({ configured: true, chatModel: DEFAULT_CHAT_MODEL })

      const chat = await fetch(`${base}/api/tutor/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messages: [{ role: 'user', content: 'Best move?' }] }),
      })
      expect(chat.status).toBe(200)
      expect(chat.headers.get('content-type')).toContain('text/event-stream')
      expect(await chat.text()).toContain('data: {"type":"text","text":"Play d4."}\n\n')

      const stt = await fetch(`${base}/api/tutor/transcribe`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ data: 'UklGRg==', format: 'wav' }),
      })
      expect(stt.status).toBe(200)
      expect(await stt.json()).toEqual({ text: 'Play d4' })

      const tts = await fetch(`${base}/api/tutor/speak`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ input: 'Play d4.' }),
      })
      expect(tts.status).toBe(200)
      expect(tts.headers.get('content-type')).toBe('audio/mpeg')
      expect(new Uint8Array(await tts.arrayBuffer())).toEqual(mp3)
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  })

  it('enforces per-endpoint raw body byte limits and caps serialized tools size', async () => {
    const deps: TutorDeps = { env: configuredEnv, sleep: noSleep }

    // Web handler: /speak > MAX_SPEAK_RAW_BYTES returns 413 before JSON parsing
    const hugeSpeak = await handleTutorSpeak(
      makeReq('/api/tutor/speak', 'POST', JSON.stringify({ input: 'x'.repeat(MAX_SPEAK_RAW_BYTES + 128) })),
      deps,
    )
    expect(hugeSpeak.status).toBe(413)

    // Web handler: /chat > MAX_CHAT_RAW_BYTES returns 413 before JSON parsing
    const hugeChat = await handleTutorChat(
      makeReq('/api/tutor/chat', 'POST', JSON.stringify({ messages: [{ role: 'user', content: 'x'.repeat(MAX_CHAT_RAW_BYTES + 128) }] })),
      deps,
    )
    expect(hugeChat.status).toBe(413)

    // Web handler: /chat tools exceeding MAX_CHAT_BODY_CHARS returns 413
    const hugeTools = await handleTutorChat(
      makeReq('/api/tutor/chat', 'POST', {
        messages: [{ role: 'user', content: 'hi' }],
        tools: [
          {
            type: 'function',
            function: {
              name: 'huge_tool',
              description: 'd'.repeat(MAX_CHAT_BODY_CHARS + 100),
            },
          },
        ],
      }),
      deps,
    )
    expect(hugeTools.status).toBe(413)

    // Node dev bridge: /speak > MAX_SPEAK_RAW_BYTES returns 413 (not 22 MB)
    const server = createServer((req, res) => {
      void serveTutorNodeRequest(req, res, deps)
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as AddressInfo
    try {
      const nodeRes = await fetch(`http://127.0.0.1:${port}/api/tutor/speak`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ input: 'a'.repeat(MAX_SPEAK_RAW_BYTES + 64) }),
      })
      expect(nodeRes.status).toBe(413)
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  })

  it('cancels a pending SSE stream immediately when the HTTP client disconnects', async () => {
    let upstreamCancelled = false
    let handlerDone!: () => void
    const handlerFinished = new Promise<void>((resolve) => {
      handlerDone = resolve
    })

    const deps: TutorDeps = {
      env: configuredEnv,
      sleep: noSleep,
      fetch: async () => {
        let pulls = 0
        const stream = new ReadableStream<Uint8Array>({
          pull(ctrl) {
            pulls++
            if (pulls === 1) {
              ctrl.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"First chunk."}}]}\n'))
              return
            }
            return new Promise<void>(() => {
              // Hangs indefinitely until cancelled on client disconnect.
            })
          },
          cancel() {
            upstreamCancelled = true
          },
        })
        return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } })
      },
    }

    const server = createServer((req, res) => {
      void serveTutorNodeRequest(req, res, deps).finally(handlerDone)
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as AddressInfo

    try {
      const clientAbort = new AbortController()
      const res = await fetch(`http://127.0.0.1:${port}/api/tutor/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messages: [{ role: 'user', content: 'Stream forever' }] }),
        signal: clientAbort.signal,
      })
      expect(res.status).toBe(200)
      const reader = res.body?.getReader()
      expect(reader).toBeDefined()
      const first = await reader!.read()
      expect(new TextDecoder().decode(first.value)).toContain('First chunk.')

      // Disconnect mid-stream
      clientAbort.abort()
      await reader!.cancel().catch(() => undefined)

      await handlerFinished
      expect(upstreamCancelled).toBe(true)
    } finally {
      server.closeAllConnections()
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  })
})
