/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CHAT_MODEL,
  DEFAULT_REFERER,
  DEFAULT_STT_MODEL,
  DEFAULT_TITLE,
  DEFAULT_TTS_MODEL,
  DEFAULT_TTS_VOICE,
  OPENROUTER_CHAT_ENDPOINT,
  OPENROUTER_STT_ENDPOINT,
  OPENROUTER_TTS_ENDPOINT,
  OpenRouterError,
  resolveOpenRouterConfig,
  streamOpenRouterChat,
  synthesizeOpenRouterSpeech,
  transcribeOpenRouterAudio,
} from './openrouter'
import type { OpenRouterStreamChunk } from './openrouter'

const encoder = new TextEncoder()

function sseResponse(parts: string[], status = 200): Response {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const part of parts) controller.enqueue(encoder.encode(part))
      controller.close()
    },
  })
  return new Response(stream, {
    status,
    headers: { 'content-type': 'text/event-stream' },
  })
}

async function collect(gen: AsyncGenerator<OpenRouterStreamChunk>): Promise<OpenRouterStreamChunk[]> {
  const out: OpenRouterStreamChunk[] = []
  for await (const item of gen) out.push(item)
  return out
}

const noSleep = async () => undefined

describe('resolveOpenRouterConfig', () => {
  it('returns unconfigured defaults when env is empty', () => {
    expect(resolveOpenRouterConfig({})).toEqual({
      apiKey: undefined,
      configured: false,
      chatModel: DEFAULT_CHAT_MODEL,
      sttModel: DEFAULT_STT_MODEL,
      ttsModel: DEFAULT_TTS_MODEL,
      ttsVoice: DEFAULT_TTS_VOICE,
      referer: DEFAULT_REFERER,
      title: DEFAULT_TITLE,
    })
  })

  it('treats whitespace-only API keys as unconfigured and reads overrides', () => {
    expect(resolveOpenRouterConfig({ OPENROUTER_API_KEY: '   ' }).configured).toBe(false)
    expect(
      resolveOpenRouterConfig({
        OPENROUTER_API_KEY: ' sk-or-test ',
        OPENROUTER_TUTOR_MODEL: 'anthropic/claude-sonnet-4.5',
        OPENROUTER_STT_MODEL: 'openai/gpt-transcribe',
        OPENROUTER_TTS_MODEL: 'mistralai/voxtral-mini-tts-3-1',
        OPENROUTER_TTS_VOICE: 'gb_jane_neutral',
        OPENROUTER_REFERER: 'https://example.org',
        OPENROUTER_TITLE: 'Chesster Dev',
      }),
    ).toEqual({
      apiKey: 'sk-or-test',
      configured: true,
      chatModel: 'anthropic/claude-sonnet-4.5',
      sttModel: 'openai/gpt-transcribe',
      ttsModel: 'mistralai/voxtral-mini-tts-3-1',
      ttsVoice: 'gb_jane_neutral',
      referer: 'https://example.org',
      title: 'Chesster Dev',
    })
  })
})

describe('streamOpenRouterChat', () => {
  it('yields a finish error chunk without calling fetch when the API key is missing', async () => {
    let called = false
    const chunks = await collect(
      streamOpenRouterChat(
        { messages: [{ role: 'user', content: 'Why Bd3?' }] },
        {
          apiKey: '',
          fetch: async () => {
            called = true
            return new Response('')
          },
        },
      ),
    )
    expect(called).toBe(false)
    expect(chunks).toEqual([
      {
        type: 'finish',
        reason: 'error',
        error: 'No API key. Set OPENROUTER_API_KEY in .env or .env.local to enable the voice coach.',
      },
    ])
  })

  it('streams SSE text deltas across split chunks, ignores comments, and reports usage', async () => {
    let capturedUrl = ''
    let capturedHeaders: Record<string, string> = {}
    let capturedBody: Record<string, unknown> = {}

    const chunks = await collect(
      streamOpenRouterChat(
        {
          messages: [
            { role: 'system', content: 'You are a chess coach.' },
            { role: 'user', content: 'Why bishop to d3?' },
          ],
          model: 'anthropic/claude-sonnet-4.5',
          maxTokens: 512,
          temperature: 0.4,
        },
        {
          apiKey: 'sk-or-secret',
          referer: 'https://chesster.app',
          title: 'Chesster',
          fetch: async (input, init) => {
            capturedUrl = String(input)
            capturedHeaders = init?.headers as Record<string, string>
            capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>
            return sseResponse([
              ': OPENROUTER PROCESSING\r\n\r\n',
              'data: {"choices":[{"delta":{"content":"Bishop to d3 "}}]}\r\n',
              'data: {"choices":[{"delta":{"con',
              'tent":"protects e4."},"finish_reason":"stop"}]}\n',
              'data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":120,"completion_tokens":14,"prompt_tokens_details":{"cached_tokens":80,"cache_write_tokens":20},"cost":0.0004}}\n',
              'data: [DONE]\n',
            ])
          },
        },
      ),
    )

    expect(capturedUrl).toBe(OPENROUTER_CHAT_ENDPOINT)
    expect(capturedHeaders).toEqual({
      Authorization: 'Bearer sk-or-secret',
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://chesster.app',
      'X-Title': 'Chesster',
    })
    expect(capturedBody).toMatchObject({
      model: 'anthropic/claude-sonnet-4.5',
      max_tokens: 512,
      temperature: 0.4,
      stream: true,
      cache_control: { type: 'ephemeral' },
    })
    expect(capturedBody.tools).toBeUndefined()

    expect(chunks).toEqual([
      { type: 'text', text: 'Bishop to d3 ' },
      { type: 'text', text: 'protects e4.' },
      {
        type: 'finish',
        reason: 'stop',
        usage: {
          inputTokens: 120,
          outputTokens: 14,
          cachedTokens: 80,
          cacheWriteTokens: 20,
          cost: 0.0004,
        },
      },
    ])
  })

  it('reassembles multi-chunk tool_calls across indices in sorted order', async () => {
    const chunks = await collect(
      streamOpenRouterChat(
        {
          messages: [{ role: 'user', content: 'Compare Ba4 and Bd3.' }],
          tools: [
            {
              type: 'function',
              function: {
                name: 'compare_moves',
                description: 'Compare candidate moves',
                parameters: { type: 'object', properties: { moves: { type: 'array' } } },
              },
            },
          ],
        },
        {
          apiKey: 'sk-or-test',
          fetch: async (_url, init) => {
            const body = JSON.parse(String(init?.body)) as { tools?: unknown[] }
            expect(body.tools).toHaveLength(1)
            return sseResponse([
              'data: {"choices":[{"delta":{"tool_calls":[{"index":1,"id":"call_2","function":{"name":"draw_board_marks","arguments":"{\\"arrows\\":"}}]}}]}\n',
              'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","function":{"name":"compare_moves","arguments":"{\\"moves\\":[\\"Ba4\\","}}]}}]}\n',
              'data: {"choices":[{"delta":{"tool_calls":[{"index":1,"function":{"arguments":"[]}"}}]}}]}\n',
              'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"\\"Bd3\\"]}"}}]}}]}\n',
              'data: {"choices":[{"delta":{},"finish_reason":"tool_calls"}]}\n',
              'data: [DONE]\n',
            ])
          },
        },
      ),
    )

    expect(chunks).toEqual([
      { type: 'tool_call', id: 'call_1', name: 'compare_moves', arguments: '{"moves":["Ba4","Bd3"]}' },
      { type: 'tool_call', id: 'call_2', name: 'draw_board_marks', arguments: '{"arrows":[]}' },
      { type: 'finish', reason: 'tool_calls' },
    ])
  })

  it('retries 429 (honoring capped Retry-After) and 500 with exponential backoff', async () => {
    const waits: number[] = []
    let calls = 0

    const chunks = await collect(
      streamOpenRouterChat(
        { messages: [{ role: 'user', content: 'Hi' }] },
        {
          apiKey: 'sk-or-test',
          sleep: async (ms) => {
            waits.push(ms)
          },
          fetch: async () => {
            calls++
            if (calls === 1) {
              return new Response(JSON.stringify({ error: { message: 'rate limited' } }), {
                status: 429,
                headers: { 'retry-after': '120' },
              })
            }
            if (calls === 2) {
              return new Response(JSON.stringify({ error: { message: 'upstream down' } }), { status: 500 })
            }
            return sseResponse([
              'data: {"choices":[{"delta":{"content":"Recovered."},"finish_reason":"stop"}]}\n',
              'data: [DONE]\n',
            ])
          },
        },
      ),
    )

    expect(calls).toBe(3)
    expect(waits).toEqual([60_000, 2_000])
    expect(chunks).toEqual([
      { type: 'text', text: 'Recovered.' },
      { type: 'finish', reason: 'stop' },
    ])
  })

  it('does not retry non-passing 4xx errors', async () => {
    let calls = 0
    const chunks = await collect(
      streamOpenRouterChat(
        { messages: [{ role: 'user', content: 'Hi' }] },
        {
          apiKey: 'sk-or-test',
          sleep: noSleep,
          fetch: async () => {
            calls++
            return new Response(JSON.stringify({ error: { message: 'Invalid model' } }), { status: 400 })
          },
        },
      ),
    )
    expect(calls).toBe(1)
    expect(chunks).toEqual([
      { type: 'finish', reason: 'error', error: 'OpenRouter could not answer (400): Invalid model' },
    ])
  })

  it('retries once on a mid-stream passing error before output, and stops if output was already emitted', async () => {
    let calls = 0
    const recovered = await collect(
      streamOpenRouterChat(
        { messages: [{ role: 'user', content: 'Hi' }] },
        {
          apiKey: 'sk-or-test',
          sleep: noSleep,
          fetch: async () => {
            calls++
            if (calls === 1) {
              return sseResponse(['data: {"error":{"code":502,"message":"provider reset"}}\n'])
            }
            return sseResponse([
              'data: {"choices":[{"delta":{"content":"Clean reply."},"finish_reason":"stop"}]}\n',
              'data: [DONE]\n',
            ])
          },
        },
      ),
    )
    expect(calls).toBe(2)
    expect(recovered).toEqual([
      { type: 'text', text: 'Clean reply.' },
      { type: 'finish', reason: 'stop' },
    ])

    let callsAfterText = 0
    const partial = await collect(
      streamOpenRouterChat(
        { messages: [{ role: 'user', content: 'Hi' }] },
        {
          apiKey: 'sk-or-test',
          sleep: noSleep,
          fetch: async () => {
            callsAfterText++
            return sseResponse([
              'data: {"choices":[{"delta":{"content":"Start..."}}]}\n',
              'data: {"error":{"code":500,"message":"mid-stream crash"}}\n',
            ])
          },
        },
      ),
    )
    expect(callsAfterText).toBe(1)
    expect(partial).toEqual([
      { type: 'text', text: 'Start...' },
      { type: 'finish', reason: 'error', error: 'OpenRouter could not finish the reply (500): mid-stream crash' },
    ])
  })

  it('handles pre-aborted signal and abort during retry sleep cleanly', async () => {
    const preAborted = new AbortController()
    preAborted.abort()
    let fetchCalled = false
    const out1 = await collect(
      streamOpenRouterChat(
        { messages: [{ role: 'user', content: 'Hi' }] },
        {
          apiKey: 'sk-or-test',
          fetch: async () => {
            fetchCalled = true
            return new Response('')
          },
        },
        preAborted.signal,
      ),
    )
    expect(fetchCalled).toBe(false)
    expect(out1).toEqual([{ type: 'finish', reason: 'error', error: 'The request was cancelled.' }])

    const sleepAbort = new AbortController()
    let calls = 0
    const out2 = await collect(
      streamOpenRouterChat(
        { messages: [{ role: 'user', content: 'Hi' }] },
        {
          apiKey: 'sk-or-test',
          fetch: async () => {
            calls++
            return new Response('rate limit', { status: 429 })
          },
          sleep: async (_ms, sig) => {
            expect(sig).toBe(sleepAbort.signal)
            sleepAbort.abort()
          },
        },
        sleepAbort.signal,
      ),
    )
    expect(calls).toBe(1)
    expect(out2).toEqual([{ type: 'finish', reason: 'error', error: 'The request was cancelled.' }])
  })

  it('detects content_filter and raw <tool_call> markup leaked in prose', async () => {
    const filtered = await collect(
      streamOpenRouterChat(
        { messages: [{ role: 'user', content: 'Hi' }] },
        {
          apiKey: 'sk-or-test',
          fetch: async () =>
            sseResponse([
              'data: {"choices":[{"delta":{},"finish_reason":"content_filter"}]}\n',
              'data: [DONE]\n',
            ]),
        },
      ),
    )
    expect(filtered).toEqual([
      { type: 'finish', reason: 'error', error: 'The reply was blocked by a content filter.' },
    ])

    const leaked = await collect(
      streamOpenRouterChat(
        { messages: [{ role: 'user', content: 'Hi' }] },
        {
          apiKey: 'sk-or-test',
          fetch: async () =>
            sseResponse([
              'data: {"choices":[{"delta":{"content":"Let me check <tool_call>eval</tool_call>"},"finish_reason":"stop"}]}\n',
              'data: [DONE]\n',
            ]),
        },
      ),
    )
    expect(leaked).toEqual([
      { type: 'text', text: 'Let me check <tool_call>eval</tool_call>' },
      { type: 'finish', reason: 'tool_call_as_text' },
    ])
  })

  it('aborts an active SSE stream when signal fires mid-reply', async () => {
    const controller = new AbortController()
    const gen = streamOpenRouterChat(
      { messages: [{ role: 'user', content: 'Explain the fork.' }] },
      {
        apiKey: 'sk-or-test',
        fetch: async (_url, init) => {
          let readCount = 0
          const stream = new ReadableStream<Uint8Array>({
            pull(streamCtrl) {
              readCount++
              if (readCount === 1) {
                streamCtrl.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"Knight to f6."}}]}\n'))
                return
              }
              return new Promise((_resolve, reject) => {
                init?.signal?.addEventListener(
                  'abort',
                  () => reject(new DOMException('Aborted', 'AbortError')),
                  { once: true },
                )
              })
            },
          })
          return new Response(stream, { status: 200 })
        },
      },
      controller.signal,
    )

    const first = await gen.next()
    expect(first.value).toEqual({ type: 'text', text: 'Knight to f6.' })
    controller.abort()
    const second = await gen.next()
    expect(second.value).toEqual({ type: 'finish', reason: 'error', error: 'The request was cancelled.' })
    const done = await gen.next()
    expect(done.done).toBe(true)
  })

  it('cancels and releases the upstream SSE reader when the consumer exits early', async () => {
    let cancelled = false
    const stream = new ReadableStream<Uint8Array>({
      start(ctrl) {
        ctrl.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"First."}}]}\n'))
        ctrl.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"Second."}}]}\n'))
      },
      cancel() {
        cancelled = true
      },
    })

    const gen = streamOpenRouterChat(
      { messages: [{ role: 'user', content: 'Hi' }] },
      {
        apiKey: 'sk-or-test',
        fetch: async () => new Response(stream, { status: 200 }),
      },
    )

    const first = await gen.next()
    expect(first.value).toEqual({ type: 'text', text: 'First.' })
    await gen.return(undefined)
    expect(cancelled).toBe(true)
    expect(stream.locked).toBe(false)
  })

  it('cancels a pending SSE reader immediately on abort even if upstream ignores init.signal', async () => {
    const controller = new AbortController()
    let cancelled = false
    let readCount = 0
    const stream = new ReadableStream<Uint8Array>({
      pull(ctrl) {
        readCount++
        if (readCount === 1) {
          ctrl.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"Waiting..."}}]}\n'))
          return
        }
        return new Promise<void>(() => {
          // Intentionally never resolves on its own.
        })
      },
      cancel() {
        cancelled = true
      },
    })

    const gen = streamOpenRouterChat(
      { messages: [{ role: 'user', content: 'Hi' }] },
      {
        apiKey: 'sk-or-test',
        fetch: async () => new Response(stream, { status: 200 }),
      },
      controller.signal,
    )

    expect((await gen.next()).value).toEqual({ type: 'text', text: 'Waiting...' })
    const pending = gen.next()
    controller.abort()
    expect((await pending).value).toEqual({ type: 'finish', reason: 'error', error: 'The request was cancelled.' })
    expect(cancelled).toBe(true)
    expect(stream.locked).toBe(false)
  })
})

describe('transcribeOpenRouterAudio', () => {
  it('throws 503 unconfigured OpenRouterError when API key is missing', async () => {
    await expect(
      transcribeOpenRouterAudio({ data: 'UklGRg==', format: 'wav' }, { apiKey: undefined }),
    ).rejects.toMatchObject({ status: 503, code: 'unconfigured' })
  })

  it('sends base64 JSON payload under input_audio and returns transcript + usage', async () => {
    let capturedUrl = ''
    let capturedHeaders: Record<string, string> = {}
    let capturedBody: Record<string, unknown> = {}

    const result = await transcribeOpenRouterAudio(
      {
        data: 'UklGRiQA',
        format: 'webm',
        prompt: 'Italian Game, Two Knights Defense, Fried Liver',
        language: 'en',
      },
      {
        apiKey: 'sk-or-stt',
        fetch: async (input, init) => {
          capturedUrl = String(input)
          capturedHeaders = init?.headers as Record<string, string>
          capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>
          return new Response(
            JSON.stringify({
              text: 'Why knight to g5 here?',
              usage: { seconds: 2.4, total_tokens: 45, cost: 0.00024 },
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          )
        },
      },
    )

    expect(capturedUrl).toBe(OPENROUTER_STT_ENDPOINT)
    expect(capturedHeaders).toMatchObject({
      Authorization: 'Bearer sk-or-stt',
      'Content-Type': 'application/json',
      'HTTP-Referer': DEFAULT_REFERER,
      'X-Title': DEFAULT_TITLE,
    })
    expect(capturedBody).toEqual({
      model: DEFAULT_STT_MODEL,
      input_audio: { data: 'UklGRiQA', format: 'webm' },
      prompt: 'Italian Game, Two Knights Defense, Fried Liver',
      language: 'en',
    })
    expect(result).toEqual({
      text: 'Why knight to g5 here?',
      usage: { seconds: 2.4, totalTokens: 45, cost: 0.00024 },
    })
  })

  it('retries 502 and propagates non-passing 400 errors', async () => {
    let calls = 0
    const res = await transcribeOpenRouterAudio(
      { data: 'UklGRg==', format: 'wav' },
      {
        apiKey: 'sk-or-stt',
        sleep: noSleep,
        fetch: async () => {
          calls++
          if (calls === 1) return new Response('gateway error', { status: 502 })
          return new Response(JSON.stringify({ text: 'Castle kingside.' }), { status: 200 })
        },
      },
    )
    expect(calls).toBe(2)
    expect(res.text).toBe('Castle kingside.')

    await expect(
      transcribeOpenRouterAudio(
        { data: 'UklGRg==', format: 'wav' },
        {
          apiKey: 'sk-or-stt',
          sleep: noSleep,
          fetch: async () => new Response(JSON.stringify({ error: { message: 'bad audio' } }), { status: 400 }),
        },
      ),
    ).rejects.toSatisfy((err: unknown) => err instanceof OpenRouterError && err.status === 400 && err.message.includes('bad audio'))
  })
})

describe('synthesizeOpenRouterSpeech', () => {
  it('throws 503 unconfigured OpenRouterError when API key is missing', async () => {
    await expect(synthesizeOpenRouterSpeech({ input: 'Hello.' }, {})).rejects.toMatchObject({
      status: 503,
      code: 'unconfigured',
    })
  })

  it('omits unsupported instructions/speed on default ElevenLabs v4 Turbo and forwards them for OpenAI TTS', async () => {
    const mp3Bytes = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00, 0x01, 0x02])
    let capturedUrl = ''
    let capturedBody: Record<string, unknown> = {}

    const audio = await synthesizeOpenRouterSpeech(
      {
        input: 'Bishop to d3 defends e4.',
        instructions: 'Warm and crisp chess coach.',
        speed: 1.05,
      },
      {
        apiKey: 'sk-or-tts',
        fetch: async (input, init) => {
          capturedUrl = String(input)
          capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>
          return new Response(mp3Bytes, {
            status: 200,
            headers: { 'content-type': 'audio/mpeg' },
          })
        },
      },
    )

    expect(capturedUrl).toBe(OPENROUTER_TTS_ENDPOINT)
    expect(capturedBody).toEqual({
      model: DEFAULT_TTS_MODEL,
      input: 'Bishop to d3 defends e4.',
      voice: DEFAULT_TTS_VOICE,
      response_format: 'mp3',
    })
    expect(new Uint8Array(audio)).toEqual(mp3Bytes)

    let openaiBody: Record<string, unknown> = {}
    await synthesizeOpenRouterSpeech(
      {
        model: 'openai/gpt-4o-mini-tts',
        voice: 'alloy',
        input: 'Bishop to d3 defends e4.',
        instructions: 'Warm and crisp chess coach.',
        speed: 1.05,
      },
      {
        apiKey: 'sk-or-tts',
        fetch: async (_input, init) => {
          openaiBody = JSON.parse(String(init?.body)) as Record<string, unknown>
          return new Response(mp3Bytes, {
            status: 200,
            headers: { 'content-type': 'audio/mpeg' },
          })
        },
      },
    )

    expect(openaiBody).toEqual({
      model: 'openai/gpt-4o-mini-tts',
      input: 'Bishop to d3 defends e4.',
      voice: 'alloy',
      response_format: 'mp3',
      instructions: 'Warm and crisp chess coach.',
      speed: 1.05,
    })
  })

  it('retries 429 and propagates upstream errors or empty audio failures', async () => {
    let calls = 0
    const audio = await synthesizeOpenRouterSpeech(
      { input: 'Knight f6.' },
      {
        apiKey: 'sk-or-tts',
        sleep: noSleep,
        fetch: async () => {
          calls++
          if (calls === 1) return new Response('slow down', { status: 429, headers: { 'retry-after': '1' } })
          return new Response(new Uint8Array([0xff, 0xfb, 0x90]), {
            status: 200,
            headers: { 'content-type': 'audio/mpeg' },
          })
        },
      },
    )
    expect(calls).toBe(2)
    expect(audio.byteLength).toBe(3)

    await expect(
      synthesizeOpenRouterSpeech(
        { input: 'Knight f6.' },
        {
          apiKey: 'sk-or-tts',
          sleep: noSleep,
          fetch: async () => new Response(JSON.stringify({ error: { message: 'unknown voice' } }), { status: 400 }),
        },
      ),
    ).rejects.toSatisfy(
      (err: unknown) => err instanceof OpenRouterError && err.status === 400 && err.message.includes('unknown voice'),
    )

    await expect(
      synthesizeOpenRouterSpeech(
        { input: 'Knight f6.' },
        {
          apiKey: 'sk-or-tts',
          sleep: noSleep,
          fetch: async () => new Response(new Uint8Array([]), { status: 200, headers: { 'content-type': 'audio/mpeg' } }),
        },
      ),
    ).rejects.toSatisfy((err: unknown) => err instanceof OpenRouterError && err.status === 502)
  })
})
