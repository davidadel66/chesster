import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  AUDIO_FORMATS,
  OpenRouterError,
  resolveOpenRouterConfig,
  streamOpenRouterChat,
  synthesizeOpenRouterSpeech,
  transcribeOpenRouterAudio,
} from './openrouter.ts'
import type {
  OpenRouterAudioFormat,
  OpenRouterChatRequest,
  OpenRouterClientOptions,
  OpenRouterConfig,
  OpenRouterMessage,
  OpenRouterToolCall,
  OpenRouterToolSpec,
} from './openrouter.ts'

export const UNCONFIGURED_MESSAGE = 'Set OPENROUTER_API_KEY in .env or .env.local to enable the voice coach.'

export const MAX_CHAT_MESSAGES = 64
export const MAX_CHAT_TOOLS = 32
export const MAX_CHAT_TOKENS = 2048
export const DEFAULT_CHAT_TOKENS = 1024
export const MAX_CHAT_BODY_CHARS = 256 * 1024
export const MAX_CHAT_RAW_BYTES = 512 * 1024
export const MAX_TRANSCRIBE_BYTES = 15 * 1024 * 1024
export const MAX_TRANSCRIBE_RAW_BYTES = 22 * 1024 * 1024
export const MAX_TRANSCRIBE_PROMPT_CHARS = 2000
export const MAX_SPEAK_CHARS = 2000
export const MAX_SPEAK_RAW_BYTES = 16 * 1024
export const MAX_SPEAK_INSTRUCTIONS_CHARS = 500

const AUDIO_FORMAT_SET: ReadonlySet<string> = new Set(AUDIO_FORMATS)
const LANGUAGE_RE = /^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/
const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/

export interface TutorDeps {
  env?: Record<string, string | undefined>
  fetch?: typeof globalThis.fetch
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
  now?: () => number
  maxRetries?: number
}

export interface TutorStatusResponse {
  configured: boolean
  chatModel: string
  sttModel: string
  ttsModel: string
  ttsVoice: string
}

/** GET /api/tutor/status: reports configuration state and active model defaults (never exposes keys). */
export async function handleTutorStatus(req: Request, deps?: TutorDeps): Promise<Response> {
  if (req.method !== 'GET') return methodNotAllowed('GET')
  const config = resolveOpenRouterConfig(deps?.env ?? process.env)
  const payload: TutorStatusResponse = {
    configured: config.configured,
    chatModel: config.chatModel,
    sttModel: config.sttModel,
    ttsModel: config.ttsModel,
    ttsVoice: config.ttsVoice,
  }
  return tutorJson(200, payload)
}

/** POST /api/tutor/chat: streams SSE chat completions (text + assembled tool_calls) via OpenRouter. */
export async function handleTutorChat(req: Request, deps?: TutorDeps): Promise<Response> {
  if (req.method !== 'POST') return methodNotAllowed('POST')
  const config = resolveOpenRouterConfig(deps?.env ?? process.env)
  if (!config.configured) return unconfigured()

  const parsed = await readJsonObject(req, MAX_CHAT_RAW_BYTES)
  if (parsed instanceof Response) return parsed

  const validated = validateChatBody(parsed, config)
  if (validated instanceof Response) return validated

  const encoder = new TextEncoder()
  const controller = new AbortController()
  const onAbort = () => controller.abort()
  if (req.signal.aborted) controller.abort()
  else req.signal.addEventListener('abort', onAbort, { once: true })

  const options = clientOptions(config, deps)

  const stream = new ReadableStream<Uint8Array>({
    async start(streamController) {
      try {
        for await (const chunk of streamOpenRouterChat(validated, options, controller.signal)) {
          if (controller.signal.aborted) break
          streamController.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`))
        }
        if (!controller.signal.aborted) {
          streamController.enqueue(encoder.encode('data: [DONE]\n\n'))
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          const message = err instanceof Error ? err.message : 'Unexpected streaming error.'
          streamController.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: 'finish', reason: 'error', error: message })}\n\n`),
          )
          streamController.enqueue(encoder.encode('data: [DONE]\n\n'))
        }
      } finally {
        req.signal.removeEventListener('abort', onAbort)
        try {
          streamController.close()
        } catch {
          // Stream was already closed or cancelled by the consumer.
        }
      }
    },
    cancel() {
      controller.abort()
    },
  })

  return new Response(stream, {
    status: 200,
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      'x-accel-buffering': 'no',
    },
  })
}

/** POST /api/tutor/transcribe: transcribes raw base64 audio bytes via OpenRouter STT. */
export async function handleTutorTranscribe(req: Request, deps?: TutorDeps): Promise<Response> {
  if (req.method !== 'POST') return methodNotAllowed('POST')
  const config = resolveOpenRouterConfig(deps?.env ?? process.env)
  if (!config.configured) return unconfigured()

  const parsed = await readJsonObject(req, MAX_TRANSCRIBE_RAW_BYTES)
  if (parsed instanceof Response) return parsed

  const validated = validateTranscribeBody(parsed, config)
  if (validated instanceof Response) return validated

  try {
    const result = await transcribeOpenRouterAudio(validated, clientOptions(config, deps), req.signal)
    return tutorJson(200, { text: result.text })
  } catch (err) {
    return errorResponse(err)
  }
}

/** POST /api/tutor/speak: synthesizes speech MP3 bytes via OpenRouter TTS. */
export async function handleTutorSpeak(req: Request, deps?: TutorDeps): Promise<Response> {
  if (req.method !== 'POST') return methodNotAllowed('POST')
  const config = resolveOpenRouterConfig(deps?.env ?? process.env)
  if (!config.configured) return unconfigured()

  const parsed = await readJsonObject(req, MAX_SPEAK_RAW_BYTES)
  if (parsed instanceof Response) return parsed

  const validated = validateSpeakBody(parsed, config)
  if (validated instanceof Response) return validated

  try {
    const audio = await synthesizeOpenRouterSpeech(validated, clientOptions(config, deps), req.signal)
    return new Response(audio, {
      status: 200,
      headers: {
        'content-type': 'audio/mpeg',
        'cache-control': 'no-store',
      },
    })
  } catch (err) {
    return errorResponse(err)
  }
}

/** Dispatches any `/api/tutor/*` Web Request, or returns `null` for non-tutor routes. */
export async function handleTutorRequest(req: Request, deps?: TutorDeps): Promise<Response | null> {
  const pathname = new URL(req.url, 'http://localhost').pathname
  switch (pathname) {
    case '/api/tutor/status':
      return handleTutorStatus(req, deps)
    case '/api/tutor/chat':
      return handleTutorChat(req, deps)
    case '/api/tutor/transcribe':
      return handleTutorTranscribe(req, deps)
    case '/api/tutor/speak':
      return handleTutorSpeak(req, deps)
    default:
      return null
  }
}

/**
 * Node `IncomingMessage`/`ServerResponse` bridge for Vite's dev middleware (`configureServer`).
 * Returns `true` if the request matched a `/api/tutor/*` route and was handled, `false` otherwise.
 */
export async function serveTutorNodeRequest(
  req: IncomingMessage,
  res: ServerResponse,
  deps?: TutorDeps,
): Promise<boolean> {
  const rawUrl = req.url ?? ''
  const pathname = new URL(rawUrl, 'http://localhost').pathname
  const maxBytes = maxRawBytesForPath(pathname)
  if (maxBytes === null) {
    return false
  }

  const method = (req.method ?? 'GET').toUpperCase()
  const controller = new AbortController()
  const onClose = () => {
    if (!res.writableEnded) controller.abort()
  }
  res.on('close', onClose)

  try {
    let body: ArrayBuffer | undefined
    if (method !== 'GET' && method !== 'HEAD' && maxBytes > 0) {
      const read = await readNodeBody(req, maxBytes)
      if (read === 'too_large') {
        await writeWebResponse(res, tutorJson(413, { error: 'Request body exceeds the size limit.' }), controller.signal)
        return true
      }
      body = read
    }

    const headers = new Headers()
    for (const [key, value] of Object.entries(req.headers)) {
      if (value === undefined) continue
      if (Array.isArray(value)) {
        for (const item of value) headers.append(key, item)
      } else {
        headers.set(key, value)
      }
    }

    const webRequest = new Request(`http://localhost${rawUrl}`, {
      method,
      headers,
      ...(body !== undefined && { body }),
      signal: controller.signal,
    })

    const response = await handleTutorRequest(webRequest, deps)
    if (!response) return false
    await writeWebResponse(res, response, controller.signal)
    return true
  } finally {
    res.off('close', onClose)
  }
}

function maxRawBytesForPath(pathname: string): number | null {
  switch (pathname) {
    case '/api/tutor/status':
      return 0
    case '/api/tutor/chat':
      return MAX_CHAT_RAW_BYTES
    case '/api/tutor/transcribe':
      return MAX_TRANSCRIBE_RAW_BYTES
    case '/api/tutor/speak':
      return MAX_SPEAK_RAW_BYTES
    default:
      return null
  }
}

// ---- Validation -------------------------------------------------------------------

function validateChatBody(
  body: Record<string, unknown>,
  config: OpenRouterConfig,
): OpenRouterChatRequest | Response {
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return tutorJson(400, { error: 'messages must be a non-empty array.' })
  }
  if (body.messages.length > MAX_CHAT_MESSAGES) {
    return tutorJson(400, { error: `messages cannot exceed ${MAX_CHAT_MESSAGES} entries.` })
  }

  const messages: OpenRouterMessage[] = []
  let totalChars = 0

  for (const raw of body.messages) {
    const checked = validateMessage(raw)
    if (typeof checked === 'string') return tutorJson(400, { error: checked })
    messages.push(checked)
    totalChars += JSON.stringify(checked).length
    if (totalChars > MAX_CHAT_BODY_CHARS) {
      return tutorJson(413, { error: 'Chat payload exceeds the maximum size.' })
    }
  }

  let tools: OpenRouterToolSpec[] | undefined
  if (body.tools !== undefined) {
    if (!Array.isArray(body.tools)) {
      return tutorJson(400, { error: 'tools must be an array.' })
    }
    if (body.tools.length > MAX_CHAT_TOOLS) {
      return tutorJson(400, { error: `tools cannot exceed ${MAX_CHAT_TOOLS} entries.` })
    }
    tools = []
    for (const rawTool of body.tools) {
      const checkedTool = validateToolSpec(rawTool)
      if (typeof checkedTool === 'string') return tutorJson(400, { error: checkedTool })
      tools.push(checkedTool)
      totalChars += JSON.stringify(checkedTool).length
      if (totalChars > MAX_CHAT_BODY_CHARS) {
        return tutorJson(413, { error: 'Chat payload exceeds the maximum size.' })
      }
    }
  }

  const model = validateOptionalString(body.model, 'model', 128)
  if (model instanceof Response) return model

  let maxTokens = DEFAULT_CHAT_TOKENS
  if (body.maxTokens !== undefined) {
    if (typeof body.maxTokens !== 'number' || !Number.isFinite(body.maxTokens) || body.maxTokens <= 0) {
      return tutorJson(400, { error: 'maxTokens must be a positive number.' })
    }
    maxTokens = Math.min(Math.max(1, Math.floor(body.maxTokens)), MAX_CHAT_TOKENS)
  }

  let temperature: number | undefined
  if (body.temperature !== undefined) {
    if (
      typeof body.temperature !== 'number' ||
      !Number.isFinite(body.temperature) ||
      body.temperature < 0 ||
      body.temperature > 2
    ) {
      return tutorJson(400, { error: 'temperature must be a number between 0 and 2.' })
    }
    temperature = body.temperature
  }

  return {
    messages,
    ...(tools && tools.length > 0 && { tools }),
    model: model ?? config.chatModel,
    maxTokens,
    ...(temperature !== undefined && { temperature }),
  }
}

function validateMessage(raw: unknown): OpenRouterMessage | string {
  if (!isRecord(raw)) return 'Each message must be an object.'
  const role = raw.role
  if (role === 'system') {
    if (typeof raw.content !== 'string') return 'system message content must be a string.'
    return { role: 'system', content: raw.content }
  }
  if (role === 'user') {
    if (typeof raw.content === 'string') return { role: 'user', content: raw.content }
    if (Array.isArray(raw.content) && raw.content.length > 0 && raw.content.every(isRecord)) {
      return { role: 'user', content: raw.content }
    }
    return 'user message content must be a string or an array of content parts.'
  }
  if (role === 'assistant') {
    let toolCalls: OpenRouterToolCall[] | undefined
    if (raw.tool_calls !== undefined) {
      if (!Array.isArray(raw.tool_calls)) return 'assistant tool_calls must be an array.'
      toolCalls = []
      for (const tc of raw.tool_calls) {
        if (!isRecord(tc) || tc.type !== 'function' || typeof tc.id !== 'string' || tc.id.trim() === '') {
          return 'Each assistant tool_call must have an id and type "function".'
        }
        if (!isRecord(tc.function) || typeof tc.function.name !== 'string' || tc.function.name.trim() === '') {
          return 'Each assistant tool_call must have a function.name.'
        }
        if (typeof tc.function.arguments !== 'string') {
          return 'Each assistant tool_call must have a string function.arguments.'
        }
        toolCalls.push({
          id: tc.id,
          type: 'function',
          function: { name: tc.function.name, arguments: tc.function.arguments },
        })
      }
    }
    const content = raw.content
    if (content !== undefined && content !== null && typeof content !== 'string') {
      return 'assistant message content must be a string or null.'
    }
    if ((content === undefined || content === null) && (!toolCalls || toolCalls.length === 0)) {
      return 'assistant message must include content or tool_calls.'
    }
    return {
      role: 'assistant',
      content: content ?? null,
      ...(toolCalls && toolCalls.length > 0 && { tool_calls: toolCalls }),
    }
  }
  if (role === 'tool') {
    if (typeof raw.tool_call_id !== 'string' || raw.tool_call_id.trim() === '') {
      return 'tool message must include a non-empty tool_call_id.'
    }
    if (typeof raw.content !== 'string') return 'tool message content must be a string.'
    if (raw.name !== undefined && typeof raw.name !== 'string') return 'tool message name must be a string.'
    return {
      role: 'tool',
      tool_call_id: raw.tool_call_id,
      content: raw.content,
      ...(typeof raw.name === 'string' && { name: raw.name }),
    }
  }
  return 'Each message role must be system, user, assistant, or tool.'
}

function validateToolSpec(raw: unknown): OpenRouterToolSpec | string {
  if (!isRecord(raw) || raw.type !== 'function' || !isRecord(raw.function)) {
    return 'Each tool must have type "function" and a function definition.'
  }
  const fn = raw.function
  if (typeof fn.name !== 'string' || fn.name.trim() === '') {
    return 'Each tool function must have a non-empty name.'
  }
  if (fn.description !== undefined && typeof fn.description !== 'string') {
    return 'Tool function description must be a string.'
  }
  if (fn.parameters !== undefined && !isRecord(fn.parameters)) {
    return 'Tool function parameters must be an object.'
  }
  return {
    type: 'function',
    function: {
      name: fn.name.trim(),
      ...(fn.description !== undefined && { description: fn.description }),
      ...(fn.parameters !== undefined && { parameters: fn.parameters }),
    },
  }
}

function validateTranscribeBody(
  body: Record<string, unknown>,
  config: OpenRouterConfig,
): {
  data: string
  format: OpenRouterAudioFormat
  model: string
  prompt?: string
  language?: string
} | Response {
  if (typeof body.data !== 'string') {
    return tutorJson(400, { error: 'Audio data is required.' })
  }
  const trimmedData = body.data.trim()
  if (trimmedData.length === 0) {
    return tutorJson(400, { error: 'Audio data is required.' })
  }
  if (/^data:/i.test(trimmedData)) {
    return tutorJson(400, { error: 'Audio data must be raw base64 without a data-URI prefix.' })
  }
  const compact = trimmedData.replace(/\s+/g, '')
  if (!BASE64_RE.test(compact) || compact.length % 4 === 1) {
    return tutorJson(400, { error: 'Audio data must be valid base64.' })
  }
  const padding = compact.endsWith('==') ? 2 : compact.endsWith('=') ? 1 : 0
  const decodedBytes = Math.floor((compact.length * 3) / 4) - padding
  if (decodedBytes <= 0) {
    return tutorJson(400, { error: 'Audio data is required.' })
  }
  if (decodedBytes > MAX_TRANSCRIBE_BYTES) {
    return tutorJson(413, { error: 'Audio exceeds the 15 MB limit.' })
  }

  if (typeof body.format !== 'string') {
    return tutorJson(400, { error: 'Audio format is required.' })
  }
  const format = body.format.trim().toLowerCase()
  if (!AUDIO_FORMAT_SET.has(format)) {
    return tutorJson(400, { error: `Unsupported audio format "${body.format}".` })
  }

  let prompt: string | undefined
  if (body.prompt !== undefined) {
    if (typeof body.prompt !== 'string') return tutorJson(400, { error: 'prompt must be a string.' })
    const p = body.prompt.trim()
    if (p.length > MAX_TRANSCRIBE_PROMPT_CHARS) {
      return tutorJson(400, { error: `prompt cannot exceed ${MAX_TRANSCRIBE_PROMPT_CHARS} characters.` })
    }
    if (p.length > 0) prompt = p
  }

  let language: string | undefined
  if (body.language !== undefined) {
    if (typeof body.language !== 'string') return tutorJson(400, { error: 'language must be a string.' })
    const lang = body.language.trim()
    if (lang.length > 0) {
      if (lang.length > 16 || !LANGUAGE_RE.test(lang)) {
        return tutorJson(400, { error: 'language must be a valid ISO-639 / BCP-47 tag.' })
      }
      language = lang
    }
  }

  const model = validateOptionalString(body.model, 'model', 128)
  if (model instanceof Response) return model

  return {
    data: compact,
    format: format as OpenRouterAudioFormat,
    model: model ?? config.sttModel,
    ...(prompt !== undefined && { prompt }),
    ...(language !== undefined && { language }),
  }
}

function validateSpeakBody(
  body: Record<string, unknown>,
  config: OpenRouterConfig,
): {
  input: string
  model: string
  voice: string
  responseFormat: 'mp3'
  instructions?: string
  speed?: number
} | Response {
  if (typeof body.input !== 'string') {
    return tutorJson(400, { error: 'Speech input text is required.' })
  }
  const input = body.input.trim()
  if (input.length === 0) {
    return tutorJson(400, { error: 'Speech input text is required.' })
  }
  if (input.length > MAX_SPEAK_CHARS) {
    return tutorJson(400, { error: `Speech input exceeds the ${MAX_SPEAK_CHARS} character limit.` })
  }

  const model = validateOptionalString(body.model, 'model', 128)
  if (model instanceof Response) return model

  const voice = validateOptionalString(body.voice, 'voice', 128)
  if (voice instanceof Response) return voice

  let instructions: string | undefined
  if (body.instructions !== undefined) {
    if (typeof body.instructions !== 'string') return tutorJson(400, { error: 'instructions must be a string.' })
    const trimmed = body.instructions.trim()
    if (trimmed.length > MAX_SPEAK_INSTRUCTIONS_CHARS) {
      return tutorJson(400, { error: `instructions cannot exceed ${MAX_SPEAK_INSTRUCTIONS_CHARS} characters.` })
    }
    if (trimmed.length > 0) instructions = trimmed
  }

  let speed: number | undefined
  if (body.speed !== undefined) {
    if (typeof body.speed !== 'number' || !Number.isFinite(body.speed) || body.speed < 0.25 || body.speed > 4) {
      return tutorJson(400, { error: 'speed must be a number between 0.25 and 4.' })
    }
    speed = body.speed
  }

  return {
    input,
    model: model ?? config.ttsModel,
    voice: voice ?? config.ttsVoice,
    responseFormat: 'mp3',
    ...(instructions !== undefined && { instructions }),
    ...(speed !== undefined && { speed }),
  }
}

function validateOptionalString(value: unknown, field: string, maxLength: number): string | undefined | Response {
  if (value === undefined) return undefined
  if (typeof value !== 'string') return tutorJson(400, { error: `${field} must be a string.` })
  const trimmed = value.trim()
  if (trimmed.length === 0) return tutorJson(400, { error: `${field} cannot be empty.` })
  if (trimmed.length > maxLength) {
    return tutorJson(400, { error: `${field} cannot exceed ${maxLength} characters.` })
  }
  return trimmed
}

// ---- HTTP helpers -----------------------------------------------------------------

function tutorJson(status: number, body: unknown, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...extraHeaders,
    },
  })
}

function unconfigured(): Response {
  return tutorJson(503, { error: UNCONFIGURED_MESSAGE, code: 'unconfigured' })
}

function methodNotAllowed(allowed: string): Response {
  return tutorJson(405, { error: `Method not allowed. Use ${allowed}.` }, { allow: allowed })
}

function errorResponse(err: unknown): Response {
  if (err instanceof OpenRouterError) {
    const status = err.status >= 400 && err.status <= 599 ? err.status : 502
    return tutorJson(status, {
      error: err.message,
      ...(err.code !== undefined && { code: err.code }),
    })
  }
  return tutorJson(500, { error: err instanceof Error ? err.message : 'Unexpected server error.' })
}

function clientOptions(config: OpenRouterConfig, deps?: TutorDeps): OpenRouterClientOptions {
  return {
    apiKey: config.apiKey,
    referer: config.referer,
    title: config.title,
    ...(deps?.fetch !== undefined && { fetch: deps.fetch }),
    ...(deps?.sleep !== undefined && { sleep: deps.sleep }),
    ...(deps?.now !== undefined && { now: deps.now }),
    ...(deps?.maxRetries !== undefined && { maxRetries: deps.maxRetries }),
  }
}

async function readJsonObject(req: Request, maxBytes: number): Promise<Record<string, unknown> | Response> {
  const contentLength = req.headers.get('content-length')
  if (contentLength !== null) {
    const declared = Number(contentLength)
    if (Number.isFinite(declared) && declared > maxBytes) {
      await req.body?.cancel().catch(() => undefined)
      return tutorJson(413, { error: 'Request body exceeds the size limit.' })
    }
  }

  if (!req.body) {
    return tutorJson(400, { error: 'Invalid JSON body.' })
  }

  const reader = req.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined)
        return tutorJson(413, { error: 'Request body exceeds the size limit.' })
      }
      chunks.push(value)
    }
  } catch {
    if (req.signal.aborted) return tutorJson(499, { error: 'The request was cancelled.' })
    return tutorJson(400, { error: 'Invalid JSON body.' })
  } finally {
    reader.releaseLock()
  }

  const combined = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    combined.set(chunk, offset)
    offset += chunk.byteLength
  }

  let body: unknown
  try {
    body = JSON.parse(new TextDecoder().decode(combined))
  } catch {
    return tutorJson(400, { error: 'Invalid JSON body.' })
  }
  if (!isRecord(body)) {
    return tutorJson(400, { error: 'Request body must be a JSON object.' })
  }
  return body
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function readNodeBody(req: IncomingMessage, maxBytes: number): Promise<ArrayBuffer | 'too_large'> {
  const rawLength = req.headers['content-length']
  if (typeof rawLength === 'string') {
    const declared = Number(rawLength)
    if (Number.isFinite(declared) && declared > maxBytes) return 'too_large'
  }
  const chunks: Buffer[] = []
  let total = 0
  for await (const raw of req) {
    const chunk = Buffer.isBuffer(raw) ? raw : Buffer.from(raw)
    total += chunk.byteLength
    if (total > maxBytes) return 'too_large'
    chunks.push(chunk)
  }
  const combined = Buffer.concat(chunks, total)
  return combined.buffer.slice(combined.byteOffset, combined.byteOffset + combined.byteLength)
}

async function writeWebResponse(res: ServerResponse, response: Response, signal: AbortSignal): Promise<void> {
  if (signal.aborted || res.destroyed || res.writableEnded) {
    await response.body?.cancel().catch(() => undefined)
    return
  }
  res.statusCode = response.status
  response.headers.forEach((value, key) => {
    res.setHeader(key, value)
  })
  if (!response.body) {
    if (!res.writableEnded && !res.destroyed) res.end()
    return
  }

  res.flushHeaders()
  const reader = response.body.getReader()
  const onAbort = () => {
    void reader.cancel().catch(() => undefined)
  }
  if (signal.aborted) onAbort()
  else signal.addEventListener('abort', onAbort, { once: true })

  try {
    while (true) {
      if (signal.aborted || res.destroyed) break
      const { done, value } = await reader.read()
      if (done) break
      if (signal.aborted || res.destroyed) break
      const ok = res.write(value)
      if (!ok) {
        await new Promise<void>((resolve) => {
          const finish = () => {
            res.off('drain', finish)
            res.off('close', finish)
            resolve()
          }
          res.once('drain', finish)
          res.once('close', finish)
        })
      }
    }
  } finally {
    signal.removeEventListener('abort', onAbort)
    await reader.cancel().catch(() => undefined)
    reader.releaseLock()
    if (!res.writableEnded && !res.destroyed) res.end()
  }
}
