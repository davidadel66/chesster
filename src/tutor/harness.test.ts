import { describe, expect, it, vi } from 'vitest'
import italianNotes from '../data/italian.notes.json'
import italianTree from '../data/italian.tree.json'
import { ITALIAN } from '../openings'
import { buildTutorContext } from './context'
import {
  TutorApiError,
  cleanForSpeech,
  createTutorHarness,
  isNoResponseText,
  splitSpokenSentences,
} from './harness'
import { buildTutorSystemPrompt, formatTutorTurnMessage } from './prompt'
import type { TutorToolExecutor } from './tools'

function sseResponse(events: Array<Record<string, unknown> | '[DONE]'>, chunkSize?: number): Response {
  const raw = events
    .map((e) => (e === '[DONE]' ? 'data: [DONE]\n\n' : `data: ${JSON.stringify(e)}\n\n`))
    .join('')
  const bytes = new TextEncoder().encode(raw)
  const step = chunkSize ?? bytes.length
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < bytes.length; i += step) {
        controller.enqueue(bytes.slice(i, i + step))
      }
      controller.close()
    },
  })
  return new Response(stream, {
    status: 200,
    headers: { 'content-type': 'text/event-stream; charset=utf-8' },
  })
}

const SAMPLE_CTX = buildTutorContext({
  mode: 'explore',
  config: ITALIAN,
  tree: italianTree,
  notes: italianNotes,
  movesUci: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6'],
})

describe('cleanForSpeech', () => {
  it('normalizes chess SAN, castling, captures, checks, and move numbers into spoken English', () => {
    expect(cleanForSpeech('Nf6')).toBe('knight f6')
    expect(cleanForSpeech('O-O')).toBe('castles kingside')
    expect(cleanForSpeech('Bxf7+')).toBe('bishop takes f7 with check')
    expect(cleanForSpeech('O-O-O#')).toBe('castles queenside checkmate')
    expect(cleanForSpeech('After 5...Na5, play 6.Bb5+ and meet 6...c6 with 7.dxc6.')).toBe(
      'After knight a5, play bishop b5 with check and meet c6 with d takes c6.',
    )
    expect(cleanForSpeech('Watch 8…Bb7 and reply 9.Ba4 or Nbd2 and e8=Q+!')).toBe(
      'Watch bishop b7 and reply bishop a4 or knight b to d2 and e8 promotes to queen with check!',
    )
  })

  it('strips markdown formatting without mangling normal English or decimals', () => {
    expect(cleanForSpeech('**Be** careful: `1.5` pawns is a big edge.\n- Keep the bishop active.')).toBe(
      'Be careful: 1.5 pawns is a big edge. Keep the bishop active.',
    )
  })
})

describe('splitSpokenSentences', () => {
  it('emits sentences incrementally while holding incomplete tails and ignoring move numbers/decimals', () => {
    let buf = ''
    const out: string[] = []

    const push = (delta: string, flush = false) => {
      buf += delta
      const res = splitSpokenSentences(buf, flush)
      buf = res.remainder
      out.push(...res.sentences)
    }

    push('White is up 1.5 pawns after 9. Ba4. ')
    expect(out).toEqual(['White is up 1.5 pawns after bishop a4.'])

    push('Look at Bxf7+ vs. ')
    expect(out).toHaveLength(1)

    push('O-O right now! ')
    expect(out).toEqual([
      'White is up 1.5 pawns after bishop a4.',
      'Look at bishop takes f7 with check vs. castles kingside right now!',
    ])

    push('That keeps the pin alive', true)
    expect(out).toEqual([
      'White is up 1.5 pawns after bishop a4.',
      'Look at bishop takes f7 with check vs. castles kingside right now!',
      'That keeps the pin alive',
    ])
    expect(buf).toBe('')
  })
})

describe('createTutorHarness', () => {
  it('runs multi-round tool calls, emits Orb whispers, and streams clean sentences across arbitrary SSE chunk splits', async () => {
    let callCount = 0
    const receivedBodies: Array<Record<string, unknown>> = []
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      callCount++
      receivedBodies.push(JSON.parse(String(init?.body)))
      if (callCount === 1) {
        return sseResponse(
          [
            { type: 'tool_call', id: 'tc-1', name: 'compare_siblings', arguments: '{"branchA":"Bb7","branchB":"Rb8"}' },
            { type: 'tool_call', id: 'tc-2', name: 'draw_board_marks', arguments: '{"arrows":[{"from":"b5","to":"a4","tone":"good"}]}' },
            { type: 'finish', reason: 'tool_calls' },
            '[DONE]',
          ],
          17, // split mid-JSON across chunks!
        )
      }
      return sseResponse(
        [
          { type: 'text', text: 'Against 8…Bb7, retreating with 9.Ba4 keeps pressure on c6. ' },
          { type: 'text', text: 'If you try 9.Bd3 instead, Black strikes back immediately with c5!' },
          { type: 'finish', reason: 'stop' },
          '[DONE]',
        ],
        13,
      )
    })

    const executed: string[] = []
    const executor: TutorToolExecutor = {
      execute: vi.fn(async (name: string) => {
        executed.push(name)
        return JSON.stringify({ ok: true, tool: name })
      }),
    }

    const harness = createTutorHarness({ executor, fetch: fetchMock as unknown as typeof fetch })
    const statuses: string[] = []
    const sentences: string[] = []
    const deltas: string[] = []

    const result = await harness.ask('Why Ba4 here instead of Bd3?', SAMPLE_CTX, {
      onStatus: (w) => statuses.push(w),
      onSentence: (s) => sentences.push(s),
      onTextDelta: (d) => deltas.push(d),
    })

    expect(callCount).toBe(2)
    expect(executed).toEqual(['compare_siblings', 'draw_board_marks'])
    expect(statuses).toEqual(['Comparing sibling lines…', 'Drawing board highlights…'])
    expect(sentences).toEqual([
      'Against bishop b7, retreating with bishop a4 keeps pressure on c6.',
      'If you try bishop d3 instead, Black strikes back immediately with c5!',
    ])
    expect(result).toEqual({
      spokenText:
        'Against bishop b7, retreating with bishop a4 keeps pressure on c6. If you try bishop d3 instead, Black strikes back immediately with c5!',
      toolCalls: 2,
    })
    expect(deltas.join('')).toContain('9.Ba4')

    // Second request includes assistant tool_calls + two tool messages in order
    const secondMessages = receivedBodies[1].messages as Array<{ role: string; tool_call_id?: string }>
    expect(secondMessages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'tool', 'tool'])
    expect(secondMessages[3].tool_call_id).toBe('tc-1')
    expect(secondMessages[4].tool_call_id).toBe('tc-2')

    // History retains concise Q&A and resets cleanly
    expect(harness.getHistory()).toHaveLength(2)
    harness.reset()
    expect(harness.getHistory()).toHaveLength(0)
  })

  it('caps rolling history to maxHistoryTurns exchanges and respects maxSteps by omitting tools on the final step', async () => {
    const toolFlags: boolean[] = []
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const body = JSON.parse(String(init?.body)) as { tools?: unknown[] }
      toolFlags.push(Array.isArray(body.tools) && body.tools.length > 0)
      if (body.tools) {
        return sseResponse([
          { type: 'tool_call', id: 'tc-loop', name: 'inspect_position', arguments: '{}' },
          { type: 'finish', reason: 'tool_calls' },
          '[DONE]',
        ])
      }
      return sseResponse([
        { type: 'text', text: 'Your bishop eyes f7 cleanly.' },
        { type: 'finish', reason: 'stop' },
        '[DONE]',
      ])
    })

    const executor: TutorToolExecutor = {
      execute: vi.fn(async () => JSON.stringify({ ok: true })),
    }

    const harness = createTutorHarness({
      executor,
      fetch: fetchMock as unknown as typeof fetch,
      maxSteps: 2,
      maxHistoryTurns: 1,
    })

    const r1 = await harness.ask('First question', SAMPLE_CTX)
    expect(toolFlags).toEqual([true, false])
    expect(r1.spokenText).toBe('Your bishop eyes f7 cleanly.')
    expect(harness.getHistory()).toHaveLength(2)

    await harness.ask('Second question', SAMPLE_CTX)
    // Capped at 1 exchange (2 messages)
    expect(harness.getHistory()).toHaveLength(2)
    expect(harness.getHistory()[0]).toEqual({ role: 'user', content: 'Second question' })
  })

  it('recovers cleanly from a throwing tool, propagates 503 unconfigured TutorApiError, and handles AbortSignal barge-in', async () => {
    // 1. Tool throws -> caught & passed back as error JSON
    let step = 0
    const fetchToolErr = vi.fn(async () => {
      step++
      if (step === 1) {
        return sseResponse([
          { type: 'tool_call', id: 'tc-err', name: 'evaluate_move', arguments: '{"move":"Ba4"}' },
          { type: 'finish', reason: 'tool_calls' },
          '[DONE]',
        ])
      }
      return sseResponse([
        { type: 'text', text: 'Stockfish was busy, but watch the c6 pawn.' },
        { type: 'finish', reason: 'stop' },
        '[DONE]',
      ])
    })
    const harnessErr = createTutorHarness({
      executor: { execute: vi.fn(async () => { throw new Error('Worker busy') }) },
      fetch: fetchToolErr as unknown as typeof fetch,
    })
    const recovered = await harnessErr.ask('Check Ba4', SAMPLE_CTX)
    expect(recovered.spokenText).toBe('Stockfish was busy, but watch the c6 pawn.')

    // 2. 503 unconfigured -> TutorApiError
    const fetch503 = vi.fn(async () =>
      new Response(JSON.stringify({ error: 'Missing key', code: 'unconfigured' }), {
        status: 503,
        headers: { 'content-type': 'application/json' },
      }),
    )
    const harness503 = createTutorHarness({
      executor: { execute: vi.fn(async () => '{}') },
      fetch: fetch503 as unknown as typeof fetch,
    })
    await expect(harness503.ask('Hello', SAMPLE_CTX)).rejects.toSatisfy(
      (e: unknown) => e instanceof TutorApiError && e.status === 503 && e.code === 'unconfigured',
    )

    // 3. AbortSignal barge-in
    const ac = new AbortController()
    ac.abort()
    await expect(harness503.ask('Interrupted', SAMPLE_CTX, { signal: ac.signal })).rejects.toMatchObject({
      name: 'AbortError',
    })
    expect(harness503.getHistory()).toHaveLength(0)
  })

  it('detects [NO_RESPONSE] case-insensitively before emitting any TTS sentence and skips history pollution', async () => {
    expect(isNoResponseText('[NO_RESPONSE]')).toBe(true)
    expect(isNoResponseText('  [no_response].  ')).toBe(true)
    expect(isNoResponseText('Watch the knight on f6.')).toBe(false)

    const seenUserContents: string[] = []
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { messages: Array<{ role: string; content: string }> }
      seenUserContents.push(body.messages.at(-1)?.content ?? '')
      return sseResponse(
        [
          { type: 'text', text: '  [' },
          { type: 'text', text: 'no_' },
          { type: 'text', text: 'response' },
          { type: 'text', text: ']. ' },
          { type: 'finish', reason: 'stop' },
          '[DONE]',
        ],
        5,
      )
    })

    const harness = createTutorHarness({
      executor: { execute: vi.fn(async () => '{}') },
      fetch: fetchMock as unknown as typeof fetch,
    })

    const emitted: string[] = []
    const res = await harness.ask('hmm let me see maybe knight here', SAMPLE_CTX, {
      turnKind: 'ambient',
      onSentence: (s) => emitted.push(s),
    })

    expect(res).toEqual({ spokenText: '', toolCalls: 0, silent: true })
    expect(emitted).toEqual([])
    expect(harness.getHistory()).toHaveLength(0)
    expect(seenUserContents[0]).toContain('[AMBIENT_SPEECH]')

    // Verify prompt includes whiteboard, ambient silence gate, and proactive trigger instructions
    const sys = buildTutorSystemPrompt(SAMPLE_CTX)
    expect(sys).toContain('teach_on_board')
    expect(sys).toContain('[NO_RESPONSE]')
    expect(sys).toContain('[PROACTIVE_INTRO]')
    expect(sys).toContain('[PROACTIVE_BRANCH_SWITCH]')
    expect(sys).toContain('[PROACTIVE_SLIP]')

    expect(formatTutorTurnMessage('Intro now', SAMPLE_CTX, 'proactive_intro')).toContain('[PROACTIVE_INTRO]')
    expect(formatTutorTurnMessage('Branch shifted', SAMPLE_CTX, 'proactive_branch_switch')).toContain(
      '[PROACTIVE_BRANCH_SWITCH]',
    )
    expect(formatTutorTurnMessage('Slip occurred', SAMPLE_CTX, 'proactive_slip')).toContain('[PROACTIVE_SLIP]')
  })

  it('finishes cleanly without duplicate prose when teach_on_board returns alreadyNarrated=true, and retries on validation failure', async () => {
    let calls = 0
    const fetchMock = vi.fn(async () => {
      calls++
      if (calls === 1) {
        return sseResponse([
          {
            type: 'tool_call',
            id: 'tc-wb-1',
            name: 'teach_on_board',
            arguments: JSON.stringify({
              beats: [
                { say: 'Watch what happens after 9.Bd3.', moves: ['Bd3', 'c5'] },
                { say: 'Now back at the fork, play 9.Ba4.', resetToStart: true, moves: ['Ba4'] },
              ],
            }),
          },
          { type: 'finish', reason: 'tool_calls' },
          '[DONE]',
        ])
      }
      throw new Error('Should not make a redundant extra round-trip after teach_on_board succeeds!')
    })

    const executor: TutorToolExecutor = {
      execute: vi.fn(async () =>
        JSON.stringify({
          ok: true,
          beatCount: 2,
          alreadyNarrated: true,
          narratedText: 'Watch what happens after 9.Bd3. Now back at the fork, play 9.Ba4.',
          summary: 'Beat 1 | Beat 2',
        }),
      ),
    }

    const harness = createTutorHarness({ executor, fetch: fetchMock as unknown as typeof fetch })
    const onSentence = vi.fn()
    const res = await harness.ask('Why not Bd3?', SAMPLE_CTX, { onSentence })

    expect(calls).toBe(1)
    expect(onSentence).not.toHaveBeenCalled()
    expect(res).toEqual({
      spokenText: 'Watch what happens after bishop d3. Now back at the fork, play bishop a4.',
      toolCalls: 1,
      narratedByWhiteboard: true,
    })
    expect(harness.getHistory()).toHaveLength(2)

    // When teach_on_board fails validation (ok: false), harness continues to next step so the model can recover!
    let retryCalls = 0
    const fetchRetry = vi.fn(async () => {
      retryCalls++
      if (retryCalls === 1) {
        return sseResponse([
          { type: 'tool_call', id: 'tc-wb-bad', name: 'teach_on_board', arguments: '{"beats":[{"say":"Bad","moves":["Qh9"]}]}' },
          { type: 'finish', reason: 'tool_calls' },
          '[DONE]',
        ])
      }
      return sseResponse([
        { type: 'text', text: 'Keep the bishop active on the a4 diagonal.' },
        { type: 'finish', reason: 'stop' },
        '[DONE]',
      ])
    })

    const retryHarness = createTutorHarness({
      executor: { execute: vi.fn(async () => JSON.stringify({ ok: false, error: 'Illegal move Qh9' })) },
      fetch: fetchRetry as unknown as typeof fetch,
    })
    const recovered = await retryHarness.ask('Show me why', SAMPLE_CTX)
    expect(retryCalls).toBe(2)
    expect(recovered).toEqual({
      spokenText: 'Keep the bishop active on the a4 diagonal.',
      toolCalls: 1,
    })
  })
})
