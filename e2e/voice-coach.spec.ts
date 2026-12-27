import { test, expect } from '@playwright/test';
import type { Page, Route } from '@playwright/test';
import { localDate } from '../src/progress/progress';
import { moveKey } from '../src/tree/annotations';
import { replayUcis } from '../src/tree/format';
import { oneTree } from '../src/tree/types';
import type { TutorContext } from '../src/tutor/context';
import { expectNoSeriousAxe } from './axe';
import { installFakeSupabase } from './fakes/account';
import { storeProgress } from './fakes/storage';
import { clickMove, movesPlayed, openPractice, status, treeOf, yourMoveAfter } from './practice';

// End-to-end coverage for Chesster's voice-over-first Chess Coach & deterministic tool harness:
// zero-text-box contract, unconfigured graceful fallback, multi-round SSE tool execution + voice-over
// + cinema subtitles + CC persistence + $0 cached replay, board choreography + Coach demo controls,
// navigate_practice live ChapterTree updates, strict zero-spoiler guard, and Explore + V shortcut.

const WAIT = { timeout: 15_000 };
const TREE = treeOf('italian');
const BAND = oneTree(TREE);

const TUTOR_CONFIGURED_STATUS = {
  configured: true,
  chatModel: 'google/gemini-2.5-flash',
  sttModel: 'openai/whisper-1',
  ttsModel: 'mistralai/voxtral-mini-tts-2603',
  ttsVoice: 'en_paul_neutral',
};

const TUTOR_UNCONFIGURED_STATUS = {
  configured: false,
  chatModel: '',
  sttModel: '',
  ttsModel: '',
  ttsVoice: '',
};

interface ChatRequestMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  name?: string;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
  }>;
}

interface ChatRequestBody {
  messages: ChatRequestMessage[];
  tools?: unknown[];
}

interface BrowserProbe {
  document: {
    activeElement: { blur?: () => void } | null;
  };
  localStorage: {
    getItem(key: string): string | null;
  };
  getComputedStyle(el: unknown): {
    backgroundImage: string;
  };
}

const blur = (page: Page) =>
  page.evaluate(() => {
    (globalThis as unknown as BrowserProbe).document.activeElement?.blur?.();
  });

/** Builds a valid silent 8-bit unsigned mono PCM WAV Buffer of `durationMs` at 8000 Hz. */
function makeSilentWav(durationMs: number): Buffer {
  const sampleRate = 8000;
  const numSamples = Math.max(80, Math.round((sampleRate * durationMs) / 1000));
  const buf = Buffer.alloc(44 + numSamples);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + numSamples, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16); // PCM subchunk size
  buf.writeUInt16LE(1, 20); // PCM format
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate, 28); // byte rate = sampleRate * 1 * 1
  buf.writeUInt16LE(1, 32); // block align
  buf.writeUInt16LE(8, 34); // bits per sample
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(numSamples, 40);
  buf.fill(0x80, 44); // unsigned 8-bit PCM midpoint (silence)
  return buf;
}

/** Encodes SSE data frames in the exact wire format consumed by `src/tutor/harness.ts`. */
function sseBody(events: Array<Record<string, unknown>>): string {
  return [...events.map((ev) => `data: ${JSON.stringify(ev)}\n\n`), 'data: [DONE]\n\n'].join('');
}

async function fulfillSse(route: Route, events: Array<Record<string, unknown>>): Promise<void> {
  await route.fulfill({
    status: 200,
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache',
    },
    body: sseBody(events),
  });
}

/** Extracts the serialized `TutorContext` JSON embedded in the user turn message sent to `/api/tutor/chat`. */
function parseTurnContext(body: ChatRequestBody): TutorContext {
  const userMsg = [...body.messages].reverse().find((m) => m.role === 'user');
  if (!userMsg?.content) throw new Error('No user message found in /api/tutor/chat payload');
  const prefix = '[Current board and repertoire state]\n';
  const start = userMsg.content.indexOf(prefix);
  const end = userMsg.content.indexOf('\n\nLearner says:');
  if (start === -1 || end === -1) throw new Error(`Unexpected user message format: ${userMsg.content.slice(0, 120)}`);
  return JSON.parse(userMsg.content.slice(start + prefix.length, end)) as TutorContext;
}

/**
 * Installs a lightweight deterministic fake `navigator.mediaDevices.getUserMedia` + `MediaRecorder`
 * so pressing `V` (or clicking the Coach Orb) enters real listening mode and emits a non-empty audio Blob
 * on stop, exercising the full `/api/tutor/transcribe` -> `/api/tutor/chat` -> `/api/tutor/speak` flow.
 */
async function installFakeMic(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const g = globalThis as unknown as Record<string, unknown> & {
      navigator?: Record<string, unknown>;
      Blob: new (parts: unknown[], opts?: { type?: string }) => unknown;
    };
    const fakeStream = {
      getTracks: () => [{ stop: () => {} }],
    };
    const mediaDevices = {
      getUserMedia: () => Promise.resolve(fakeStream),
    };
    if (g.navigator) {
      Object.defineProperty(g.navigator, 'mediaDevices', {
        value: mediaDevices,
        configurable: true,
      });
    }

    class FakeMediaRecorder {
      static isTypeSupported = (mime: string) => mime.includes('webm');
      mimeType = 'audio/webm';
      state: 'inactive' | 'recording' = 'inactive';
      ondataavailable: ((ev: { data: unknown }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;

      start(): void {
        this.state = 'recording';
      }

      stop(): void {
        if (this.state === 'inactive') return;
        this.state = 'inactive';
        const chunk = new g.Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81])], {
          type: this.mimeType,
        });
        this.ondataavailable?.({ data: chunk });
        this.onstop?.();
      }
    }

    g.MediaRecorder = FakeMediaRecorder;
  });
}

test.describe('Voice Coach', () => {
  test('zero-text-box contract: Practice and Explore render Coach Orb & ambient controls with zero inputs, textareas, or chat logs', async ({ page }) => {
    await page.route('**/api/tutor/status', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TUTOR_CONFIGURED_STATUS) }),
    );

    // Practice screen
    await openPractice(page);
    const bar = page.getByTestId('coach-bar');
    const stage = page.getByTestId('coach-stage');
    await expect(bar).toBeVisible();
    await expect(bar.getByTestId('coach-orb')).toBeVisible();
    await expect(bar.getByTestId('coach-trigger').first()).toBeVisible();
    await expect(bar.getByTestId('coach-cc')).toBeVisible();

    for (const selector of ['input', 'textarea', '[contenteditable="true"]', '[role="textbox"]', '[role="log"]']) {
      await expect(bar.locator(selector), `Practice coach-bar has no ${selector}`).toHaveCount(0);
      await expect(stage.locator(selector), `Practice coach-stage has no ${selector}`).toHaveCount(0);
    }
    await expect(page.locator('input, textarea'), 'Practice screen has zero text boxes while idle').toHaveCount(0);
    await expectNoSeriousAxe(page, { label: 'Practice with Voice Coach controls' });

    // Explore screen
    await page.goto('/#/learn/italian');
    await expect(page.locator('.app-header h1')).toHaveText('Italian Game', WAIT);
    await expect(bar).toBeVisible();
    await expect(bar.getByTestId('coach-orb')).toBeVisible();
    await expect(bar.getByTestId('coach-trigger').first()).toBeVisible();
    await expect(bar.getByTestId('coach-cc')).toBeVisible();

    for (const selector of ['input', 'textarea', '[contenteditable="true"]', '[role="textbox"]', '[role="log"]']) {
      await expect(bar.locator(selector), `Explore coach-bar has no ${selector}`).toHaveCount(0);
      await expect(stage.locator(selector), `Explore coach-stage has no ${selector}`).toHaveCount(0);
    }
    await expect(page.locator('input, textarea'), 'Explore screen has zero text boxes').toHaveCount(0);
    await expectNoSeriousAxe(page, { label: 'Explore with Voice Coach controls' });
  });

  test('unconfigured graceful fallback: status=false and 503 unconfigured show gentle dismissible whisper without breaking Practice', async ({ page }) => {
    // Path 1: /api/tutor/status returns { configured: false }
    let chatCalls = 0;
    await page.route('**/api/tutor/status', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TUTOR_UNCONFIGURED_STATUS) }),
    );
    await page.route('**/api/tutor/chat', (route) => {
      chatCalls++;
      return route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Voice Coach is not configured.', code: 'unconfigured' }),
      });
    });

    await openPractice(page);
    await page.getByTestId('coach-trigger').first().click();

    const notice = page.getByTestId('coach-error');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('OPENROUTER_API_KEY');
    expect(chatCalls, 'status=false short-circuits before calling chat').toBe(0);

    // Dismiss via × button
    await page.getByTestId('coach-error-dismiss').click();
    await expect(notice).toHaveCount(0);
    await expect(page.getByTestId('coach-bar')).toHaveAttribute('data-phase', 'idle');

    // Practice still works completely normally: play 1.e4
    await clickMove(page, 'e2e4');
    await expect.poll(async () => (await movesPlayed(page)).length, WAIT).toBe(2);
    await expect(status(page)).toHaveText('Your move', WAIT);

    // Path 2: /api/tutor/status says configured, but /api/tutor/chat returns 503 { code: 'unconfigured' }
    await page.unroute('**/api/tutor/status');
    await page.route('**/api/tutor/status', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TUTOR_CONFIGURED_STATUS) }),
    );
    await page.reload();
    await expect(status(page)).toHaveText('Your move', WAIT);

    await page.getByTestId('coach-trigger').first().click();
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('OPENROUTER_API_KEY');
    expect(chatCalls, 'chat was invoked once and returned 503').toBe(1);

    // Dismiss via Escape and verify Practice still plays smoothly
    await blur(page);
    await page.keyboard.press('Escape');
    await expect(notice).toHaveCount(0);
    await clickMove(page, 'e2e4');
    await expect.poll(async () => (await movesPlayed(page)).length, WAIT).toBe(2);
  });

  test('end-to-end tool calling, voice-over subtitles, CC toggle + reload persistence, cached Replay, board choreography, and Coach Demo', async ({ page }) => {
    const sentence1 = 'Develop your knights smoothly to control the center.';
    const sentence2 = 'Watch how both knights eye the central squares while keeping your king safe.';
    const silentWav = makeSilentWav(1_200);

    const chatBodies: ChatRequestBody[] = [];
    const spokenInputs: string[] = [];

    await page.route('**/api/tutor/status', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TUTOR_CONFIGURED_STATUS) }),
    );
    await page.route('**/api/tutor/speak', async (route) => {
      const body = route.request().postDataJSON() as { input?: string };
      if (typeof body.input === 'string') spokenInputs.push(body.input);
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'audio/wav' },
        body: silentWav,
      });
    });
    await page.route('**/api/tutor/chat', async (route) => {
      const body = route.request().postDataJSON() as ChatRequestBody;
      chatBodies.push(body);
      const hasToolResults = body.messages.some((m) => m.role === 'tool');
      if (!hasToolResults) {
        // Round 1: invoke inspect_position + draw_board_marks + demonstrate_line
        await fulfillSse(route, [
          {
            type: 'tool_call',
            id: 'call_inspect',
            name: 'inspect_position',
            arguments: JSON.stringify({}),
          },
          {
            type: 'tool_call',
            id: 'call_marks',
            name: 'draw_board_marks',
            arguments: JSON.stringify({
              arrows: [
                { from: 'g1', to: 'f3', tone: 'good' },
                { from: 'b1', to: 'c3', tone: 'accent' },
              ],
              squares: [
                { square: 'd5', tone: 'warn' },
                { square: 'e5', tone: 'danger' },
              ],
            }),
          },
          {
            type: 'tool_call',
            id: 'call_demo',
            name: 'demonstrate_line',
            arguments: JSON.stringify({
              moves: ['Nf3', 'Nc6', 'Nc3'],
              caption: 'Developing both knights toward the center',
            }),
          },
          { type: 'finish', reason: 'tool_calls' },
        ]);
      } else {
        // Round 2: stream two spoken sentences incrementally
        await fulfillSse(route, [
          { type: 'text', text: 'Develop your knights smoothly ' },
          { type: 'text', text: 'to control the center. ' },
          { type: 'text', text: 'Watch how both knights eye the central squares ' },
          { type: 'text', text: 'while keeping your king safe.' },
          { type: 'finish', reason: 'stop' },
        ]);
      }
    });

    await openPractice(page);
    await page.getByTestId('coach-trigger').first().click();

    // 1. Verify Round 2 received locally executed, verified tool results in exact order.
    await expect.poll(() => chatBodies.length, WAIT).toBe(2);
    const round2ToolMsgs = chatBodies[1].messages.filter((m) => m.role === 'tool');
    expect(round2ToolMsgs.map((m) => m.name)).toEqual(['inspect_position', 'draw_board_marks', 'demonstrate_line']);

    const inspectOut = JSON.parse(round2ToolMsgs[0].content ?? '{}') as {
      turn: string;
      legalMovesCount: number;
      inCheck: boolean;
      pieces: { white: { king: string[]; knight: string[] } };
    };
    expect(inspectOut.turn).toBe('white');
    expect(inspectOut.legalMovesCount).toBe(20);
    expect(inspectOut.inCheck).toBe(false);
    expect(inspectOut.pieces.white.king).toEqual(['e1']);
    expect(inspectOut.pieces.white.knight.sort()).toEqual(['b1', 'g1']);

    const marksOut = JSON.parse(round2ToolMsgs[1].content ?? '{}') as {
      ok: boolean;
      arrowsDrawn: number;
      squaresHighlighted: number;
    };
    expect(marksOut).toMatchObject({ ok: true, arrowsDrawn: 2, squaresHighlighted: 2 });

    const demoOut = JSON.parse(round2ToolMsgs[2].content ?? '{}') as {
      ok: boolean;
      movesSan: string[];
      plies: number;
      caption: string;
    };
    expect(demoOut).toMatchObject({
      ok: true,
      movesSan: ['Nf3', 'Nc6', 'Nc3'],
      plies: 3,
      caption: 'Developing both knights toward the center',
    });

    // 2. Verify single-sentence cinema subtitle appears while speaking, and CC toggle hides/shows it live.
    const subtitle = page.getByTestId('coach-subtitle');
    await expect(subtitle).toBeVisible(WAIT);
    const activeCaption = (await subtitle.textContent())?.trim() ?? '';
    expect([sentence1, sentence2]).toContain(activeCaption);
    expect(activeCaption, 'cinema subtitle shows one sentence at a time').not.toContain(`${sentence1} ${sentence2}`);

    const ccBtn = page.getByTestId('coach-cc');
    await expect(ccBtn).toHaveAttribute('aria-pressed', 'true');
    await ccBtn.click();
    await expect(ccBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(subtitle).toHaveCount(0);
    await ccBtn.click();
    await expect(ccBtn).toHaveAttribute('aria-pressed', 'true');

    // 3. Verify /api/tutor/speak received both spoken sentences.
    await expect.poll(() => spokenInputs.length, WAIT).toBe(2);
    expect(spokenInputs).toEqual([sentence1, sentence2]);

    // 4. Verify Board Choreography: 2 coach arrows + 2 highlighted squares on the board.
    await expect(page.locator('.practice-board path[marker-end*="-arrowhead-"]')).toHaveCount(2);
    for (const sq of ['d5', 'e5']) {
      const bgImg = await page
        .locator(`.practice-board [data-square="${sq}"] > div`)
        .evaluate((el) => (globalThis as unknown as BrowserProbe).getComputedStyle(el).backgroundImage);
      expect(bgImg, `coach highlight ring on ${sq}`).toContain('radial-gradient');
    }

    // 5. Verify Coach Demo banner, stepping, and locked drill dragging.
    const demoBar = page.getByTestId('coach-demo');
    await expect(demoBar).toBeVisible();
    await expect(demoBar).toContainText('Coach demo');
    await expect(page.getByTestId('coach-demo-caption')).toHaveText('Developing both knights toward the center');
    await expect(page.getByTestId('coach-demo-exit')).toHaveText('Back to drill');
    await expect(page.locator('.practice-board')).toHaveAttribute('data-coach-demo', 'true');

    // Drill dragging is locked while demo is active.
    const draggableStates = await page
      .locator('.practice-board [aria-roledescription="draggable"]')
      .evaluateAll((els) => els.map((el) => el.getAttribute('aria-disabled')));
    expect(draggableStates.length).toBeGreaterThan(0);
    expect(draggableStates.every((v) => v === 'true')).toBe(true);

    // Step to end & back using Coach demo controls and verify piece positions update.
    await expect(page.getByTestId('coach-demo-count')).toHaveText('3/3', WAIT);
    await expect(page.locator('.practice-board [data-square="f3"] [data-piece="wN"]')).toHaveCount(1);
    await expect(page.locator('.practice-board [data-square="c3"] [data-piece="wN"]')).toHaveCount(1);

    await page.getByTestId('coach-demo-prev').click();
    await expect(page.getByTestId('coach-demo-count')).toHaveText('2/3');
    await expect(page.locator('.practice-board [data-square="b1"] [data-piece="wN"]')).toHaveCount(1);
    await expect(page.locator('.practice-board [data-square="c3"] [data-piece="wN"]')).toHaveCount(0);

    await page.getByTestId('coach-demo-next').click();
    await expect(page.getByTestId('coach-demo-count')).toHaveText('3/3');
    await expect(page.locator('.practice-board [data-square="c3"] [data-piece="wN"]')).toHaveCount(1);

    // 6. Wait for voice-over playback to complete -> Replay appears and replays from cache ($0 API calls).
    await expect(page.getByTestId('coach-bar')).toHaveAttribute('data-phase', 'idle', WAIT);
    const replayBtn = page.getByTestId('coach-replay');
    await expect(replayBtn).toBeVisible();

    const speakCallsBeforeReplay = spokenInputs.length;
    await replayBtn.click();
    await expect(page.getByTestId('coach-bar')).toHaveAttribute('data-phase', 'speaking', WAIT);
    await expect(subtitle).toBeVisible(WAIT);
    await expect(subtitle).toHaveText(sentence1);
    await expect(page.getByTestId('coach-bar')).toHaveAttribute('data-phase', 'idle', WAIT);
    expect(spokenInputs.length, 'Replay reuses cached audio with zero extra /api/tutor/speak requests').toBe(speakCallsBeforeReplay);

    // 7. Exit Coach Demo cleanly via Escape -> board restores live drill position and unlocks dragging.
    await blur(page);
    await page.keyboard.press('Escape');
    await expect(demoBar).toHaveCount(0);
    await expect(page.locator('.practice-board')).not.toHaveAttribute('data-coach-demo');
    await expect(page.locator('.practice-board [data-square="g1"] [data-piece="wN"]')).toHaveCount(1);
    await expect(page.locator('.practice-board [data-square="e2"] [aria-roledescription="draggable"]')).toHaveAttribute('aria-disabled', 'false');

    // 8. Re-trigger demo and exit cleanly by clicking the board (must NOT play a move on the live drill).
    await page.getByTestId('coach-trigger').first().click();
    await expect(demoBar).toBeVisible(WAIT);
    await expect(page.getByTestId('coach-bar')).toHaveAttribute('data-phase', 'idle', WAIT);
    await page.locator('.practice-board [data-square="e2"]').click();
    await expect(demoBar).toHaveCount(0);
    expect(await movesPlayed(page), 'clicking board to exit demo never plays a drill move').toEqual([]);

    // 9. CC toggle persists across full page reload via localStorage.
    await ccBtn.click();
    await expect(ccBtn).toHaveAttribute('aria-pressed', 'false');
    expect(await page.evaluate(() => (globalThis as unknown as BrowserProbe).localStorage.getItem('chesster.coach.captions'))).toBe('false');

    await page.reload();
    await expect(status(page)).toHaveText('Your move', WAIT);
    await expect(page.getByTestId('coach-cc')).toHaveAttribute('aria-pressed', 'false');
    await page.getByTestId('coach-cc').click();
    await expect(page.getByTestId('coach-cc')).toHaveAttribute('aria-pressed', 'true');
  });

  test('navigate_practice directive updates ChapterTree branch scope and active leaf line live after Round 2 speaks', async ({ page }) => {
    const polerioBranchId = 'g8f6.f3g5.d7d5.e4d5.c6a5.c4b5';
    const polerioRedactedId = 'opp:g8f6.d7d5.c6a5';
    const traxlerLeafId = 'g8f6.f3g5.f8c5.c4f7';
    let scriptedDirective: { action: 'scope_branch' | 'clear_scope' | 'jump_line'; nodeId?: string } = {
      action: 'scope_branch',
      nodeId: polerioRedactedId,
    };
    const spokenInputs: string[] = [];

    await page.route('**/api/tutor/status', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TUTOR_CONFIGURED_STATUS) }),
    );
    await page.route('**/api/tutor/speak', async (route) => {
      const body = route.request().postDataJSON() as { input?: string };
      if (typeof body.input === 'string') spokenInputs.push(body.input);
      await route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav' }, body: makeSilentWav(250) });
    });
    await page.route('**/api/tutor/chat', async (route) => {
      const body = route.request().postDataJSON() as ChatRequestBody;
      const hasTool = body.messages.some((m) => m.role === 'tool');
      if (!hasTool) {
        await fulfillSse(route, [
          {
            type: 'tool_call',
            id: 'call_nav',
            name: 'navigate_practice',
            arguments: JSON.stringify(scriptedDirective),
          },
          { type: 'finish', reason: 'tool_calls' },
        ]);
      } else {
        await fulfillSse(route, [
          { type: 'text', text: 'Updated your practice focus.' },
          { type: 'finish', reason: 'stop' },
        ]);
      }
    });

    await openPractice(page);
    const tree = page.getByTestId('chapter-tree');
    await expect(tree).toBeVisible();
    await expect(tree.getByTestId('chapter-scope')).toHaveCount(0);

    // 1. scope_branch via spoiler-safe opp:... nodeId speaks Round 2 confirmation then scopes ChapterTree to Polerio Defense live.
    const polerioBranch = tree.locator(`[data-testid="chapter-branch"][data-node-id="${polerioBranchId}"]`);
    const polerioLeaves = await polerioBranch
      .getByTestId('session-line')
      .evaluateAll((els) => els.map((el) => el.getAttribute('data-leaf')!));
    expect(polerioLeaves.length).toBeGreaterThan(0);
    expect(polerioLeaves.length).toBeLessThan(13);

    await page.getByTestId('coach-trigger').first().click();

    await expect(tree.getByTestId('chapter-scope')).toBeVisible(WAIT);
    expect(spokenInputs, 'Round 2 spoke confirmation before scoping').toContain('Updated your practice focus.');
    await expect(polerioBranch).toHaveAttribute('data-scoped', 'true');
    await expect(polerioBranch.locator(':scope > .chapter-branch-row > [data-testid="chapter-branch-scope"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(tree.locator('[data-testid="session-line"][data-dim="true"]')).toHaveCount(13 - polerioLeaves.length);
    const scopedActiveLeaf = await tree.locator('[data-testid="session-line"][data-state="now"]').getAttribute('data-leaf');
    expect(polerioLeaves, 'active line is inside the scoped Polerio branch').toContain(scopedActiveLeaf);

    // 2. clear_scope removes branch scope live.
    scriptedDirective = { action: 'clear_scope' };
    await page.getByTestId('coach-trigger').first().click();
    await expect(tree.getByTestId('chapter-scope')).toHaveCount(0, WAIT);
    await expect(tree.locator('[data-dim="true"]')).toHaveCount(0);

    // 3. jump_line jumps directly to the Traxler Counterattack leaf line live.
    scriptedDirective = { action: 'jump_line', nodeId: traxlerLeafId };
    await page.getByTestId('coach-trigger').first().click();
    await expect(tree.locator(`[data-testid="session-line"][data-leaf="${traxlerLeafId}"]`)).toHaveAttribute('data-state', 'now', WAIT);
    await expect(page.getByTestId('practice-line-name')).toContainText('Traxler Counterattack');
  });

  test('zero-spoiler guard: outbound /api/tutor/chat payload never leaks the hidden expected learner move when answerHidden is true', async ({ page }) => {
    const capturedBodies: ChatRequestBody[] = [];
    let attemptSpoilerDemo = false;

    // Seed 4.Ng5 as a Learning (clean: 0) due move so:
    // (a) it is eligible for recentSlips (proving recentSlips redacts the hidden move), and
    // (b) a single wrong attempt climbs only to the idea cue without revealing the move (answerHidden stays true).
    const ng5Fen = replayUcis(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6']).at(-1)!.fen;
    const ng5Key = moveKey(ng5Fen, 'f3g5');
    await storeProgress(page, {
      version: 1,
      moves: {
        [ng5Key]: { state: 'learning', clean: 0, due: localDate(Date.now()), last: Date.now() - 86_400_000 },
      },
      openingIndex: {},
      days: {},
      goal: 20,
    });

    await page.route('**/api/tutor/status', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TUTOR_CONFIGURED_STATUS) }),
    );
    await page.route('**/api/tutor/speak', (route) =>
      route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav' }, body: makeSilentWav(250) }),
    );
    await page.route('**/api/tutor/chat', async (route) => {
      const body = route.request().postDataJSON() as ChatRequestBody;
      capturedBodies.push(body);
      const hasTool = body.messages.some((m) => m.role === 'tool');
      if (attemptSpoilerDemo && !hasTool) {
        await fulfillSse(route, [
          {
            type: 'tool_call',
            id: 'call_spoiler_demo',
            name: 'demonstrate_line',
            arguments: JSON.stringify({ moves: ['Ng5', 'd5'], caption: 'Attempted spoiler' }),
          },
          { type: 'finish', reason: 'tool_calls' },
        ]);
      } else {
        await fulfillSse(route, [
          { type: 'text', text: 'Look for a sharp way to increase pressure on the vulnerable f7 point.' },
          { type: 'finish', reason: 'stop' },
        ]);
      }
    });

    await openPractice(page);

    // Play 3 moves to reach 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 — where White's hidden book move is 4.Ng5 (f3g5).
    for (let i = 0; i < 3; i++) {
      const moves = await movesPlayed(page);
      await clickMove(page, yourMoveAfter(TREE, BAND, moves));
      await expect.poll(async () => (await movesPlayed(page)).length, WAIT).toBe(moves.length + 2);
      await expect(status(page)).toHaveText('Your move', WAIT);
    }
    const movesAtFork = await movesPlayed(page);
    expect(movesAtFork).toEqual(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6']);
    expect(yourMoveAfter(TREE, BAND, movesAtFork)).toBe('f3g5');

    const assertNoSpoilerLeak = (payload: ChatRequestBody, label: string) => {
      const systemMsg = payload.messages.find((m) => m.role === 'system')?.content ?? '';
      expect(systemMsg, `${label}: system prompt enforces zero-spoiler rule`).toContain('STRICT ZERO-SPOILER RULE');
      expect(systemMsg, `${label}: system prompt notes answerHidden=TRUE`).toContain('repertoire.answerHidden is TRUE');

      const ctx = parseTurnContext(payload);
      expect(ctx.mode).toBe('practice');
      expect(ctx.repertoire.answerHidden, `${label}: answerHidden`).toBe(true);
      expect(ctx.repertoire.expectedMove, `${label}: expectedMove omitted`).toBeNull();
      expect(ctx.repertoire.atPositionNote, `${label}: atPositionNote omitted`).toBeNull();
      expect(ctx.recentSlips.some((s) => s.key === ng5Key || s.san === 'Ng5'), `${label}: recentSlips redacted`).toBe(false);

      // Exclude only `position.legalMovesSan` (which enumerates every legal move in the position) and verify
      // neither the expected SAN ("Ng5") nor UCI ("f3g5") leaks anywhere in the context or system prompt.
      const sanitizedCtx = {
        ...ctx,
        position: { ...ctx.position, legalMovesSan: [] },
      };
      const serialized = `${systemMsg}\n${JSON.stringify(sanitizedCtx)}`;
      expect(serialized, `${label}: hidden move UCI f3g5 must never leak`).not.toContain('f3g5');
      expect(serialized, `${label}: hidden move SAN Ng5 must never leak`).not.toContain('Ng5');
      expect(ctx.chapter?.nodeId ?? '', `${label}: chapter nodeId redacted`).not.toContain('f3g5');
      return ctx;
    };

    // 1. Before any slip: ask Voice Coach while answerHidden === true, and verify demonstrate_line blocks playing hidden 4.Ng5.
    attemptSpoilerDemo = true;
    await page.getByTestId('coach-trigger').first().click();
    await expect.poll(() => capturedBodies.length, WAIT).toBe(2);
    assertNoSpoilerLeak(capturedBodies[0], 'pre-slip');
    const demoToolReply = capturedBodies[1].messages.find((m) => m.role === 'tool');
    expect(JSON.parse(demoToolReply?.content ?? '{}')).toMatchObject({ ok: false });
    await expect(page.getByTestId('coach-demo'), 'hidden repertoire move must never be demonstrated').toHaveCount(0);
    await expect(page.getByTestId('coach-bar')).toHaveAttribute('data-phase', 'idle', WAIT);

    // 2. Make a wrong attempt (4.d3) on this Learning move: answerHidden stays true and triggers adapt to "Why not d3?" + "Idea hint".
    attemptSpoilerDemo = false;
    await clickMove(page, 'd2d3');
    await expect(page.getByTestId('practice-slip')).toBeVisible();
    await expect(page.getByTestId('coach-trigger').nth(0)).toHaveText('Why not d3?');
    await expect(page.getByTestId('coach-trigger').nth(1)).toHaveText('Idea hint');

    await page.getByTestId('coach-trigger').first().click();
    await expect.poll(() => capturedBodies.length, WAIT).toBe(3);
    const postSlipCtx = assertNoSpoilerLeak(capturedBodies[2], 'post-slip');
    expect(postSlipCtx.repertoire.lastSlip?.triedSan).toBe('d3');
    expect(postSlipCtx.repertoire.lastSlip?.triedUci).toBe('d2d3');
    await expect(page.getByTestId('coach-bar')).toHaveAttribute('data-phase', 'idle', WAIT);

    // 3. Stepping back 1 ply into history review while the live move is unanswered STILL keeps answerHidden === true.
    await blur(page);
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('practice-reviewing')).toBeVisible();
    await page.getByTestId('coach-trigger').first().click();
    await expect.poll(() => capturedBodies.length, WAIT).toBe(4);
    assertNoSpoilerLeak(capturedBodies[3], 'reviewing-history');
  });

  test('Explore Voice Coach flow and V keyboard shortcut (transcribe -> chat -> choreography -> demo exit)', async ({ page }) => {
    const spokenReply = 'Bishop to c4 targets the weak f7 square before Black castles.';
    const transcribeBodies: Array<{ data?: string; format?: string; prompt?: string }> = [];
    const chatBodies: ChatRequestBody[] = [];
    const spokenInputs: string[] = [];

    await installFakeMic(page);
    await installFakeSupabase(page);
    await page.route('**/api/tutor/status', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TUTOR_CONFIGURED_STATUS) }),
    );
    await page.route('**/api/tutor/transcribe', async (route) => {
      transcribeBodies.push(route.request().postDataJSON() as { data?: string; format?: string; prompt?: string });
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ text: 'Why is bishop to c4 played here?' }),
      });
    });
    await page.route('**/api/tutor/speak', async (route) => {
      const body = route.request().postDataJSON() as { input?: string };
      if (typeof body.input === 'string') spokenInputs.push(body.input);
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'audio/wav' },
        body: makeSilentWav(700),
      });
    });
    await page.route('**/api/tutor/chat', async (route) => {
      const body = route.request().postDataJSON() as ChatRequestBody;
      chatBodies.push(body);
      const hasTool = body.messages.some((m) => m.role === 'tool');
      if (!hasTool) {
        await fulfillSse(route, [
          {
            type: 'tool_call',
            id: 'call_explore_marks',
            name: 'draw_board_marks',
            arguments: JSON.stringify({
              arrows: [{ from: 'c4', to: 'f7', tone: 'danger' }],
              squares: [{ square: 'f7', tone: 'danger' }],
            }),
          },
          {
            type: 'tool_call',
            id: 'call_explore_demo',
            name: 'demonstrate_line',
            arguments: JSON.stringify({
              moves: ['Nf6', 'Ng5', 'd5'],
              caption: 'Two Knights pressure on f7',
            }),
          },
          { type: 'finish', reason: 'tool_calls' },
        ]);
      } else {
        await fulfillSse(route, [
          { type: 'text', text: spokenReply },
          { type: 'finish', reason: 'stop' },
        ]);
      }
    });

    await page.goto('/#/learn/italian');
    await expect(page.locator('.app-header h1')).toHaveText('Italian Game', WAIT);
    await expect(page.locator('[data-testid="line-move"][aria-current="step"]')).toHaveCount(1);

    // V must be ignored while the "?" Shortcuts dialog is open.
    await page.keyboard.press('?');
    await expect(page.getByRole('dialog', { name: 'Shortcuts' })).toBeVisible();
    await page.keyboard.press('v');
    await expect(page.getByTestId('coach-bar')).toHaveAttribute('data-phase', 'idle');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Shortcuts' })).toBeHidden();

    // Press V to start listening, then V again to send the captured audio to /api/tutor/transcribe.
    await blur(page);
    await page.keyboard.press('v');
    await expect(page.getByTestId('coach-bar')).toHaveAttribute('data-phase', 'listening', WAIT);
    await expect(page.getByTestId('coach-orb')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('coach-phase-label')).toHaveText('Listening…');

    await page.keyboard.press('v');

    await expect.poll(() => transcribeBodies.length, WAIT).toBe(1);
    expect(transcribeBodies[0].format).toBe('webm');
    expect((transcribeBodies[0].data ?? '').length).toBeGreaterThan(0);
    expect(transcribeBodies[0].prompt ?? '').toContain('Italian Game');

    // Verify /api/tutor/chat received Explore context (answerHidden: false) + transcribed question.
    await expect.poll(() => chatBodies.length, WAIT).toBe(2);
    const exploreCtx = parseTurnContext(chatBodies[0]);
    expect(exploreCtx.mode).toBe('explore');
    expect(exploreCtx.repertoire.answerHidden).toBe(false);
    const firstUserMsg = chatBodies[0].messages.find((m) => m.role === 'user')?.content ?? '';
    expect(firstUserMsg).toContain('Learner says: Why is bishop to c4 played here?');

    // Verify spoken subtitle, board marks, and Explore's "Back to line" demo banner.
    await expect(page.getByTestId('coach-subtitle')).toHaveText(spokenReply, WAIT);
    expect(spokenInputs).toEqual([spokenReply]);
    await expect(page.getByTestId('coach-demo')).toBeVisible();
    await expect(page.getByTestId('coach-demo-exit')).toHaveText('Back to line');
    await expect(page.getByTestId('coach-demo-count')).toHaveText('3/3', WAIT);

    // ArrowLeft steps the Coach demo back without altering Explore's own move cursor (still on 3.Bc4).
    const activeExploreMoveBefore = await page.locator('[data-testid="line-move"][aria-current="step"]').textContent();
    await blur(page);
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('coach-demo-count')).toHaveText('2/3');
    await expect(page.locator('[data-testid="line-move"][aria-current="step"]')).toHaveText(activeExploreMoveBefore!);

    // Wait for audio to finish and exit demo cleanly via "Back to line".
    await expect(page.getByTestId('coach-bar')).toHaveAttribute('data-phase', 'idle', WAIT);
    await page.getByTestId('coach-demo-exit').click();
    await expect(page.getByTestId('coach-demo')).toHaveCount(0);
    await expect(page.locator('.board-wrapper [data-square="c4"] [data-piece="wB"]')).toHaveCount(1);
  });
});
