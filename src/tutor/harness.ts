import type { TutorContext } from './context'
import { buildTutorSystemPrompt, formatTutorTurnMessage } from './prompt'
import type { TutorTurnKind } from './prompt'
import { DIRECTIVE_TOOL_NAMES, TUTOR_TOOL_SPECS, toolStatusLabel } from './tools'
import type { TutorToolExecutor } from './tools'

export const DEFAULT_CHAT_ENDPOINT = '/api/tutor/chat'
export const DEFAULT_MAX_STEPS = 5
export const DEFAULT_MAX_HISTORY_TURNS = 6
export const NO_RESPONSE_TOKEN = '[NO_RESPONSE]'

const NO_RESPONSE_RE = /^\[NO_RESPONSE\][.!?\s]*$/i

/** Returns true when the model's full trimmed reply is solely the silent `[NO_RESPONSE]` gate token. */
export function isNoResponseText(text: string): boolean {
  const trimmed = text.trim()
  return trimmed.length > 0 && NO_RESPONSE_RE.test(trimmed)
}

function couldBeNoResponsePrefix(rawBuffer: string): boolean {
  const trimmed = rawBuffer.trimStart()
  if (!trimmed) return true
  if (!trimmed.startsWith('[')) return false
  const upper = trimmed.toUpperCase()
  return NO_RESPONSE_TOKEN.startsWith(upper) || NO_RESPONSE_RE.test(trimmed)
}

export interface ChatToolCall {
  id: string
  type: 'function'
  function: {
    name: string
    arguments: string
  }
}

export type ChatMessage =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: ChatToolCall[] }
  | { role: 'tool'; tool_call_id: string; name?: string; content: string }

export class TutorApiError extends Error {
  readonly status: number
  readonly code?: string

  constructor(message: string, status: number, code?: string) {
    super(message)
    this.name = 'TutorApiError'
    this.status = status
    if (code !== undefined) this.code = code
  }
}

export interface TutorHarnessOptions {
  endpoint?: string
  executor: TutorToolExecutor
  /** Maximum LLM round-trips per learner utterance (default 5). */
  maxSteps?: number
  /** Rolling conversation memory cap in user/assistant exchanges (default 6). */
  maxHistoryTurns?: number
  model?: string
  maxTokens?: number
  temperature?: number
  fetch?: typeof globalThis.fetch
}

export interface TutorAskOptions {
  signal?: AbortSignal
  /** Turn classification for ambient hands-free VAD or proactive Live Tutor triggers (defaults to 'direct'). */
  turnKind?: TutorTurnKind
  /** Fired with short Coach Orb whispers while deterministic tools run. */
  onStatus?: (whisper: string) => void
  /** Fired as soon as each complete spoken sentence is ready for TTS streaming. */
  onSentence?: (sentence: string) => void
  /** Raw streamed text delta callback (optional). */
  onTextDelta?: (delta: string) => void
}

export interface TutorAskResult {
  spokenText: string
  toolCalls: number
  /** True when the coach intentionally stayed silent (e.g. `[NO_RESPONSE]` during ambient listening). */
  silent?: boolean
  /** True when `teach_on_board` already provided beat-synced spoken narration for this turn. */
  narratedByWhiteboard?: boolean
}

export interface TutorHarness {
  ask: (utterance: string, context: TutorContext, opts?: TutorAskOptions) => Promise<TutorAskResult>
  /** Clears rolling turn history (call on opening or chapter change). */
  reset: () => void
  getHistory: () => readonly ChatMessage[]
}

const PIECE_SPOKEN: Record<string, string> = {
  K: 'king',
  Q: 'queen',
  R: 'rook',
  B: 'bishop',
  N: 'knight',
}

function checkSuffix(mark: string | undefined): string {
  if (mark === '+') return ' with check'
  if (mark === '#') return ' checkmate'
  return ''
}

function promotionSuffix(promo: string | undefined): string {
  if (!promo) return ''
  const name = PIECE_SPOKEN[promo.toUpperCase()]
  return name ? ` promotes to ${name}` : ''
}

/**
 * Strips stray markdown and normalizes any chess SAN or move-number notation into natural spoken English
 * so TTS sounds like a human grandmaster coach (e.g. "Nf6" -> "knight f6", "O-O" -> "castles kingside",
 * "Bxf7+" -> "bishop takes f7 with check").
 */
export function cleanForSpeech(text: string): string {
  let out = text
  // Strip fenced code blocks and inline code ticks
  out = out.replace(/```[\s\S]*?```/g, (block) => block.replace(/```[^\n]*\n?|```/g, ' '))
  out = out.replace(/`([^`]+)`/g, '$1')
  // Strip markdown links [label](url) -> label
  out = out.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
  // Strip headings and bullet list prefixes
  out = out.replace(/^\s*#{1,6}\s+/gm, '')
  out = out.replace(/^\s*[-*•]\s+/gm, '')
  // Strip emphasis markers
  out = out.replace(/\*\*([^*]+)\*\*/g, '$1')
  out = out.replace(/__([^_]+)__/g, '$1')
  out = out.replace(/~~([^~]+)~~/g, '$1')
  out = out.replace(/(?<!\w)\*([^*\n]+)\*(?!\w)/g, '$1')
  out = out.replace(/(?<!\w)_([^_\n]+)_(?!\w)/g, '$1')

  // Strip chess move numbers attached to moves (e.g. "5...Na5", "8…Bb7", "9.Ba4", "9. Bd3")
  out = out.replace(/\b\d+\s*(?:\.{3}|…)\s*(?=(?:O-O|0-0|[KQRBN][a-h1-8x]|[a-h]x[a-h][1-8]|[a-h][1-8](?![0-9])))/g, '')
  out = out.replace(/\b\d+\.\s*(?=(?:O-O|0-0|[KQRBN][a-h1-8x]|[a-h]x[a-h][1-8]|[a-h][1-8](?![0-9])))/g, '')

  // Castling (queenside before kingside)
  out = out.replace(
    /(?<![A-Za-z0-9])(?:O-O-O|0-0-0)([+#])?(?![A-Za-z0-9])/g,
    (_m, mark: string | undefined) => `castles queenside${checkSuffix(mark)}`,
  )
  out = out.replace(
    /(?<![A-Za-z0-9])(?:O-O|0-0)([+#])?(?![A-Za-z0-9])/g,
    (_m, mark: string | undefined) => `castles kingside${checkSuffix(mark)}`,
  )

  // Piece moves: Nf6, Bxf7+, Nbd2, R1e2, Qxa8#
  out = out.replace(
    /(?<![A-Za-z0-9])([KQRBN])([a-h])?([1-8])?(x)?([a-h][1-8])(?:=([QRBN]))?([+#])?(?![A-Za-z0-9])/g,
    (
      _m,
      piece: string,
      file: string | undefined,
      rank: string | undefined,
      capture: string | undefined,
      dest: string,
      promo: string | undefined,
      mark: string | undefined,
    ) => {
      const name = PIECE_SPOKEN[piece] ?? piece
      const disambig = `${file ?? ''}${rank ?? ''}`
      const mid = capture ? ' takes ' : disambig ? ` ${disambig} to ` : ' '
      const prefix = capture && disambig ? `${name} ${disambig}` : name
      return `${prefix}${mid}${dest}${promotionSuffix(promo)}${checkSuffix(mark)}`
    },
  )

  // Pawn captures: exd5, bxc6, dxe8=Q+
  out = out.replace(
    /(?<![A-Za-z0-9])([a-h])x([a-h][1-8])(?:=([QRBN]))?([+#])?(?![A-Za-z0-9])/g,
    (_m, file: string, dest: string, promo: string | undefined, mark: string | undefined) =>
      `${file} takes ${dest}${promotionSuffix(promo)}${checkSuffix(mark)}`,
  )

  // Pawn promotions: e8=Q+
  out = out.replace(
    /(?<![A-Za-z0-9])([a-h][18])=([QRBN])([+#])?(?![A-Za-z0-9])/g,
    (_m, dest: string, promo: string, mark: string | undefined) =>
      `${dest}${promotionSuffix(promo)}${checkSuffix(mark)}`,
  )

  // Pawn checks/mates: d5+, g7#
  out = out.replace(
    /(?<![A-Za-z0-9])([a-h][1-8])([+#])(?![A-Za-z0-9])/g,
    (_m, dest: string, mark: string) => `${dest}${checkSuffix(mark)}`,
  )

  // Normalize whitespace and punctuation spacing
  out = out.replace(/\s+/g, ' ').replace(/\s+([.,!?;:])/g, '$1').trim()
  return out
}

const ABBREV_RE = /(?:^|[\s(])(?:Mr|Mrs|Ms|Dr|Prof|St|vs|etc|e\.g|i\.e)$/i

function isSentenceBoundary(text: string, idx: number, flush: boolean): boolean {
  const ch = text[idx]
  if (ch !== '.' && ch !== '!' && ch !== '?') return false

  // Skip consecutive punctuation until the end of the run (e.g. "?!", "...")
  const next = text[idx + 1]
  if (next === '.' || next === '!' || next === '?') return false

  // Closing quote/paren right after punctuation can belong to the sentence; wait if nothing follows yet.
  let afterIdx = idx + 1
  while (afterIdx < text.length && (text[afterIdx] === '"' || text[afterIdx] === "'" || text[afterIdx] === ')')) {
    afterIdx++
  }

  // Must be followed by whitespace, or end-of-buffer when flushing.
  if (afterIdx < text.length) {
    if (!/\s/.test(text[afterIdx])) return false
  } else if (!flush) {
    return false
  }

  if (ch === '.') {
    const beforeDot = text.slice(0, idx)
    // Do not split on standalone move numbers ("9. Ba4", "1. e4"), while STILL splitting after squares ("c6.", "Ba4.").
    if (/(?:^|[\s(])\d+$/.test(beforeDot)) return false
    if (idx >= 2 && text[idx - 1] === '.' && text[idx - 2] === '.') {
      // Ellipsis: split only if flushing or followed by space + uppercase sentence start.
      if (!flush) {
        const rest = text.slice(afterIdx).trimStart()
        if (!rest || !/^[A-Z]/.test(rest)) return false
      }
    }
    if (ABBREV_RE.test(beforeDot)) return false
  }

  return true
}

/**
 * Incrementally extracts completed spoken sentences from a streaming LLM text buffer so TTS can begin
 * synthesizing Sentence 1 before Sentence 3 finishes streaming.
 */
export function splitSpokenSentences(
  buffer: string,
  flush: boolean,
): { sentences: string[]; remainder: string } {
  const sentences: string[] = []
  let start = 0

  for (let i = 0; i < buffer.length; i++) {
    if (!isSentenceBoundary(buffer, i, flush)) continue
    let end = i + 1
    while (end < buffer.length && (buffer[end] === '"' || buffer[end] === "'" || buffer[end] === ')')) {
      end++
    }
    const raw = buffer.slice(start, end)
    const cleaned = cleanForSpeech(raw)
    if (cleaned) sentences.push(cleaned)
    start = end
    while (start < buffer.length && /\s/.test(buffer[start])) start++
    i = start - 1
  }

  let remainder = buffer.slice(start)
  if (flush) {
    const tail = cleanForSpeech(remainder)
    if (tail) sentences.push(tail)
    remainder = ''
  }

  return { sentences, remainder }
}

function makeAbortError(): Error {
  const err = new Error('Tutor request aborted')
  err.name = 'AbortError'
  return err
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError'
}

interface RawSseChunk {
  type?: string
  text?: string
  id?: string
  name?: string
  arguments?: string
  reason?: string
  error?: string
}

async function consumeChatSse(
  response: Response,
  signal: AbortSignal | undefined,
  onText: (delta: string) => void,
  onToolCall: (tc: { id: string; name: string; arguments: string }) => void,
): Promise<void> {
  if (!response.body) throw new TutorApiError('Empty response stream from tutor chat.', 502, 'empty_stream')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let lineBuffer = ''

  const processLine = (rawLine: string) => {
    const line = rawLine.trim()
    if (!line || !line.startsWith('data:')) return
    const payload = line.slice(5).trim()
    if (!payload || payload === '[DONE]') return

    let chunk: RawSseChunk
    try {
      chunk = JSON.parse(payload) as RawSseChunk
    } catch {
      return
    }

    if (chunk.type === 'text' && typeof chunk.text === 'string' && chunk.text.length > 0) {
      onText(chunk.text)
    } else if (chunk.type === 'tool_call' && typeof chunk.id === 'string') {
      onToolCall({
        id: chunk.id,
        name: typeof chunk.name === 'string' ? chunk.name : '',
        arguments: typeof chunk.arguments === 'string' ? chunk.arguments : '',
      })
    } else if (chunk.type === 'finish' && (chunk.reason === 'error' || typeof chunk.error === 'string')) {
      throw new TutorApiError(chunk.error || 'Tutor chat failed.', 502, 'stream_error')
    }
  }

  try {
    while (true) {
      if (signal?.aborted) throw makeAbortError()
      const { value, done } = await reader.read()
      if (done) break
      lineBuffer += decoder.decode(value, { stream: true })
      const lines = lineBuffer.split(/\r?\n/)
      lineBuffer = lines.pop() ?? ''
      for (const line of lines) processLine(line)
    }
    lineBuffer += decoder.decode()
    if (lineBuffer.trim()) {
      for (const line of lineBuffer.split(/\r?\n/)) processLine(line)
    }
  } finally {
    try {
      reader.releaseLock()
    } catch {
      // Ignore if already released
    }
  }
}

async function readErrorBody(response: Response): Promise<{ error: string; code?: string }> {
  try {
    const data = (await response.json()) as { error?: unknown; code?: unknown }
    return {
      error: typeof data.error === 'string' && data.error.trim() ? data.error : `HTTP ${response.status}`,
      ...(typeof data.code === 'string' ? { code: data.code } : {}),
    }
  } catch {
    return { error: `HTTP ${response.status}` }
  }
}

/**
 * Creates the multi-step OpenRouter SSE tool-calling loop for Chesster's Voice Chess Coach.
 * Streams clean spoken sentences incrementally so TTS can start speaking Sentence 1 while Sentence 3 streams.
 */
export function createTutorHarness(options: TutorHarnessOptions): TutorHarness {
  const endpoint = options.endpoint ?? DEFAULT_CHAT_ENDPOINT
  const maxSteps = Math.max(1, options.maxSteps ?? DEFAULT_MAX_STEPS)
  const maxHistoryMessages = Math.max(0, (options.maxHistoryTurns ?? DEFAULT_MAX_HISTORY_TURNS) * 2)
  const fetchFn = options.fetch ?? globalThis.fetch
  const { executor, model, maxTokens, temperature } = options

  let history: ChatMessage[] = []

  return {
    reset() {
      history = []
    },

    getHistory() {
      return history
    },

    async ask(utterance: string, context: TutorContext, opts?: TutorAskOptions): Promise<TutorAskResult> {
      const signal = opts?.signal
      if (signal?.aborted) throw makeAbortError()

      const trimmedUtterance = utterance.trim()
      const turnKind = opts?.turnKind ?? 'direct'
      const messages: ChatMessage[] = [
        { role: 'system', content: buildTutorSystemPrompt(context) },
        ...history,
        { role: 'user', content: formatTutorTurnMessage(trimmedUtterance, context, turnKind) },
      ]

      const recordHistory = (assistantText: string) => {
        if (maxHistoryMessages <= 0 || !assistantText) return
        const nextHistory: ChatMessage[] = [
          ...history,
          { role: 'user', content: trimmedUtterance },
          { role: 'assistant', content: assistantText },
        ]
        history = nextHistory.slice(-maxHistoryMessages)
      }

      const extractWhiteboardNarration = (rawArgs: string, parsedResult: Record<string, unknown>): string => {
        if (typeof parsedResult.narratedText === 'string' && parsedResult.narratedText.trim()) {
          return cleanForSpeech(parsedResult.narratedText)
        }
        try {
          const parsedArgs = JSON.parse(rawArgs) as { beats?: Array<{ say?: unknown }> }
          if (Array.isArray(parsedArgs.beats)) {
            const joined = parsedArgs.beats
              .map((b) => (typeof b?.say === 'string' ? b.say.trim() : ''))
              .filter((s) => s.length > 0)
              .join(' ')
            if (joined) return cleanForSpeech(joined)
          }
        } catch {
          // Ignore malformed args JSON
        }
        return typeof parsedResult.summary === 'string' ? cleanForSpeech(parsedResult.summary) : ''
      }

      let totalToolCalls = 0
      const emittedSentences: string[] = []
      let rawSpokenAll = ''
      let whiteboardNarratedText = ''

      for (let step = 0; step < maxSteps; step++) {
        if (signal?.aborted) throw makeAbortError()
        const allowTools = step < maxSteps - 1
        const body: Record<string, unknown> = {
          messages,
          ...(allowTools ? { tools: TUTOR_TOOL_SPECS } : {}),
          ...(model !== undefined ? { model } : {}),
          ...(maxTokens !== undefined ? { maxTokens } : {}),
          ...(temperature !== undefined ? { temperature } : {}),
        }

        let response: Response
        try {
          response = await fetchFn(endpoint, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
            ...(signal ? { signal } : {}),
          })
        } catch (err) {
          if (signal?.aborted || isAbortError(err)) throw makeAbortError()
          throw new TutorApiError(err instanceof Error ? err.message : 'Network error calling tutor chat.', 0, 'network')
        }

        if (!response.ok) {
          const { error, code } = await readErrorBody(response)
          throw new TutorApiError(error, response.status, code)
        }

        let stepRawText = ''
        let sentenceBuffer = ''
        const toolCallOrder: string[] = []
        const toolCallMap = new Map<string, { id: string; name: string; arguments: string }>()
        const suppressPostWhiteboardSpeech = whiteboardNarratedText.length > 0

        await consumeChatSse(
          response,
          signal,
          (delta) => {
            stepRawText += delta
            if (!suppressPostWhiteboardSpeech) {
              rawSpokenAll += delta
            }
            opts?.onTextDelta?.(delta)
            if (suppressPostWhiteboardSpeech) return

            sentenceBuffer += delta
            // Hold emission while the opening tokens could still be `[NO_RESPONSE]`.
            if (emittedSentences.length === 0 && couldBeNoResponsePrefix(stepRawText)) {
              return
            }
            const { sentences, remainder } = splitSpokenSentences(sentenceBuffer, false)
            sentenceBuffer = remainder
            for (const s of sentences) {
              emittedSentences.push(s)
              opts?.onSentence?.(s)
            }
          },
          (tc) => {
            const existing = toolCallMap.get(tc.id)
            if (existing) {
              if (!existing.name && tc.name) existing.name = tc.name
              existing.arguments += tc.arguments
            } else {
              toolCallOrder.push(tc.id)
              toolCallMap.set(tc.id, { ...tc })
            }
          },
        )

        if (signal?.aborted) throw makeAbortError()

        const stepToolCalls = toolCallOrder.map((id) => toolCallMap.get(id)!).filter((tc) => tc.name.length > 0)
        const stepIsNoResponse = emittedSentences.length === 0 && isNoResponseText(stepRawText)

        // Flush any remaining text from this step unless silenced by `[NO_RESPONSE]` or already narrated by whiteboard.
        if (!suppressPostWhiteboardSpeech && !stepIsNoResponse && sentenceBuffer.trim()) {
          const { sentences } = splitSpokenSentences(sentenceBuffer, true)
          for (const s of sentences) {
            emittedSentences.push(s)
            opts?.onSentence?.(s)
          }
        }

        if (stepToolCalls.length === 0 || !allowTools) {
          if (stepIsNoResponse && !whiteboardNarratedText) {
            return { spokenText: '', toolCalls: totalToolCalls, silent: true }
          }
          if (whiteboardNarratedText) {
            const combined = [...emittedSentences, whiteboardNarratedText].filter(Boolean).join(' ').trim()
            recordHistory(combined)
            return { spokenText: combined, toolCalls: totalToolCalls, narratedByWhiteboard: true }
          }
          const spokenText = (emittedSentences.join(' ').trim() || cleanForSpeech(rawSpokenAll)).trim()
          recordHistory(spokenText)
          return { spokenText, toolCalls: totalToolCalls }
        }

        totalToolCalls += stepToolCalls.length
        messages.push({
          role: 'assistant',
          content: stepRawText || null,
          tool_calls: stepToolCalls.map((tc) => ({
            id: tc.id,
            type: 'function',
            function: { name: tc.name, arguments: tc.arguments },
          })),
        })

        // Emit Orb whispers and execute read/analysis tools in parallel, directive tools sequentially.
        for (const tc of stepToolCalls) {
          opts?.onStatus?.(toolStatusLabel(tc.name, tc.arguments))
        }

        const resultsById = new Map<string, string>()
        const readCalls = stepToolCalls.filter((tc) => !DIRECTIVE_TOOL_NAMES.has(tc.name))
        const directiveCalls = stepToolCalls.filter((tc) => DIRECTIVE_TOOL_NAMES.has(tc.name))

        const runOne = async (tc: { id: string; name: string; arguments: string }) => {
          if (signal?.aborted) throw makeAbortError()
          try {
            const output = await executor.execute(tc.name, tc.arguments, signal)
            resultsById.set(tc.id, output)
          } catch (err) {
            if (signal?.aborted || isAbortError(err)) throw makeAbortError()
            resultsById.set(
              tc.id,
              JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }),
            )
          }
        }

        await Promise.all(readCalls.map(runOne))
        for (const tc of directiveCalls) {
          await runOne(tc)
        }

        if (signal?.aborted) throw makeAbortError()

        let stepNarratedByWhiteboard = false
        let anyToolFailed = false

        // Append tool results in the exact order requested by the model and detect whiteboard narration.
        for (const tc of stepToolCalls) {
          const content = resultsById.get(tc.id) ?? JSON.stringify({ ok: false, error: 'Missing tool output.' })
          messages.push({
            role: 'tool',
            tool_call_id: tc.id,
            name: tc.name,
            content,
          })
          try {
            const parsed = JSON.parse(content) as Record<string, unknown>
            if (parsed.ok === false) anyToolFailed = true
            if (tc.name === 'teach_on_board' && parsed.ok === true && parsed.alreadyNarrated === true) {
              stepNarratedByWhiteboard = true
              const text = extractWhiteboardNarration(tc.arguments, parsed)
              if (text) {
                whiteboardNarratedText = whiteboardNarratedText ? `${whiteboardNarratedText} ${text}` : text
              }
            }
          } catch {
            // Non-JSON tool output
          }
        }

        // When teach_on_board succeeded cleanly with no pending read/analysis tools or failures,
        // finish immediately so the beat-synced whiteboard narrates directly with zero duplicate prose.
        if (stepNarratedByWhiteboard && readCalls.length === 0 && !anyToolFailed) {
          const combined = [...emittedSentences, whiteboardNarratedText].filter(Boolean).join(' ').trim()
          recordHistory(combined)
          return { spokenText: combined, toolCalls: totalToolCalls, narratedByWhiteboard: true }
        }
      }

      if (whiteboardNarratedText) {
        const combined = [...emittedSentences, whiteboardNarratedText].filter(Boolean).join(' ').trim()
        recordHistory(combined)
        return { spokenText: combined, toolCalls: totalToolCalls, narratedByWhiteboard: true }
      }
      const spokenText = (emittedSentences.join(' ').trim() || cleanForSpeech(rawSpokenAll)).trim()
      return { spokenText, toolCalls: totalToolCalls }
    },
  }
}
