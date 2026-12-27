/**
 * Zero-dependency OpenRouter client for Chesster's voice-first chess coach:
 * - Chat Completions SSE streaming with multi-chunk tool_call assembly and passing-error retries
 * - Audio Transcriptions (STT) via JSON base64 `input_audio: { data, format }`
 * - Audio Speech (TTS) returning raw MP3 bytes
 *
 * Adapted from the SSE streaming & retry architecture of davidadel66/evie.
 */

export const OPENROUTER_CHAT_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions'
export const OPENROUTER_STT_ENDPOINT = 'https://openrouter.ai/api/v1/audio/transcriptions'
export const OPENROUTER_TTS_ENDPOINT = 'https://openrouter.ai/api/v1/audio/speech'

export const DEFAULT_CHAT_MODEL = 'google/gemini-4-hydrogen'
export const DEFAULT_STT_MODEL = 'openai/gpt-transcribe'
export const DEFAULT_TTS_MODEL = 'elevenlabs/eleven-v4-turbo'
export const DEFAULT_TTS_VOICE = 'george'
export const DEFAULT_REFERER = 'https://chesster.app'
export const DEFAULT_TITLE = 'Chesster'
export const DEFAULT_MAX_TOKENS = 1024

const DEFAULT_RETRIES = 3
const LONGEST_WAIT_MS = 60_000
const CALL_MARKUP = ['<tool_call>']

export interface OpenRouterConfig {
  apiKey: string | undefined
  configured: boolean
  chatModel: string
  sttModel: string
  ttsModel: string
  ttsVoice: string
  referer: string
  title: string
}

export interface OpenRouterClientOptions {
  apiKey?: string
  referer?: string
  title?: string
  fetch?: typeof globalThis.fetch
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
  now?: () => number
  maxRetries?: number
}

export interface OpenRouterUsage {
  inputTokens: number
  outputTokens: number
  cachedTokens?: number
  cacheWriteTokens?: number
  cost?: number
}

export type OpenRouterStreamChunk =
  | { type: 'text'; text: string }
  | { type: 'tool_call'; id: string; name: string; arguments: string }
  | { type: 'finish'; reason: string; error?: string; usage?: OpenRouterUsage }

export interface OpenRouterToolCall {
  id: string
  type: 'function'
  function: {
    name: string
    arguments: string
  }
}

export type OpenRouterMessage =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string | Array<Record<string, unknown>> }
  | { role: 'assistant'; content?: string | null; tool_calls?: OpenRouterToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string; name?: string }

export interface OpenRouterToolSpec {
  type: 'function'
  function: {
    name: string
    description?: string
    parameters?: Record<string, unknown>
  }
}

export interface OpenRouterChatRequest {
  messages: OpenRouterMessage[]
  tools?: OpenRouterToolSpec[]
  model?: string
  maxTokens?: number
  temperature?: number
  stop?: string[]
}

export const AUDIO_FORMATS = ['wav', 'mp3', 'flac', 'm4a', 'ogg', 'webm', 'aac'] as const
export type OpenRouterAudioFormat = (typeof AUDIO_FORMATS)[number]

export interface OpenRouterTranscribeRequest {
  data: string
  format: OpenRouterAudioFormat
  model?: string
  prompt?: string
  language?: string
}

export interface OpenRouterTranscribeResult {
  text: string
  usage?: {
    seconds?: number
    totalTokens?: number
    cost?: number
  }
}

export interface OpenRouterSpeechRequest {
  input: string
  model?: string
  voice?: string
  responseFormat?: 'mp3' | 'pcm' | 'wav' | 'opus' | 'flac'
  instructions?: string
  speed?: number
}

export class OpenRouterError extends Error {
  status: number
  code?: string

  constructor(message: string, status = 502, code?: string) {
    super(message)
    this.name = 'OpenRouterError'
    this.status = status
    if (code !== undefined) this.code = code
  }
}

/** Reads OpenRouter settings and defaults from an env map. Never logs or leaks the key. */
export function resolveOpenRouterConfig(env: Record<string, string | undefined> = process.env): OpenRouterConfig {
  const apiKey = trimmed(env.OPENROUTER_API_KEY)
  return {
    apiKey,
    configured: apiKey !== undefined,
    chatModel: trimmed(env.OPENROUTER_TUTOR_MODEL) ?? DEFAULT_CHAT_MODEL,
    sttModel: trimmed(env.OPENROUTER_STT_MODEL) ?? DEFAULT_STT_MODEL,
    ttsModel: trimmed(env.OPENROUTER_TTS_MODEL) ?? DEFAULT_TTS_MODEL,
    ttsVoice: trimmed(env.OPENROUTER_TTS_VOICE) ?? DEFAULT_TTS_VOICE,
    referer: trimmed(env.OPENROUTER_REFERER) ?? DEFAULT_REFERER,
    title: trimmed(env.OPENROUTER_TITLE) ?? DEFAULT_TITLE,
  }
}

/**
 * Streams a chat completion from OpenRouter, reassembling multi-chunk tool calls and
 * retrying transient faults (408/429/5xx, network failures, or pre-output mid-stream errors).
 */
export async function* streamOpenRouterChat(
  request: OpenRouterChatRequest,
  options: OpenRouterClientOptions,
  signal?: AbortSignal,
): AsyncGenerator<OpenRouterStreamChunk> {
  const apiKey = trimmed(options.apiKey)
  if (!apiKey) {
    yield failed('No API key. Set OPENROUTER_API_KEY in .env or .env.local to enable the voice coach.')
    return
  }

  const send = options.fetch ?? globalThis.fetch
  const sleep = options.sleep ?? wait
  const now = options.now ?? Date.now
  const maxRetries = options.maxRetries ?? DEFAULT_RETRIES

  const model = trimmed(request.model) ?? DEFAULT_CHAT_MODEL
  const body = buildChatBody(request, model)
  const init: RequestInit = {
    method: 'POST',
    headers: buildHeaders(apiKey, options),
    body: JSON.stringify(body),
    ...(signal !== undefined && { signal }),
  }

  let problem: OpenRouterStreamChunk | undefined
  let delay = 0
  let askedAgain = false

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (attempt > 0) await sleep(delay, signal)
    if (signal?.aborted) break

    let response: Response
    try {
      response = await send(OPENROUTER_CHAT_ENDPOINT, init)
    } catch (cause) {
      if (signal?.aborted) break
      problem = failed(`OpenRouter could not be reached: ${causeMessage(cause)}`)
      delay = waitBefore(attempt)
      continue
    }

    if (!response.ok) {
      problem = failed(`OpenRouter could not answer (${response.status}): ${await errorMessage(response)}`)
      if (!passes(response.status)) break
      delay = retryAfter(response, now) ?? waitBefore(attempt)
      continue
    }

    let passedOn = false
    let sendAgain = false
    for await (const chunk of readReply(response, signal)) {
      if (chunk.type !== 'again') {
        passedOn = true
        yield chunk
        continue
      }
      if (signal?.aborted) {
        yield failed('The request was cancelled.')
        return
      }
      if (passedOn || askedAgain) {
        yield chunk.failure
        return
      }
      problem = chunk.failure
      askedAgain = true
      sendAgain = true
      break
    }

    if (!sendAgain) return
    delay = waitBefore(attempt)
  }

  if (signal?.aborted) yield failed('The request was cancelled.')
  else if (problem) yield problem
  else yield failed('OpenRouter ended with neither a reply nor a failure.')
}

/**
 * Transcribes base64-encoded audio via OpenRouter's Speech-to-Text endpoint.
 * Retries transient faults (408/429/5xx and network errors).
 */
export async function transcribeOpenRouterAudio(
  request: OpenRouterTranscribeRequest,
  options: OpenRouterClientOptions,
  signal?: AbortSignal,
): Promise<OpenRouterTranscribeResult> {
  const apiKey = trimmed(options.apiKey)
  if (!apiKey) {
    throw new OpenRouterError('Set OPENROUTER_API_KEY in .env or .env.local to enable the voice coach.', 503, 'unconfigured')
  }

  const payload: Record<string, unknown> = {
    model: trimmed(request.model) ?? DEFAULT_STT_MODEL,
    input_audio: {
      data: request.data,
      format: request.format,
    },
  }
  if (request.language) payload.language = request.language
  if (request.prompt) payload.prompt = request.prompt

  const response = await fetchWithRetry(
    OPENROUTER_STT_ENDPOINT,
    {
      method: 'POST',
      headers: buildHeaders(apiKey, options),
      body: JSON.stringify(payload),
      ...(signal !== undefined && { signal }),
    },
    options,
    signal,
  )

  let parsed: unknown
  try {
    parsed = await response.json()
  } catch {
    throw new OpenRouterError('OpenRouter returned malformed JSON for transcription.', 502)
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new OpenRouterError('OpenRouter returned an unexpected transcription response.', 502)
  }

  const record = parsed as {
    text?: unknown
    usage?: { seconds?: unknown; total_tokens?: unknown; cost?: unknown }
  }
  if (typeof record.text !== 'string') {
    throw new OpenRouterError('OpenRouter transcription response was missing text.', 502)
  }

  const usage = parseSttUsage(record.usage)
  return usage ? { text: record.text, usage } : { text: record.text }
}

/** Whether a TTS model slug accepts the top-level `instructions` delivery parameter on OpenRouter. */
export function supportsSpeechInstructions(model: string): boolean {
  const lower = model.toLowerCase()
  return lower.startsWith('openai/') || lower.startsWith('google/gemini')
}

/** Whether a TTS model slug accepts the top-level `speed` multiplier on OpenRouter. */
export function supportsSpeechSpeed(model: string): boolean {
  const lower = model.toLowerCase()
  if (lower.startsWith('elevenlabs/eleven-v4')) return false
  if (lower.startsWith('heygen/')) return false
  return true
}

/**
 * Synthesizes speech audio via OpenRouter's Text-to-Speech endpoint and returns raw audio bytes.
 * Retries transient faults (408/429/5xx and network errors).
 */
export async function synthesizeOpenRouterSpeech(
  request: OpenRouterSpeechRequest,
  options: OpenRouterClientOptions,
  signal?: AbortSignal,
): Promise<ArrayBuffer> {
  const apiKey = trimmed(options.apiKey)
  if (!apiKey) {
    throw new OpenRouterError('Set OPENROUTER_API_KEY in .env or .env.local to enable the voice coach.', 503, 'unconfigured')
  }

  const model = trimmed(request.model) ?? DEFAULT_TTS_MODEL
  const payload: Record<string, unknown> = {
    model,
    input: request.input,
    voice: trimmed(request.voice) ?? DEFAULT_TTS_VOICE,
    response_format: request.responseFormat ?? 'mp3',
  }
  if (request.instructions && supportsSpeechInstructions(model)) {
    payload.instructions = request.instructions
  }
  if (request.speed !== undefined && supportsSpeechSpeed(model)) {
    payload.speed = request.speed
  }

  const response = await fetchWithRetry(
    OPENROUTER_TTS_ENDPOINT,
    {
      method: 'POST',
      headers: buildHeaders(apiKey, options),
      body: JSON.stringify(payload),
      ...(signal !== undefined && { signal }),
    },
    options,
    signal,
  )

  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) {
    const msg = await errorMessage(response)
    throw new OpenRouterError(`OpenRouter TTS returned an error payload: ${msg}`, 502)
  }

  const audio = await response.arrayBuffer()
  if (audio.byteLength === 0) {
    throw new OpenRouterError('OpenRouter returned empty speech audio.', 502)
  }
  return audio
}

// ---- Request building -------------------------------------------------------------

function buildHeaders(apiKey: string, options: OpenRouterClientOptions): Record<string, string> {
  return {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    'HTTP-Referer': trimmed(options.referer) ?? DEFAULT_REFERER,
    'X-Title': trimmed(options.title) ?? DEFAULT_TITLE,
  }
}

function buildChatBody(request: OpenRouterChatRequest, model: string): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model,
    max_tokens: request.maxTokens ?? DEFAULT_MAX_TOKENS,
    messages: request.messages,
    stream: true,
  }
  if (request.tools && request.tools.length > 0) {
    body.tools = request.tools
  }
  if (request.temperature !== undefined) {
    body.temperature = request.temperature
  }
  if (request.stop && request.stop.length > 0) {
    body.stop = request.stop
  }
  if (model.startsWith('anthropic/')) {
    body.cache_control = { type: 'ephemeral' }
  }
  return body
}

// ---- SSE streaming reply parser ---------------------------------------------------

type WireChunk = {
  error?: { code?: number | string; message?: string }
  choices?: {
    delta?: {
      content?: string | null
      tool_calls?: { index?: number; id?: string; function?: { name?: string; arguments?: string } }[]
    }
    finish_reason?: string | null
  }[]
  usage?: {
    prompt_tokens?: number
    completion_tokens?: number
    prompt_tokens_details?: { cached_tokens?: number; cache_write_tokens?: number } | null
    cost?: number | null
  }
}

type Again = { type: 'again'; failure: OpenRouterStreamChunk }
const again = (failure: OpenRouterStreamChunk): Again => ({ type: 'again', failure })

const failed = (error: string): OpenRouterStreamChunk => ({
  type: 'finish',
  reason: 'error',
  error,
})

function callWrittenAsText(text: string): boolean {
  const prose = text.replace(/(```|~~~)[\s\S]*?\1/g, '').replace(/(`+)[^\n]*?\1/g, '')
  return CALL_MARKUP.some((tag) => prose.includes(tag))
}

async function* readReply(
  response: Response,
  signal?: AbortSignal,
): AsyncGenerator<OpenRouterStreamChunk | Again> {
  const calls = new Map<number, { id: string; name: string; arguments: string }>()
  let finishReason: string | undefined
  let usage: OpenRouterUsage | undefined
  let replyText = ''

  const chunks = wireChunks(response, signal)
  try {
    while (true) {
      let chunk: WireChunk
      try {
        const next = await chunks.next()
        if (next.done) break
        chunk = next.value
      } catch (cause) {
        if (signal?.aborted) {
          yield failed('The request was cancelled.')
          return
        }
        if (finishReason !== undefined) break
        yield again(failed(`The connection to OpenRouter was lost: ${causeMessage(cause)}`))
        return
      }

      if (chunk.error) {
        await chunks.return(undefined)
        const code = chunk.error.code ?? 'unknown'
        const status = Number(chunk.error.code)
        const failure = failed(
          `OpenRouter could not finish the reply (${code}): ${chunk.error.message ?? 'no reason given'}`,
        )
        yield chunk.error.code == null || passes(status) ? again(failure) : failure
        return
      }

      const choice = chunk.choices?.[0]
      if (choice?.delta?.content) {
        replyText += choice.delta.content
        yield { type: 'text', text: choice.delta.content }
      }

      for (const piece of choice?.delta?.tool_calls ?? []) {
        const index = typeof piece.index === 'number' ? piece.index : 0
        const call = calls.get(index) ?? { id: '', name: '', arguments: '' }
        if (piece.id) call.id = piece.id
        if (piece.function?.name) call.name = piece.function.name
        call.arguments += piece.function?.arguments ?? ''
        calls.set(index, call)
      }

      if (choice?.finish_reason) finishReason = choice.finish_reason

      if (chunk.usage) {
        const cached = chunk.usage.prompt_tokens_details?.cached_tokens
        const written = chunk.usage.prompt_tokens_details?.cache_write_tokens
        usage = {
          inputTokens: chunk.usage.prompt_tokens ?? 0,
          outputTokens: chunk.usage.completion_tokens ?? 0,
          ...(typeof cached === 'number' && { cachedTokens: cached }),
          ...(typeof written === 'number' && { cacheWriteTokens: written }),
          ...(typeof chunk.usage.cost === 'number' && chunk.usage.cost >= 0 && { cost: chunk.usage.cost }),
        }
      }
    }
  } finally {
    await chunks.return(undefined)
  }

  if (signal?.aborted) {
    yield failed('The request was cancelled.')
    return
  }

  if (finishReason === undefined) {
    yield again(failed('The reply ended before it was finished.'))
    return
  }
  if (finishReason === 'error') {
    yield again(failed("OpenRouter could not finish the reply: the model's provider failed and gave no reason."))
    return
  }

  for (const index of [...calls.keys()].sort((a, b) => a - b)) {
    const call = calls.get(index)
    if (call) yield { type: 'tool_call', ...call }
  }

  if ((finishReason === 'stop' || finishReason === 'tool_calls') && calls.size === 0 && callWrittenAsText(replyText)) {
    yield { type: 'finish', reason: 'tool_call_as_text', ...(usage && { usage }) }
    return
  }

  switch (finishReason) {
    case 'stop':
    case 'tool_calls':
    case 'length':
      yield { type: 'finish', reason: finishReason, ...(usage && { usage }) }
      return
    case 'content_filter':
      yield failed('The reply was blocked by a content filter.')
      return
    default:
      yield failed(`The reply ended for a reason that is not understood: ${finishReason}.`)
  }
}

async function* wireChunks(response: Response, signal?: AbortSignal): AsyncGenerator<WireChunk> {
  if (!response.body) return
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  const onAbort = () => {
    void reader.cancel().catch(() => undefined)
  }
  if (signal?.aborted) onAbort()
  else signal?.addEventListener('abort', onAbort, { once: true })

  let buffer = ''
  try {
    while (true) {
      if (signal?.aborted) return
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let end: number
      while ((end = buffer.indexOf('\n')) !== -1) {
        const chunk = parseLine(buffer.slice(0, end))
        buffer = buffer.slice(end + 1)
        if (chunk === 'done') return
        if (chunk) yield chunk
      }
    }
    if (signal?.aborted) return
    buffer += decoder.decode()
    if (buffer.length > 0) {
      for (const line of buffer.split('\n')) {
        const chunk = parseLine(line)
        if (chunk === 'done') return
        if (chunk) yield chunk
      }
    }
  } finally {
    signal?.removeEventListener('abort', onAbort)
    await reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}

function parseLine(raw: string): WireChunk | 'done' | undefined {
  const line = raw.trim()
  if (!line.startsWith('data:')) return undefined
  const payload = line.slice('data:'.length).trim()
  if (payload === '[DONE]') return 'done'
  try {
    return JSON.parse(payload) as WireChunk
  } catch {
    return undefined
  }
}

// ---- Non-streaming fetch with retry -----------------------------------------------

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  options: OpenRouterClientOptions,
  signal?: AbortSignal,
): Promise<Response> {
  const send = options.fetch ?? globalThis.fetch
  const sleep = options.sleep ?? wait
  const now = options.now ?? Date.now
  const maxRetries = options.maxRetries ?? DEFAULT_RETRIES

  let lastError: OpenRouterError | undefined
  let delay = 0

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (attempt > 0) await sleep(delay, signal)
    if (signal?.aborted) {
      throw new OpenRouterError('The request was cancelled.', 499, 'aborted')
    }

    let response: Response
    try {
      response = await send(url, init)
    } catch (cause) {
      if (signal?.aborted) {
        throw new OpenRouterError('The request was cancelled.', 499, 'aborted')
      }
      lastError = new OpenRouterError(`OpenRouter could not be reached: ${causeMessage(cause)}`, 502)
      delay = waitBefore(attempt)
      continue
    }

    if (response.ok) return response

    const msg = await errorMessage(response)
    lastError = new OpenRouterError(`OpenRouter could not answer (${response.status}): ${msg}`, response.status)
    if (!passes(response.status)) throw lastError
    delay = retryAfter(response, now) ?? waitBefore(attempt)
  }

  if (signal?.aborted) {
    throw new OpenRouterError('The request was cancelled.', 499, 'aborted')
  }
  throw lastError ?? new OpenRouterError('OpenRouter did not answer.', 502)
}

// ---- Helpers ----------------------------------------------------------------------

const passes = (status: number): boolean => status === 408 || status === 429 || status >= 500
const waitBefore = (attempt: number): number => 1000 * 2 ** attempt

function retryAfter(response: Response, now: () => number): number | undefined {
  const raw = response.headers.get('retry-after')
  if (!raw) return undefined
  const seconds = Number(raw)
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(seconds * 1000, LONGEST_WAIT_MS)
  }
  const timestamp = Date.parse(raw)
  if (Number.isFinite(timestamp)) {
    const ms = timestamp - now()
    if (ms > 0) return Math.min(ms, LONGEST_WAIT_MS)
  }
  return undefined
}

async function errorMessage(response: Response): Promise<string> {
  const body = await response.text().catch(() => '')
  try {
    const parsed = JSON.parse(body) as { error?: { message?: unknown }; message?: unknown }
    if (typeof parsed.error?.message === 'string' && parsed.error.message.trim() !== '') {
      return parsed.error.message
    }
    if (typeof parsed.message === 'string' && parsed.message.trim() !== '') {
      return parsed.message
    }
  } catch {
    // Plain text error body.
  }
  return body.slice(0, 200) || 'no reason given'
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve()
      return
    }
    const done = () => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', done)
      resolve()
    }
    const timer = setTimeout(done, ms)
    signal?.addEventListener('abort', done, { once: true })
  })
}

function parseSttUsage(
  raw: { seconds?: unknown; total_tokens?: unknown; cost?: unknown } | undefined,
): OpenRouterTranscribeResult['usage'] {
  if (!raw || typeof raw !== 'object') return undefined
  const usage: NonNullable<OpenRouterTranscribeResult['usage']> = {}
  if (typeof raw.seconds === 'number' && Number.isFinite(raw.seconds)) usage.seconds = raw.seconds
  if (typeof raw.total_tokens === 'number' && Number.isFinite(raw.total_tokens)) usage.totalTokens = raw.total_tokens
  if (typeof raw.cost === 'number' && Number.isFinite(raw.cost) && raw.cost >= 0) usage.cost = raw.cost
  return Object.keys(usage).length > 0 ? usage : undefined
}

function trimmed(value: string | undefined): string | undefined {
  if (typeof value !== 'string') return undefined
  const t = value.trim()
  return t === '' ? undefined : t
}

function causeMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}
