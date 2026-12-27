import { test, expect } from '@playwright/test';
import type { Locator, Page, Route } from '@playwright/test';
import { localDate } from '../src/progress/progress';
import { moveKey } from '../src/tree/annotations';
import { replayUcis } from '../src/tree/format';
import { oneTree } from '../src/tree/types';
import type { TutorContext } from '../src/tutor/context';
import { expectNoSeriousAxe } from './axe';
import { installFakeSupabase } from './fakes/account';
import { storeProgress } from './fakes/storage';
import { clickMove, movesPlayed, openPractice, status, treeOf, yourMoveAfter } from './practice';

// End-to-end coverage for Chesster's 3-column Coach Studio, clean accordion ChapterTree,
// restrained hands-free Live Tutor, synchronized beat-by-beat Whiteboard (`teach_on_board`),
// strict zero-spoiler guard, `navigate_practice` live updates, and Explore + `V` shortcut.

const WAIT = { timeout: 15_000 };
const TREE = treeOf('italian');
const BAND = oneTree(TREE);

const FRIED_LIVER_BRANCH_ID = 'g8f6.f3g5.d7d5.e4d5.f6d5.g5f7.e8f7.d1f3';
const POLERIO_BRANCH_ID = 'g8f6.f3g5.d7d5.e4d5.c6a5.c4b5';
const POLERIO_REDACTED_ID = 'opp:g8f6.d7d5.c6a5';
const POLERIO_BB7_LEAF_ID = 'g8f6.f3g5.d7d5.e4d5.c6a5.c4b5.c7c6.d5c6.b7c6.d1f3.c8b7.b5a4';
const POLERIO_BE7_LEAF_ID = 'g8f6.f3g5.d7d5.e4d5.c6a5.c4b5.c7c6.d5c6.b7c6.d1f3.f8e7.b5d3';
const TRAXLER_LEAF_ID = 'g8f6.f3g5.f8c5.c4f7';

const TUTOR_CONFIGURED_STATUS = {
  configured: true,
  chatModel: 'google/gemini-4-hydrogen',
  sttModel: 'openai/gpt-transcribe',
  ttsModel: 'elevenlabs/eleven-v4-turbo',
  ttsVoice: 'george',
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

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface BrowserProbe {
  document: {
    activeElement: { blur?: () => void } | null;
    documentElement: {
      scrollWidth: number;
      clientWidth: number;
      scrollHeight: number;
      clientHeight: number;
    };
  };
  localStorage: {
    getItem(key: string): string | null;
  };
  getComputedStyle(el: unknown): {
    backgroundImage: string;
    opacity: string;
  };
  __setFakeMicSpeaking?: (speaking: boolean) => void;
  __advanceCoachClock?: (ms: number) => void;
}

const blur = (page: Page) =>
  page.evaluate(() => {
    (globalThis as unknown as BrowserProbe).document.activeElement?.blur?.();
  });

const normalizeSpaces = (s: string | null): string => (s ?? '').replace(/\s+/g, ' ').trim();

/** Returns true if two bounding boxes overlap by more than 0.5px on both axes. */
function boxesOverlap(a: Box, b: Box): boolean {
  const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return overlapX > 0.5 && overlapY > 0.5;
}

/** Asserts that `target` is visible and has 0 intersection with `board`. */
async function expectZeroOverlap(target: Locator, board: Box, label: string): Promise<Box> {
  await expect(target, `${label} is visible`).toBeVisible(WAIT);
  const box = await target.boundingBox();
  expect(box, `${label} has bounding box`).not.toBeNull();
  expect(
    boxesOverlap(box!, board),
    `${label} (${JSON.stringify(box)}) must not intersect .board-wrapper (${JSON.stringify(board)})`,
  ).toBe(false);
  return box!;
}

/** Builds a valid silent 8-bit unsigned mono PCM WAV Buffer of `durationMs` at 8000 Hz. */
function makeSilentWav(durationMs: number): Buffer {
  const sampleRate = 8000;
  const numSamples = Math.max(80, Math.round((sampleRate * durationMs) / 1000));
  const buf = Buffer.alloc(44 + numSamples);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + numSamples, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate, 28);
  buf.writeUInt16LE(1, 32);
  buf.writeUInt16LE(8, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(numSamples, 40);
  buf.fill(0x80, 44);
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

function lastUserMessage(body: ChatRequestBody): string {
  const userMsg = [...body.messages].reverse().find((m) => m.role === 'user');
  if (!userMsg?.content) throw new Error('No user message found in /api/tutor/chat payload');
  return userMsg.content;
}

/** Extracts the serialized `TutorContext` JSON embedded in the user turn message sent to `/api/tutor/chat`. */
function parseTurnContext(body: ChatRequestBody): TutorContext {
  const content = lastUserMessage(body);
  const prefix = '[Current board and repertoire state]\n';
  const start = content.indexOf(prefix);
  if (start === -1) throw new Error(`Missing state header in user message: ${content.slice(0, 120)}`);
  const end = content.indexOf('\n\n', start + prefix.length);
  if (end === -1) throw new Error(`Missing separator after state JSON: ${content.slice(0, 120)}`);
  return JSON.parse(content.slice(start + prefix.length, end)) as TutorContext;
}

/**
 * Installs deterministic fake `getUserMedia`, `MediaRecorder`, `AudioContext` (for continuous VAD metering),
 * and an optional `Date.now` offset helper (`__advanceCoachClock`) so Live Tutor hands-free VAD utterances
 * and proactive cooldown windows run reliably in real Chromium without blocking WebAudio / HTMLAudio timers.
 */
async function installFakeLiveMic(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const g = globalThis as unknown as Record<string, unknown> & {
      navigator?: Record<string, unknown>;
      Date: { now: () => number };
      Blob: new (parts: unknown[], opts?: { type?: string }) => unknown;
    };

    let clockOffset = 0;
    const realDateNow = g.Date.now.bind(g.Date);
    g.Date.now = () => realDateNow() + clockOffset;
    g.__advanceCoachClock = (ms: number) => {
      clockOffset += ms;
    };

    let micSpeaking = false;
    g.__setFakeMicSpeaking = (speaking: boolean) => {
      micSpeaking = speaking;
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

    class FakeAnalyser {
      fftSize = 512;
      private isMicSource = false;

      markMic(): void {
        this.isMicSource = true;
      }

      connect(): void {}

      getByteTimeDomainData(buf: Uint8Array): void {
        if (this.isMicSource && micSpeaking) {
          for (let i = 0; i < buf.length; i++) buf[i] = i % 2 === 0 ? 196 : 60;
        } else {
          buf.fill(128);
        }
      }
    }

    class FakeAudioContext {
      state: 'running' | 'closed' = 'running';
      destination = {};

      resume(): Promise<void> {
        return Promise.resolve();
      }

      close(): Promise<void> {
        this.state = 'closed';
        return Promise.resolve();
      }

      createAnalyser(): FakeAnalyser {
        return new FakeAnalyser();
      }

      createMediaStreamSource(): { connect: (dest: FakeAnalyser) => void } {
        return {
          connect(dest: FakeAnalyser) {
            dest?.markMic?.();
          },
        };
      }

      createMediaElementSource(): { connect: () => void } {
        return { connect() {} };
      }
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

    g.AudioContext = FakeAudioContext;
    g.MediaRecorder = FakeMediaRecorder;
  });
}

/** Pulses the fake continuous VAD mic above speechThreshold long enough to record and slice one ambient utterance. */
async function emitAmbientSpeechBurst(page: Page): Promise<void> {
  await page.evaluate(() => {
    (globalThis as unknown as BrowserProbe).__setFakeMicSpeaking?.(true);
  });
  await page.waitForTimeout(550);
  await page.evaluate(() => {
    (globalThis as unknown as BrowserProbe).__setFakeMicSpeaking?.(false);
  });
  // Allow RMS smoothing decay (~350ms) + silenceMs (1100ms) + margin.
  await page.waitForTimeout(1_600);
}

/** Advances the fake `Date.now` offset past the 12s proactive silence cooldown without interrupting real timers. */
async function advancePastProactiveCooldown(page: Page, ms = 13_000): Promise<void> {
  await page.evaluate((delta) => {
    (globalThis as unknown as BrowserProbe).__advanceCoachClock?.(delta);
  }, ms);
}

/** Seeds a 3-day streak + 26/20 reviews today so tests prove removed goal/streak chrome never appears even when active. */
function activeStreakProgress(): Record<string, unknown> {
  const now = Date.now();
  const d0 = localDate(now);
  const d1 = localDate(now - 86_400_000);
  const d2 = localDate(now - 2 * 86_400_000);
  return {
    version: 1,
    moves: {},
    openingIndex: {},
    days: {
      [d2]: { reviews: 20, goal: 20 },
      [d1]: { reviews: 22, goal: 20 },
      [d0]: { reviews: 26, goal: 20 },
    },
    goal: 20,
    celebrated: { goalDay: d0, openings: [] },
  };
}

test.describe('Voice Coach Studio & Live Tutor', () => {
  test('off-board layout & zero overlap across desktop (1440×900), tablet (900×700), and phone (390×844) + Explore', async ({ page }) => {
    test.setTimeout(90_000);
    const beat1Say = 'First, develop the kingside knight to pressure the central dark squares.';
    const beat2Say = 'Notice how the bishop diagonal stays wide open without crowding the board.';
    const silentWav = makeSilentWav(1_800);

    await storeProgress(page, activeStreakProgress());
    await page.route('**/api/tutor/status', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TUTOR_CONFIGURED_STATUS) }),
    );
    await page.route('**/api/tutor/speak', (route) =>
      route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav' }, body: silentWav }),
    );
    await page.route('**/api/tutor/chat', async (route) => {
      await fulfillSse(route, [
        {
          type: 'tool_call',
          id: 'call_wb_layout',
          name: 'teach_on_board',
          arguments: JSON.stringify({
            beats: [
              {
                say: beat1Say,
                moves: ['Nf3', 'Nc6'],
                arrows: [{ from: 'g1', to: 'f3', tone: 'accent' }],
                squares: [{ square: 'e5', tone: 'warn' }],
              },
              {
                say: beat2Say,
                resetToStart: true,
                moves: ['d4', 'd5'],
                arrows: [{ from: 'd2', to: 'd4', tone: 'good' }],
                squares: [{ square: 'd4', tone: 'good' }],
              },
            ],
          }),
        },
        { type: 'finish', reason: 'tool_calls' },
      ]);
    });

    for (const vp of [
      { name: 'desktop', width: 1440, height: 900 },
      { name: 'tablet', width: 900, height: 700 },
      { name: 'phone', width: 390, height: 844 },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await openPractice(page);

      const studio = page.getByTestId('coach-studio');
      await expect(studio, `${vp.name}: coach-studio visible`).toBeVisible();
      await expect(studio.getByTestId('coach-tutor-toggle')).toBeVisible();
      await expect(studio.getByTestId('coach-captions-toggle')).toBeVisible();

      // Zero inputs/textareas/chat logs, zero removed GoalRing / StreakChip, zero Compare lines / Coach plan buttons.
      for (const sel of ['input', 'textarea', '[contenteditable="true"]', '[role="textbox"]', '[role="log"]']) {
        await expect(page.locator(sel), `${vp.name}: no ${sel}`).toHaveCount(0);
      }
      await expect(page.getByTestId('practice-goal'), `${vp.name}: GoalRing removed`).toHaveCount(0);
      await expect(page.getByTestId('streak-chip'), `${vp.name}: StreakChip removed`).toHaveCount(0);
      await expect(
        page.getByRole('button', { name: /Compare lines|Coach plan/i }),
        `${vp.name}: no Compare lines or Coach plan button`,
      ).toHaveCount(0);

      // Trigger whiteboard and pin on Beat 2 via Next so banner & subtitle stay stably visible through axe + geometry checks.
      await studio.getByTestId('coach-trigger').click();
      await expect(page.getByTestId('coach-demo-banner'), `${vp.name}: whiteboard banner visible`).toBeVisible(WAIT);
      await expect(page.getByTestId('coach-subtitle'), `${vp.name}: off-board subtitle visible`).toBeVisible(WAIT);
      await page.getByTestId('coach-demo-next').click();
      await expect(page.getByTestId('coach-demo-banner')).toContainText('Whiteboard · Beat 2 of 2');
      await expect(page.getByTestId('coach-subtitle')).toHaveText(beat2Say);

      const boardBox = await page.locator('.board-wrapper').first().boundingBox();
      expect(boardBox, `${vp.name}: .board-wrapper has box`).not.toBeNull();
      await expectZeroOverlap(studio, boardBox!, `${vp.name} coach-studio`);
      await expectZeroOverlap(page.getByTestId('coach-subtitle'), boardBox!, `${vp.name} coach-subtitle`);
      await expectZeroOverlap(page.getByTestId('coach-demo-banner'), boardBox!, `${vp.name} coach-demo-banner`);

      const overflow = await page.evaluate(() => {
        const d = (globalThis as unknown as BrowserProbe).document.documentElement;
        return { x: d.scrollWidth - d.clientWidth, y: d.scrollHeight - d.clientHeight };
      });
      expect(overflow.x, `${vp.name}: zero horizontal overflow`).toBeLessThanOrEqual(0);
      expect(overflow.y, `${vp.name}: zero vertical overflow`).toBeLessThanOrEqual(0);
      await expectNoSeriousAxe(page, { label: `Practice Coach Studio (${vp.name})` });

      // Exit whiteboard before moving to next viewport.
      await page.getByTestId('coach-demo-exit').click();
      await expect(page.getByTestId('coach-demo-banner')).toHaveCount(0);
    }

    // Explore screen at desktop 1440×900: off-board Coach Studio inside .moves-panel with zero overlap.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#/learn/italian');
    await expect(page.locator('.app-header h1')).toHaveText('Italian Game', WAIT);
    const exploreStudio = page.locator('.moves-panel').getByTestId('coach-studio');
    await expect(exploreStudio).toBeVisible();
    await expect(page.getByTestId('streak-chip')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Compare lines|Coach plan/i })).toHaveCount(0);
    for (const sel of ['input', 'textarea', '[contenteditable="true"]', '[role="textbox"]', '[role="log"]']) {
      await expect(page.locator(sel), `Explore: no ${sel}`).toHaveCount(0);
    }
    const exploreBoard = await page.locator('.board-wrapper').first().boundingBox();
    expect(exploreBoard).not.toBeNull();
    await expectZeroOverlap(exploreStudio, exploreBoard!, 'Explore coach-studio');
    await expectNoSeriousAxe(page, { label: 'Explore Coach Studio' });
  });

  test('clean right-rail accordion & breadcrumb on Polerio Defense · 8…Bb7', async ({ page }) => {
    await installFakeSupabase(page);
    await page.route('**/api/tutor/status', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TUTOR_CONFIGURED_STATUS) }),
    );

    await page.goto(`/#/learn/italian?node=${POLERIO_BB7_LEAF_ID}&mode=practice`);
    await expect(status(page)).toHaveText('Your move', WAIT);

    const tree = page.getByTestId('chapter-tree');
    await expect(tree).toBeVisible();

    // Breadcrumb omits promoted trunk (4…d5) and shows crisp active subline path.
    const breadcrumb = tree.getByTestId('chapter-breadcrumb');
    await expect(breadcrumb).toBeVisible();
    const breadcrumbSegs = await breadcrumb.locator('.chapter-breadcrumb-seg').allTextContents();
    expect(breadcrumbSegs.map(normalizeSpaces).join(' › ')).toBe('Polerio Defense › 6…c6 › 7…bxc6');
    await expect(breadcrumb.locator('.chapter-breadcrumb-sep')).toHaveText(['›', '›']);

    // Only Polerio Defense is expanded; Fried Liver Attack starts collapsed.
    const polerioBranch = tree.locator(`[data-testid="chapter-branch"][data-node-id="${POLERIO_BRANCH_ID}"]`);
    const friedLiverBranch = tree.locator(`[data-testid="chapter-branch"][data-node-id="${FRIED_LIVER_BRANCH_ID}"]`);
    await expect(polerioBranch).toHaveAttribute('data-open', 'true');
    await expect(polerioBranch.locator(':scope > .chapter-branch-row > .chapter-branch-toggle')).toHaveAttribute('aria-expanded', 'true');
    await expect(friedLiverBranch).not.toHaveAttribute('data-open');
    await expect(friedLiverBranch.locator(':scope > .chapter-branch-row > .chapter-branch-toggle')).toHaveAttribute('aria-expanded', 'false');

    // Active leaf 8…Bb7 is highlighted as current step inside Polerio Defense.
    const activeLeaf = tree.locator(`[data-testid="session-line"][data-leaf="${POLERIO_BB7_LEAF_ID}"]`);
    await expect(activeLeaf).toHaveAttribute('data-state', 'now');
    await expect(activeLeaf).toHaveAttribute('data-active', 'true');
    await expect(activeLeaf.getByRole('button')).toHaveAttribute('aria-current', 'step');

    // Focus pill is hidden at rest (opacity: 0) on desktop and reveals cleanly on hover.
    const focusBtn = polerioBranch.locator(':scope > .chapter-branch-row > [data-testid="chapter-branch-scope"]');
    await expect(focusBtn).toHaveText('Focus');
    const restOpacity = await focusBtn.evaluate((el) => (globalThis as unknown as BrowserProbe).getComputedStyle(el).opacity);
    expect(Number(restOpacity), 'Focus pill hidden at rest on desktop').toBe(0);

    await polerioBranch.locator(':scope > .chapter-branch-row').hover();
    await expect
      .poll(async () => Number(await focusBtn.evaluate((el) => (globalThis as unknown as BrowserProbe).getComputedStyle(el).opacity)))
      .toBe(1);
  });

  test('restrained Live Tutor flow: single chapter intro, silent ambient thinking-aloud, quiet 1st slip -> proactive 2nd slip, quiet sibling switch -> proactive major subline switch', async ({ page }) => {
    test.setTimeout(90_000);
    const silentWav = makeSilentWav(180);
    const chatTurns: Array<{ content: string; ctx: TutorContext }> = [];
    const spokenInputs: string[] = [];
    const transcribeCalls: number[] = [];
    let nextTranscript = 'hmm wait let me think';

    await installFakeLiveMic(page);
    await page.route('**/api/tutor/status', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TUTOR_CONFIGURED_STATUS) }),
    );
    await page.route('**/api/tutor/transcribe', async (route) => {
      transcribeCalls.push(Date.now());
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ text: nextTranscript }),
      });
    });
    await page.route('**/api/tutor/speak', async (route) => {
      const body = route.request().postDataJSON() as { input?: string };
      if (typeof body.input === 'string') spokenInputs.push(body.input);
      await route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav' }, body: silentWav });
    });
    await page.route('**/api/tutor/chat', async (route) => {
      const body = route.request().postDataJSON() as ChatRequestBody;
      const content = lastUserMessage(body);
      const ctx = parseTurnContext(body);
      chatTurns.push({ content, ctx });

      if (content.includes('[AMBIENT_SPEECH]')) {
        await fulfillSse(route, [
          { type: 'text', text: '[NO_RESPONSE]' },
          { type: 'finish', reason: 'stop' },
        ]);
        return;
      }
      if (content.includes('[PROACTIVE_INTRO]')) {
        await fulfillSse(route, [
          { type: 'text', text: 'Two Knights is a sharp battle over the f7 square and rapid development.' },
          { type: 'finish', reason: 'stop' },
        ]);
        return;
      }
      if (content.includes('[PROACTIVE_SLIP]')) {
        await fulfillSse(route, [
          { type: 'text', text: 'A slow wing pawn push gives Black easy equality in the center.' },
          { type: 'finish', reason: 'stop' },
        ]);
        return;
      }
      if (content.includes('[PROACTIVE_BRANCH_SWITCH]')) {
        await fulfillSse(route, [
          { type: 'text', text: 'In the Polerio Defense, Black sacrifices a pawn to chase your bishop and seize initiative.' },
          { type: 'finish', reason: 'stop' },
        ]);
        return;
      }
      await fulfillSse(route, [
        { type: 'text', text: 'Focus on rapid central development.' },
        { type: 'finish', reason: 'stop' },
      ]);
    });

    // Starts on Two Knights -> Fried Liver Attack (seed=42).
    await openPractice(page);
    const studio = page.getByTestId('coach-studio');
    const toggle = page.getByTestId('coach-tutor-toggle');

    // 1. Toggle Live Tutor ON -> [PROACTIVE_INTRO] fires ONCE on chapter entry.
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(studio).toHaveAttribute('data-tutor', 'on');
    await expect(page.getByTestId('coach-mic-toggle')).toBeVisible();

    await expect.poll(() => chatTurns.length, WAIT).toBe(1);
    expect(chatTurns[0].content).toContain('[PROACTIVE_INTRO]');
    await expect.poll(() => spokenInputs.length, WAIT).toBe(1);
    await expect(studio).toHaveAttribute('data-phase', 'listening', WAIT);

    // Stays quiet after intro — never fires a duplicate intro.
    await page.waitForTimeout(450);
    expect(chatTurns).toHaveLength(1);
    expect(spokenInputs).toHaveLength(1);

    // 2a. Ambient thinking-aloud ("hmm wait let me think") -> client noise filter drops it with ZERO chat/speak calls!
    nextTranscript = 'hmm wait let me think';
    await emitAmbientSpeechBurst(page);
    await expect.poll(() => transcribeCalls.length, WAIT).toBe(1);
    await page.waitForTimeout(400);
    expect(chatTurns, 'client noise filter drops "hmm wait let me think" before /api/tutor/chat').toHaveLength(1);
    expect(spokenInputs, 'zero /api/tutor/speak calls on noise-filtered thinking aloud').toHaveLength(1);
    await expect(studio).toHaveAttribute('data-phase', 'listening');

    // 2b. Borderline ambient self-talk -> reaches [AMBIENT_SPEECH], LLM replies [NO_RESPONSE] -> ZERO /api/tutor/speak calls!
    nextTranscript = 'maybe knight to c3 works here';
    await emitAmbientSpeechBurst(page);
    await expect.poll(() => transcribeCalls.length, WAIT).toBe(2);
    await expect.poll(() => chatTurns.length, WAIT).toBe(2);
    expect(chatTurns[1].content).toContain('[AMBIENT_SPEECH]');
    expect(chatTurns[1].content).toContain('maybe knight to c3 works here');
    await page.waitForTimeout(350);
    expect(spokenInputs, '[NO_RESPONSE] produces ZERO /api/tutor/speak calls').toHaveLength(1);
    await expect(page.getByTestId('coach-subtitle')).toHaveCount(0);
    await expect(studio).toHaveAttribute('data-phase', 'listening');

    // 3. 1st slip on a move -> coach stays QUIET (0 chat/speak calls — gives space to think!).
    await clickMove(page, 'a2a3');
    await expect(page.getByTestId('practice-slip')).toBeVisible();
    await page.waitForTimeout(550);
    expect(chatTurns, '1st slip stays quiet (no proactive interruption)').toHaveLength(2);
    expect(spokenInputs, '1st slip produces 0 speak calls').toHaveLength(1);

    // 4. 2nd slip on the same move -> [PROACTIVE_SLIP] fires!
    await clickMove(page, 'h2h3');
    await expect.poll(() => chatTurns.length, WAIT).toBe(3);
    expect(chatTurns[2].content).toContain('[PROACTIVE_SLIP]');
    expect(chatTurns[2].ctx.repertoire.lastSlip?.triedSan).toBe('h3');
    await expect.poll(() => spokenInputs.length, WAIT).toBe(2);
    await expect(studio).toHaveAttribute('data-phase', 'listening', WAIT);

    // 5. Cross to a different major subline (Fried Liver -> Polerio Defense 8…Bb7) -> [PROACTIVE_BRANCH_SWITCH] fires!
    const tree = page.getByTestId('chapter-tree');
    const polerioBranch = tree.locator(`[data-testid="chapter-branch"][data-node-id="${POLERIO_BRANCH_ID}"]`);
    await polerioBranch.locator(':scope > .chapter-branch-row > .chapter-branch-toggle').click();
    await tree.locator(`[data-testid="session-line"][data-leaf="${POLERIO_BB7_LEAF_ID}"] button`).click();

    await expect.poll(() => chatTurns.length, WAIT).toBe(4);
    expect(chatTurns[3].content).toContain('[PROACTIVE_BRANCH_SWITCH]');
    expect(chatTurns[3].content).toContain('Polerio Defense');
    await expect.poll(() => spokenInputs.length, WAIT).toBe(3);
    await expect(studio).toHaveAttribute('data-phase', 'listening', WAIT);

    // Clear 12s branch-switch cooldown before sibling switch so silence is strictly due to staying in the same subline!
    await advancePastProactiveCooldown(page);

    // 6. Switch between sibling leaves inside the SAME subline (8…Bb7 -> 8…Be7) -> coach stays QUIET!
    await tree.locator(`[data-testid="session-line"][data-leaf="${POLERIO_BE7_LEAF_ID}"] button`).click();
    await expect(tree.locator(`[data-testid="session-line"][data-leaf="${POLERIO_BE7_LEAF_ID}"]`)).toHaveAttribute('data-state', 'now');
    await page.waitForTimeout(550);
    expect(chatTurns, 'sibling switch inside Polerio Defense stays quiet').toHaveLength(4);
    expect(spokenInputs, 'sibling switch produces 0 speak calls').toHaveLength(3);
    await expect(studio).toHaveAttribute('data-phase', 'listening');
  });

  test('interactive Whiteboard (teach_on_board): beat-synced moves, resetToStart, arrows & squares, off-board subtitle, [◀][▶] stepping, $0 Replay, CC persistence, and Esc / board-click exit keeping Live Tutor ON', async ({ page }) => {
    test.setTimeout(90_000);
    const beat1Say = 'First, knight to f3 and knight to c3 develop toward the center.';
    const beat2Say = 'Resetting to the start, pawn to d4 fights for central space right away.';
    const silentWav = makeSilentWav(1_200);

    const chatBodies: ChatRequestBody[] = [];
    const spokenInputs: string[] = [];

    await installFakeLiveMic(page);
    await page.route('**/api/tutor/status', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TUTOR_CONFIGURED_STATUS) }),
    );
    await page.route('**/api/tutor/speak', async (route) => {
      const body = route.request().postDataJSON() as { input?: string };
      if (typeof body.input === 'string') spokenInputs.push(body.input);
      await route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav' }, body: silentWav });
    });
    await page.route('**/api/tutor/chat', async (route) => {
      const body = route.request().postDataJSON() as ChatRequestBody;
      chatBodies.push(body);
      const userText = lastUserMessage(body);
      if (userText.includes('[PROACTIVE_INTRO]')) {
        await fulfillSse(route, [
          { type: 'text', text: '[NO_RESPONSE]' },
          { type: 'finish', reason: 'stop' },
        ]);
        return;
      }
      await fulfillSse(route, [
        {
          type: 'tool_call',
          id: 'call_teach_wb',
          name: 'teach_on_board',
          arguments: JSON.stringify({
            beats: [
              {
                say: beat1Say,
                moves: ['Nf3', 'Nc6', 'Nc3'],
                arrows: [
                  { from: 'g1', to: 'f3', tone: 'good' },
                  { from: 'b1', to: 'c3', tone: 'accent' },
                ],
                squares: [
                  { square: 'd5', tone: 'warn' },
                  { square: 'e5', tone: 'danger' },
                ],
              },
              {
                say: beat2Say,
                resetToStart: true,
                moves: ['d4', 'd5'],
                arrows: [{ from: 'd2', to: 'd4', tone: 'good' }],
                squares: [{ square: 'd4', tone: 'good' }],
              },
            ],
          }),
        },
        { type: 'finish', reason: 'tool_calls' },
      ]);
    });

    await openPractice(page);
    const studio = page.getByTestId('coach-studio');
    const toggle = page.getByTestId('coach-tutor-toggle');

    // Turn Live Tutor ON first so we verify Esc and board-click exit Whiteboard while keeping Live Tutor ON!
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => chatBodies.length, WAIT).toBe(1); // silent intro completed
    await expect(studio).toHaveAttribute('data-phase', 'listening', WAIT);

    // Ask Coach via fallback trigger -> triggers 2-beat teach_on_board.
    await studio.getByTestId('coach-trigger').click();

    const banner = page.getByTestId('coach-demo-banner');
    const subtitle = page.getByTestId('coach-subtitle');
    await expect(banner).toBeVisible(WAIT);
    await expect(banner).toContainText('Whiteboard · Beat 1 of 2');
    await expect(page.getByTestId('coach-demo-exit')).toHaveText('Back to drill');
    await expect(page.locator('.practice-board')).toHaveAttribute('data-coach-demo', 'true');

    // Beat 1 synced subtitle, arrows, squares, and off-board zero overlap in Left Rail.
    await expect(subtitle).toHaveText(beat1Say, WAIT);
    const boardBox = (await page.locator('.board-wrapper').first().boundingBox())!;
    await expectZeroOverlap(subtitle, boardBox, 'Whiteboard beat 1 subtitle');
    await expectZeroOverlap(banner, boardBox, 'Whiteboard beat 1 banner');
    await expect(page.locator('.practice-board .board-wrapper')).toHaveAttribute('data-coach-marks', 'true');
    await expect(page.locator('.practice-board path[marker-end*="-arrowhead-"]')).toHaveCount(2);
    for (const sq of ['d5', 'e5']) {
      const bgImg = await page
        .locator(`.practice-board [data-square="${sq}"] > div`)
        .evaluate((el) => (globalThis as unknown as BrowserProbe).getComputedStyle(el).backgroundImage);
      expect(bgImg, `whiteboard highlight ring on ${sq}`).toContain('radial-gradient');
    }

    // Drill dragging is locked while whiteboard is active.
    const draggableStates = await page
      .locator('.practice-board [aria-roledescription="draggable"]')
      .evaluateAll((els) => els.map((el) => el.getAttribute('aria-disabled')));
    expect(draggableStates.length).toBeGreaterThan(0);
    expect(draggableStates.every((v) => v === 'true')).toBe(true);

    // Beat 2 fires synced to audio start: resetToStart rewinds knights back to g1/b1 and plays d4, d5!
    await expect(banner).toContainText('Whiteboard · Beat 2 of 2', WAIT);
    await expect(subtitle).toHaveText(beat2Say, WAIT);
    await expect(page.locator('.practice-board [data-square="d4"] [data-piece="wP"]')).toHaveCount(1, WAIT);
    await expect(page.locator('.practice-board [data-square="d5"] [data-piece="bP"]')).toHaveCount(1, WAIT);
    await expect(page.locator('.practice-board [data-square="g1"] [data-piece="wN"]')).toHaveCount(1);
    await expect(page.locator('.practice-board path[marker-end*="-arrowhead-"]')).toHaveCount(1);
    expect(spokenInputs).toEqual([beat1Say, beat2Say]);

    // Step manually with [◀] -> pins whiteboard on Beat 1, restores Beat 1 pieces, marks & subtitle!
    await page.getByTestId('coach-demo-prev').click();
    await expect(banner).toContainText('Whiteboard · Beat 1 of 2');
    await expect(subtitle).toHaveText(beat1Say);
    await expect(page.locator('.practice-board [data-square="f3"] [data-piece="wN"]')).toHaveCount(1);
    await expect(page.locator('.practice-board [data-square="c3"] [data-piece="wN"]')).toHaveCount(1);
    await expect(page.locator('.practice-board [data-square="d2"] [data-piece="wP"]')).toHaveCount(1);
    await expect(page.locator('.practice-board path[marker-end*="-arrowhead-"]')).toHaveCount(2);

    // Step forward with [▶] -> moves to Beat 2 cleanly!
    await page.getByTestId('coach-demo-next').click();
    await expect(banner).toContainText('Whiteboard · Beat 2 of 2');
    await expect(subtitle).toHaveText(beat2Say);
    await expect(page.locator('.practice-board [data-square="d4"] [data-piece="wP"]')).toHaveCount(1);
    await expect(page.locator('.practice-board [data-square="d5"] [data-piece="bP"]')).toHaveCount(1);

    // $0 Replay replays cached beats without any extra /api/tutor/speak calls!
    const speakCountBeforeReplay = spokenInputs.length;
    const replayBtn = page.getByTestId('coach-replay');
    await expect(replayBtn).toBeVisible(WAIT);
    await replayBtn.click();
    await expect(studio).toHaveAttribute('data-phase', 'teaching', WAIT);
    await expect(banner).toContainText('Whiteboard · Beat 1 of 2', WAIT);
    await expect(subtitle).toHaveText(beat1Say, WAIT);
    expect(spokenInputs.length, 'Replay uses cached audio with zero extra /api/tutor/speak requests').toBe(speakCountBeforeReplay);

    // Esc exits whiteboard cleanly -> restores live drill position AND keeps Live Tutor ON!
    await blur(page);
    await page.keyboard.press('Escape');
    await expect(banner).toHaveCount(0);
    await expect(page.locator('.practice-board')).not.toHaveAttribute('data-coach-demo');
    await expect(page.locator('.practice-board [data-square="g1"] [data-piece="wN"]')).toHaveCount(1);
    await expect(page.locator('.practice-board [data-square="e2"] [aria-roledescription="draggable"]')).toHaveAttribute('aria-disabled', 'false');
    await expect(studio, 'Esc exits whiteboard without disabling Live Tutor').toHaveAttribute('data-tutor', 'on');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(studio).toHaveAttribute('data-phase', 'listening', WAIT);

    // Re-trigger whiteboard, pin via [◀] on beat 2, then exit by clicking the board -> zero drill move played & Live Tutor stays ON!
    await studio.getByTestId('coach-trigger').click();
    await expect(banner).toContainText('Whiteboard · Beat 2 of 2', WAIT);
    await page.getByTestId('coach-demo-prev').click();
    await expect(banner).toContainText('Whiteboard · Beat 1 of 2');
    await page.locator('.practice-board [data-square="e2"]').click();
    await expect(banner).toHaveCount(0);
    expect(await movesPlayed(page), 'clicking board to exit whiteboard never plays a drill move').toEqual([]);
    await expect(studio, 'board-click exits whiteboard while keeping Live Tutor ON').toHaveAttribute('data-tutor', 'on');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');

    // CC toggle hides/shows subtitles and persists across full page reload via localStorage.
    const ccBtn = page.getByTestId('coach-captions-toggle');
    await expect(ccBtn).toHaveAttribute('aria-pressed', 'true');
    await ccBtn.click();
    await expect(ccBtn).toHaveAttribute('aria-pressed', 'false');
    expect(await page.evaluate(() => (globalThis as unknown as BrowserProbe).localStorage.getItem('chesster.coach.captions'))).toBe('false');

    await page.reload();
    await expect(status(page)).toHaveText('Your move', WAIT);
    await expect(page.getByTestId('coach-captions-toggle')).toHaveAttribute('aria-pressed', 'false');
    await page.getByTestId('coach-captions-toggle').click();
    await expect(page.getByTestId('coach-captions-toggle')).toHaveAttribute('aria-pressed', 'true');
  });

  test('unconfigured graceful fallback: status=false and 503 unconfigured show dismissible coach-notice without breaking Practice', async ({ page }) => {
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
    await page.getByTestId('coach-trigger').click();

    const notice = page.getByTestId('coach-notice');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('OPENROUTER_API_KEY');
    expect(chatCalls, 'status=false short-circuits before calling chat').toBe(0);

    await page.getByTestId('coach-notice-dismiss').click();
    await expect(notice).toHaveCount(0);
    await expect(page.getByTestId('coach-studio')).toHaveAttribute('data-phase', 'idle');

    // Practice still works completely normally: play 1.e4.
    await clickMove(page, 'e2e4');
    await expect.poll(async () => (await movesPlayed(page)).length, WAIT).toBe(2);
    await expect(status(page)).toHaveText('Your move', WAIT);

    // Path 2: /api/tutor/status says configured, but /api/tutor/chat returns 503 { code: 'unconfigured' }.
    await page.unroute('**/api/tutor/status');
    await page.route('**/api/tutor/status', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TUTOR_CONFIGURED_STATUS) }),
    );
    await page.reload();
    await expect(status(page)).toHaveText('Your move', WAIT);

    await page.getByTestId('coach-trigger').click();
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('OPENROUTER_API_KEY');
    expect(chatCalls, 'chat was invoked once and returned 503').toBe(1);

    await blur(page);
    await page.keyboard.press('Escape');
    await expect(notice).toHaveCount(0);
    await clickMove(page, 'e2e4');
    await expect.poll(async () => (await movesPlayed(page)).length, WAIT).toBe(2);
  });

  test('navigate_practice directive updates accordion ChapterTree branch scope and active leaf line live after Round 2 speaks', async ({ page }) => {
    let scriptedDirective: { action: 'scope_branch' | 'clear_scope' | 'jump_line'; nodeId?: string } = {
      action: 'scope_branch',
      nodeId: POLERIO_REDACTED_ID,
    };
    const spokenInputs: string[] = [];

    await page.route('**/api/tutor/status', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TUTOR_CONFIGURED_STATUS) }),
    );
    await page.route('**/api/tutor/speak', async (route) => {
      const body = route.request().postDataJSON() as { input?: string };
      if (typeof body.input === 'string') spokenInputs.push(body.input);
      await route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav' }, body: makeSilentWav(220) });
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

    // 1. scope_branch via spoiler-safe opp:... nodeId speaks Round 2 confirmation then scopes & auto-expands Polerio Defense live.
    const polerioBranch = tree.locator(`[data-testid="chapter-branch"][data-node-id="${POLERIO_BRANCH_ID}"]`);
    const friedLiverBranch = tree.locator(`[data-testid="chapter-branch"][data-node-id="${FRIED_LIVER_BRANCH_ID}"]`);
    await expect(polerioBranch).not.toHaveAttribute('data-open');

    await page.getByTestId('coach-trigger').click();

    await expect(tree.getByTestId('chapter-scope')).toBeVisible(WAIT);
    expect(spokenInputs, 'Round 2 spoke confirmation before scoping').toContain('Updated your practice focus.');
    await expect(polerioBranch).toHaveAttribute('data-scoped', 'true');
    await expect(polerioBranch).toHaveAttribute('data-open', 'true');
    await expect(friedLiverBranch).toHaveAttribute('data-dim', 'true');
    await expect(friedLiverBranch).not.toHaveAttribute('data-open');
    await expect(polerioBranch.locator(':scope > .chapter-branch-row > [data-testid="chapter-branch-scope"]')).toHaveAttribute('aria-pressed', 'true');

    const polerioLeaves = await polerioBranch
      .getByTestId('session-line')
      .evaluateAll((els) => els.map((el) => el.getAttribute('data-leaf')!));
    expect(polerioLeaves).toHaveLength(7);
    const scopedActiveLeaf = await tree.locator('[data-testid="session-line"][data-state="now"]').getAttribute('data-leaf');
    expect(polerioLeaves, 'active line is inside the scoped Polerio branch').toContain(scopedActiveLeaf);
    // Out-of-scope top-level leaves (Fritz + Traxler) are dimmed.
    await expect(tree.locator('[data-testid="session-line"][data-dim="true"]')).toHaveCount(2);

    // 2. clear_scope removes branch scope live.
    scriptedDirective = { action: 'clear_scope' };
    await page.getByTestId('coach-trigger').click();
    await expect(tree.getByTestId('chapter-scope')).toHaveCount(0, WAIT);
    await expect(tree.locator('[data-dim="true"]')).toHaveCount(0);

    // 3. jump_line jumps directly to the Traxler Counterattack leaf line live.
    scriptedDirective = { action: 'jump_line', nodeId: TRAXLER_LEAF_ID };
    await page.getByTestId('coach-trigger').click();
    await expect(tree.locator(`[data-testid="session-line"][data-leaf="${TRAXLER_LEAF_ID}"]`)).toHaveAttribute('data-state', 'now', WAIT);
    await expect(page.getByTestId('practice-line-name')).toContainText('Traxler Counterattack');
  });

  test('zero-spoiler guard: hidden Practice moves never leak in /api/tutor/chat payloads, demonstrate_line, or teach_on_board', async ({ page }) => {
    const capturedBodies: ChatRequestBody[] = [];
    let toolMode: 'spoiler_whiteboard' | 'spoiler_demo' | 'none' = 'spoiler_whiteboard';

    // Seed 4.Ng5 as a Learning (clean: 0) due move so recentSlips redaction and single-slip answerHidden both hold.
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
      route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav' }, body: makeSilentWav(200) }),
    );
    await page.route('**/api/tutor/chat', async (route) => {
      const body = route.request().postDataJSON() as ChatRequestBody;
      capturedBodies.push(body);
      const hasTool = body.messages.some((m) => m.role === 'tool');
      if (!hasTool && toolMode === 'spoiler_whiteboard') {
        await fulfillSse(route, [
          {
            type: 'tool_call',
            id: 'call_spoiler_wb',
            name: 'teach_on_board',
            arguments: JSON.stringify({
              beats: [
                { say: 'Try jumping the knight right away.', moves: ['Ng5', 'd5'] },
              ],
            }),
          },
          { type: 'finish', reason: 'tool_calls' },
        ]);
      } else if (!hasTool && toolMode === 'spoiler_demo') {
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

    // 1. teach_on_board MUST reject hidden 4.Ng5 while answerHidden === true.
    toolMode = 'spoiler_whiteboard';
    await page.getByTestId('coach-trigger').click();
    await expect.poll(() => capturedBodies.length, WAIT).toBe(2);
    assertNoSpoilerLeak(capturedBodies[0], 'teach_on_board spoiler block');
    const wbToolReply = capturedBodies[1].messages.find((m) => m.role === 'tool');
    expect(JSON.parse(wbToolReply?.content ?? '{}')).toMatchObject({ ok: false });
    await expect(page.getByTestId('coach-demo-banner'), 'hidden move must never launch whiteboard').toHaveCount(0);
    await expect(page.getByTestId('coach-studio')).toHaveAttribute('data-phase', 'idle', WAIT);

    // 2. demonstrate_line also rejects hidden 4.Ng5.
    toolMode = 'spoiler_demo';
    await page.getByTestId('coach-trigger').click();
    await expect.poll(() => capturedBodies.length, WAIT).toBe(4);
    assertNoSpoilerLeak(capturedBodies[2], 'demonstrate_line spoiler block');
    const demoToolReply = capturedBodies[3].messages.find((m) => m.role === 'tool');
    expect(JSON.parse(demoToolReply?.content ?? '{}')).toMatchObject({ ok: false });
    await expect(page.getByTestId('coach-demo-banner')).toHaveCount(0);
    await expect(page.getByTestId('coach-studio')).toHaveAttribute('data-phase', 'idle', WAIT);

    // 3. Make a wrong attempt (4.d3): single fallback trigger adapts cleanly to "Why not d3?" while answerHidden stays true.
    toolMode = 'none';
    await clickMove(page, 'd2d3');
    await expect(page.getByTestId('practice-slip')).toBeVisible();
    await expect(page.getByTestId('coach-trigger')).toHaveCount(1);
    await expect(page.getByTestId('coach-trigger')).toHaveText('Why not d3?');

    await page.getByTestId('coach-trigger').click();
    await expect.poll(() => capturedBodies.length, WAIT).toBe(5);
    const postSlipCtx = assertNoSpoilerLeak(capturedBodies[4], 'post-slip');
    expect(postSlipCtx.repertoire.lastSlip?.triedSan).toBe('d3');
    expect(postSlipCtx.repertoire.lastSlip?.triedUci).toBe('d2d3');
    await expect(page.getByTestId('coach-studio')).toHaveAttribute('data-phase', 'idle', WAIT);

    // 4. Stepping back 1 ply into history review while the live move is unanswered STILL keeps answerHidden === true.
    await blur(page);
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('practice-reviewing')).toBeVisible();
    await page.getByTestId('coach-trigger').click();
    await expect.poll(() => capturedBodies.length, WAIT).toBe(6);
    assertNoSpoilerLeak(capturedBodies[5], 'reviewing-history');
  });

  test('Explore off-board Coach Studio + V keyboard shortcut (ignored under ? dialog, Live Tutor toggle, whiteboard & ArrowLeft stepping)', async ({ page }) => {
    const beat1Say = 'Bishop to c4 targets the weak f7 square before Black castles.';
    const beat2Say = 'After knight to f6, knight to g5 immediately increases pressure on f7.';
    const chatBodies: ChatRequestBody[] = [];
    const spokenInputs: string[] = [];

    await installFakeLiveMic(page);
    await installFakeSupabase(page);
    await page.route('**/api/tutor/status', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TUTOR_CONFIGURED_STATUS) }),
    );
    await page.route('**/api/tutor/speak', async (route) => {
      const body = route.request().postDataJSON() as { input?: string };
      if (typeof body.input === 'string') spokenInputs.push(body.input);
      await route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav' }, body: makeSilentWav(900) });
    });
    await page.route('**/api/tutor/chat', async (route) => {
      const body = route.request().postDataJSON() as ChatRequestBody;
      chatBodies.push(body);
      await fulfillSse(route, [
        {
          type: 'tool_call',
          id: 'call_explore_wb',
          name: 'teach_on_board',
          arguments: JSON.stringify({
            beats: [
              {
                say: beat1Say,
                moves: [],
                arrows: [{ from: 'c4', to: 'f7', tone: 'danger' }],
                squares: [{ square: 'f7', tone: 'danger' }],
              },
              {
                say: beat2Say,
                moves: ['Nf6', 'Ng5', 'd5'],
                arrows: [{ from: 'g5', to: 'f7', tone: 'danger' }],
                squares: [{ square: 'f7', tone: 'danger' }],
              },
            ],
          }),
        },
        { type: 'finish', reason: 'tool_calls' },
      ]);
    });

    await page.goto('/#/learn/italian');
    await expect(page.locator('.app-header h1')).toHaveText('Italian Game', WAIT);
    await expect(page.locator('[data-testid="line-move"][aria-current="step"]')).toHaveCount(1);

    const studio = page.locator('.moves-panel').getByTestId('coach-studio');
    const toggle = studio.getByTestId('coach-tutor-toggle');
    await expect(studio).toHaveAttribute('data-tutor', 'off');
    await expect(studio).toHaveAttribute('data-phase', 'idle');

    // V must be ignored while the "?" Shortcuts dialog is open.
    await page.keyboard.press('?');
    await expect(page.getByRole('dialog', { name: 'Shortcuts' })).toBeVisible();
    await page.keyboard.press('v');
    await expect(studio).toHaveAttribute('data-tutor', 'off');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Shortcuts' })).toBeHidden();

    // Press V to toggle Live Tutor ON -> fires [PROACTIVE_INTRO] with Explore context (answerHidden: false) + whiteboard!
    await blur(page);
    await page.keyboard.press('v');
    await expect(studio).toHaveAttribute('data-tutor', 'on', WAIT);
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');

    await expect.poll(() => chatBodies.length, WAIT).toBe(1);
    const exploreCtx = parseTurnContext(chatBodies[0]);
    expect(exploreCtx.mode).toBe('explore');
    expect(exploreCtx.repertoire.answerHidden).toBe(false);
    expect(lastUserMessage(chatBodies[0])).toContain('[PROACTIVE_INTRO]');

    // Verify Explore off-board subtitle & whiteboard banner with 0 overlap against .board-wrapper.
    const banner = page.getByTestId('coach-demo-banner');
    const subtitle = page.getByTestId('coach-subtitle');
    await expect(banner).toContainText('Whiteboard · Beat 1 of 2', WAIT);
    await expect(page.getByTestId('coach-demo-exit')).toHaveText('Back to line');
    await expect(subtitle).toHaveText(beat1Say, WAIT);

    const exploreBoard = (await page.locator('.board-wrapper').first().boundingBox())!;
    await expectZeroOverlap(studio, exploreBoard, 'Explore live coach-studio');
    await expectZeroOverlap(banner, exploreBoard, 'Explore whiteboard banner');
    await expectZeroOverlap(subtitle, exploreBoard, 'Explore whiteboard subtitle');

    await expect(banner).toContainText('Whiteboard · Beat 2 of 2', WAIT);
    await expect(subtitle).toHaveText(beat2Say, WAIT);
    expect(spokenInputs).toEqual([beat1Say, beat2Say]);

    // ArrowLeft steps the whiteboard beat back without altering Explore's own active move cursor.
    const activeExploreMoveBefore = await page.locator('[data-testid="line-move"][aria-current="step"]').textContent();
    await blur(page);
    await page.keyboard.press('ArrowLeft');
    await expect(banner).toContainText('Whiteboard · Beat 1 of 2');
    await expect(subtitle).toHaveText(beat1Say);
    await expect(page.locator('[data-testid="line-move"][aria-current="step"]')).toHaveText(activeExploreMoveBefore!);

    // Back to line exits whiteboard while keeping Live Tutor ON; pressing V again turns Live Tutor OFF cleanly.
    await page.getByTestId('coach-demo-exit').click();
    await expect(banner).toHaveCount(0);
    await expect(page.locator('.board-wrapper [data-square="c4"] [data-piece="wB"]')).toHaveCount(1);
    await expect(studio).toHaveAttribute('data-tutor', 'on');

    await blur(page);
    await page.keyboard.press('v');
    await expect(studio).toHaveAttribute('data-tutor', 'off', WAIT);
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(studio).toHaveAttribute('data-phase', 'idle');
  });
});
