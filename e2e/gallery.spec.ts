import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { Chess } from 'chess.js';
import { AVAILABLE, DEFAULT_BAND, OPENINGS } from '../src/openings';
import type { BandId, OpeningConfig, OpeningId } from '../src/openings';
import type { OpeningBandStats, OpeningsStatsFile } from '../src/tree/stats';
import { formatLine, formatPercent, moveLabel, sanLine } from '../src/tree/format';
import { formatEval } from '../src/tree/annotations';

// openings-gallery (docs/active/openings-gallery.spec.md §4.5–§4.8, §5 G1–G8).
// src/gallery/{timeline,branchLayout} are imported lazily, inside the tests that need them, so this
// file loads (and the tests that don't need them run) before those modules exist.

type TimelineModule = typeof import('../src/gallery/timeline');
type LayoutModule = typeof import('../src/gallery/branchLayout');
const timelineModule = (): Promise<TimelineModule> => import('../src/gallery/timeline');
const layoutModule = (): Promise<LayoutModule> => import('../src/gallery/branchLayout');

// §1 / §5: e2e reads the stats JSON with readFileSync (`stats.openings[id][band]`).
const STATS = JSON.parse(
  readFileSync(new URL('../src/data/openings.stats.json', import.meta.url), 'utf8'),
) as OpeningsStatsFile;

/** §4.8: OPENINGS filtered to ids in both AVAILABLE and stats.openings, in OPENINGS order. */
const LIST: OpeningConfig[] = OPENINGS.filter((o) => AVAILABLE.includes(o.id) && STATS.openings[o.id] !== undefined);

function statsOf(id: OpeningId, band: BandId): OpeningBandStats {
  const s = STATS.openings[id]?.[band];
  if (!s) throw new Error(`openings.stats.json has no ${id} / ${band}`);
  return s;
}

const softly = expect.configure({ soft: true });
const hashOf = (page: Page): string => new URL(page.url()).hash;

// tsconfig.tools.json has no DOM lib: page callbacks reach the browser through these structural types.
interface DomRect {
  x: number;
  y: number;
  width: number;
  height: number;
}
interface DomEl {
  getAttribute(name: string): string | null;
  getBoundingClientRect(): DomRect;
  querySelectorAll(sel: string): ArrayLike<DomEl>;
  dispatchEvent(event: unknown): boolean;
  textContent: string | null;
  innerText: string;
  tagName: string;
}
interface PageGlobals {
  document: { querySelector(sel: string): DomEl | null; querySelectorAll(sel: string): ArrayLike<DomEl> };
  getComputedStyle(el: DomEl): { animationName: string; transitionDuration: string };
  addEventListener(type: 'wheel', fn: (e: { defaultPrevented: boolean }) => void, opts: { passive: boolean }): void;
  WheelEvent: { new (type: string, init: Record<string, unknown>): unknown; DOM_DELTA_LINE: number };
  __wheelPrevented?: boolean[];
}

const galleryEl = (page: Page) => page.getByTestId('gallery');
const stageEl = (page: Page) => page.getByTestId('gallery-stage');
const boardEl = (page: Page) => page.getByTestId('animated-board');
const nodesAt = (page: Page, level: 0 | 1 | 2): Locator =>
  page.locator(`[data-testid="gallery-node"][data-level="${level}"]`);
const edgePaths = (page: Page): Locator => page.locator('[data-testid="gallery-stage"] svg.g-edges path');

/**
 * §5 clock recipe. One addition: `pauseAt(0)` right after `install`. In Playwright 1.63, `install` alone
 * leaves the fake clock running in step with real time (measured: Date.now 128 → 1134 across a 1s real
 * wait), so the real-time waits the spec asks for (screenshots, CSS transitions) would also move the
 * timeline. Paused, only `runFor` moves it — which is what the recipe's `runFor(500)` for React's
 * Suspense reveal timer already assumes.
 */
async function openGalleryWithClock(page: Page): Promise<void> {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(0);
  await page.goto('/#/openings');
  await page.clock.runFor(500); // let React 19's Suspense reveal timer fire
  await expect(stageEl(page)).toBeVisible();
  // The board renders in the same commit as the stage measurement (§4.6), after which the timers exist.
  await expect(boardEl(page)).toBeVisible();
}

/**
 * Fake-clock cursor from the moment the current stage was mounted (or became visible). `to(ms)` runs the
 * clock until `ms` has passed since then; the stage mounted at most 500ms earlier (recipe), so its own
 * timeline is in [ms, ms + 500] — and every phase window is ≥ 900ms, so `mark + 50` lands inside it.
 */
function stageClock(page: Page) {
  let elapsed = 0;
  return {
    async to(ms: number): Promise<void> {
      expect(ms, 'the stage clock only moves forward').toBeGreaterThanOrEqual(elapsed);
      await page.clock.runFor(ms - elapsed);
      elapsed = ms;
    },
  };
}

/** innerText lines (trimmed, non-empty) of every element, in DOM order. */
const textLines = (loc: Locator): Promise<string[][]> =>
  loc.evaluateAll((els) =>
    els.map((el) =>
      (el as unknown as DomEl).innerText
        .split('\n')
        .map((s) => s.replace(/\s+/g, ' ').trim())
        .filter(Boolean),
    ),
  );

const keysOf = (loc: Locator): Promise<string[]> =>
  loc.evaluateAll((els) => els.map((el) => el.getAttribute('data-key') ?? '<no data-key>'));

/**
 * §4.6 / §5 G2: the tree at `done` (or under reduced motion) for opening `o` with band stats `st`:
 * one level-0 node, a level-1 card per branch in order (label · share, MiniBoard, reply line), a pill per
 * level-2 child, and a <path> per edge.
 */
async function expectTreeAtDone(page: Page, o: OpeningConfig, st: OpeningBandStats): Promise<void> {
  const n = o.trunk.length;
  const trunkSan = sanLine(o.trunk);
  const tag = `${o.id}`;

  const root = nodesAt(page, 0);
  await expect(root, `${tag}: exactly one level-0 node`).toHaveCount(1);
  await expect(root, `${tag}: root key`).toHaveAttribute('data-key', 'root');
  await expect(root, `${tag}: root label row`).toHaveText(`Start · ${moveLabel(n - 1, trunkSan[n - 1])}`);

  const l1 = nodesAt(page, 1);
  await expect(l1, `${tag}: level-1 count = branches.length`).toHaveCount(st.branches.length);
  expect(await keysOf(l1), `${tag}: level-1 data-key = san, in branches order`).toEqual(st.branches.map((b) => b.san));
  expect(await textLines(l1), `${tag}: level-1 label (+ reply line), in branches order`).toEqual(
    st.branches.map((b) => {
      const label = `${moveLabel(n, b.san)} · ${formatPercent(b.share)}`;
      return b.reply === null ? [label] : [label, `→ ${moveLabel(n + 1, b.reply)}`];
    }),
  );

  const kids = st.branches.flatMap((b) =>
    b.children.map((c) => ({ key: `${b.san}>${c.san}`, text: `${moveLabel(n + 2, c.san)} · ${formatPercent(c.share)}` })),
  );
  const l2 = nodesAt(page, 2);
  await expect(l2, `${tag}: level-2 count = Σ children.length`).toHaveCount(kids.length);
  const pills = await l2.evaluateAll((els) =>
    els.map((el) => ({ key: el.getAttribute('data-key') ?? '', text: (el.textContent ?? '').replace(/\s+/g, ' ').trim() })),
  );
  const byKey = (a: { key: string }, b: { key: string }) => a.key.localeCompare(b.key);
  expect([...pills].sort(byKey), `${tag}: level-2 keys parentSan>san and pill texts`).toEqual([...kids].sort(byKey));

  // Boards: a MiniBoard in every level-1 card; the root's board IS g-board3d, and pills have none.
  const boardsPer = (loc: Locator) => loc.evaluateAll((els) => els.map((el) => el.querySelectorAll('.mini-board').length));
  expect(await boardsPer(l1), `${tag}: one MiniBoard per level-1 card`).toEqual(st.branches.map(() => 1));
  expect(await boardsPer(root), `${tag}: no MiniBoard in the root node`).toEqual([0]);
  expect(await boardsPer(l2), `${tag}: no MiniBoard in pills`).toEqual(kids.map(() => 0));

  await expect(edgePaths(page), `${tag}: one edge path per non-root node`).toHaveCount(st.branches.length + kids.length);
}

/** §4.5: one `.ab-piece` per surviving piece (captures unmount), each with a unique stable id like `wP-e2`. */
async function expectPieces(page: Page, trunk: string[]): Promise<void> {
  const chess = new Chess();
  let captures = 0;
  for (const uci of trunk) {
    if (chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).captured) captures++;
  }
  const ids = await page
    .locator('[data-testid="animated-board"] .ab-piece')
    .evaluateAll((els) => els.map((el) => el.getAttribute('data-piece-id') ?? ''));
  expect(ids.length, `pieces after ${trunk.length} plies (${captures} captures)`).toBe(32 - captures);
  expect(new Set(ids).size, 'piece ids are unique').toBe(ids.length);
  for (const id of ids) expect(id, 'piece id = type + starting square').toMatch(/^[wb][PNBRQK]-[a-h][1-8]$/);
}

/** §4.7: the stats column for opening `o` at list position `index` with band `band`. */
async function expectStats(page: Page, o: OpeningConfig, index: number, band: BandId): Promise<void> {
  const st = statsOf(o.id, band);
  const tag = `${o.id} / ${band}`;
  await expect(page.getByTestId('gallery-title'), tag).toHaveText(o.name);
  await expect(page.locator('.g-eco'), tag).toHaveText(
    `${st.opening?.eco ? `${st.opening.eco} · ` : ''}${index + 1} / ${LIST.length}`,
  );
  await expect(page.locator('.g-trunk'), tag).toHaveText(formatLine(sanLine(o.trunk)));
  await expect(page.locator('.g-blurb'), tag).toHaveText(o.blurb);
  await expect(page.getByTestId('gallery-wdl'), tag).toContainText(
    `White ${formatPercent(st.white)} · Draw ${formatPercent(st.draws)} · Black ${formatPercent(st.black)}`,
  );
  await expect(page.getByTestId('gallery-reach'), tag).toHaveText(formatPercent(st.reach));
  await expect(page.getByTestId('gallery-lines'), tag).toHaveText(String(st.lines));
  await expect(page.getByTestId('gallery-punish'), tag).toHaveText(
    st.punishRate > 0 ? `1 in ${Math.round(1 / st.punishRate)}` : '—',
  );
  await expect(page.getByTestId('gallery-eval'), tag).toHaveText(formatEval(st.evalAtRoot));
  await expect(page.getByTestId('gallery-cta'), tag).toHaveAttribute('href', `#/learn/${o.id}`);
}

type Rect = { x: number; y: number; width: number; height: number };
interface StageRects {
  stage: Rect | null;
  board: Rect | null;
  nodes: (Rect & { key: string; level: string })[];
}

/** Stage, g-board3d and every gallery-node rect, read in one JS call (same frame). */
const stageRects = (page: Page): Promise<StageRects> =>
  page.evaluate(() => {
    const g = globalThis as unknown as PageGlobals;
    const r = (el: DomEl) => {
      const b = el.getBoundingClientRect();
      return { x: b.x, y: b.y, width: b.width, height: b.height };
    };
    const one = (sel: string) => {
      const el = g.document.querySelector(sel);
      return el ? r(el) : null;
    };
    return {
      stage: one('[data-testid="gallery-stage"]'),
      board: one('[data-testid="g-board3d"]'),
      nodes: Array.from(g.document.querySelectorAll('[data-testid="gallery-node"]')).map((el) => ({
        key: el.getAttribute('data-key') ?? '',
        level: el.getAttribute('data-level') ?? '',
        ...r(el),
      })),
    };
  });

const PX = 3; // §5 G8 tolerance

// ---------------------------------------------------------------------------------------------

test('G1 timeline: first opening at data-index 0; data-played follows moveStarts; data-phase board3d → flatten → branch1 → branch2 → done at each galleryTimeline mark', async ({ page }) => {
  const { galleryTimeline } = await timelineModule();
  expect(LIST.length, 'at least one AVAILABLE opening with stats').toBeGreaterThan(0);
  const o = LIST[0];
  const st = statsOf(o.id, DEFAULT_BAND);
  const tl = galleryTimeline(o.trunk.length);
  const nKids = st.branches.reduce((s, b) => s + b.children.length, 0);

  await openGalleryWithClock(page);
  const gallery = galleryEl(page);
  const stage = stageEl(page);
  const board = boardEl(page);
  await expect(gallery).toHaveAttribute('data-index', '0');
  await expect(gallery).toHaveAttribute('data-count', String(LIST.length));
  await expect(page.getByTestId('gallery-title')).toHaveText(o.name);
  await expect(stage).toHaveAttribute('data-opening-id', o.id);
  await expect(stage).toHaveAttribute('data-band', DEFAULT_BAND);
  await expect(page.getByTestId('g-board3d')).toBeVisible();

  // Mounted ≤ 500ms ago, before INTRO_MS: nothing played, no tree yet.
  await expect(stage).toHaveAttribute('data-phase', 'board3d');
  await expect(board).toHaveAttribute('data-played', '0');
  await expect(page.getByTestId('gallery-node')).toHaveCount(0);

  const clock = stageClock(page);
  for (let i = 0; i < tl.moveStarts.length; i++) {
    await clock.to(tl.moveStarts[i] + 50);
    await expect(board, `after moveStarts[${i}]`).toHaveAttribute('data-played', String(i + 1));
    await expect(stage, `after moveStarts[${i}]`).toHaveAttribute('data-phase', 'board3d');
    if (i === 1) {
      // §5 screenshot: after 2 trunk moves + 800ms real time (the pieces' CSS transitions run on the real clock).
      await page.waitForTimeout(800);
      await page.screenshot({ path: 'test-results/gallery-3d.png' });
      // board3d is tilted: rotateX(52deg) foreshortens it, so its box is clearly shorter than it is wide.
      const box = await page.getByTestId('g-board3d').boundingBox();
      expect(box, 'g-board3d has a box').not.toBeNull();
      softly(box!.height, `board3d box ${box!.width}×${box!.height} looks tilted`).toBeLessThan(0.8 * box!.width);
    }
  }
  // Before flatten: the whole trunk has been played.
  await expect(board).toHaveAttribute('data-played', String(o.trunk.length));
  await expect(page.getByTestId('gallery-node')).toHaveCount(0);

  await clock.to(tl.flattenAt + 50);
  await expect(stage).toHaveAttribute('data-phase', 'flatten');
  await expect(board).toHaveAttribute('data-played', String(o.trunk.length));
  await expect(page.getByTestId('gallery-node'), 'no tree nodes while flattening').toHaveCount(0);

  await clock.to(tl.branch1At + 50);
  await expect(stage).toHaveAttribute('data-phase', 'branch1');
  await expect(nodesAt(page, 0)).toHaveCount(1);
  await expect(nodesAt(page, 1)).toHaveCount(st.branches.length);
  await expect(nodesAt(page, 2), 'level 2 waits for branch2').toHaveCount(0);

  await clock.to(tl.branch2At + 50);
  await expect(stage).toHaveAttribute('data-phase', 'branch2');
  await expect(nodesAt(page, 1)).toHaveCount(st.branches.length);
  await expect(nodesAt(page, 2)).toHaveCount(nKids);

  await clock.to(tl.doneAt + 50);
  await expect(stage).toHaveAttribute('data-phase', 'done');
  await expect(board).toHaveAttribute('data-played', String(o.trunk.length));
  await expectPieces(page, o.trunk);
});

test('G2 tree at done: one root, a level-1 card per default-band branch labelled moveLabel · share in order, Σ children level-2 pills', async ({ page }) => {
  const { galleryTimeline } = await timelineModule();
  const o = LIST[0];
  await openGalleryWithClock(page);
  await stageClock(page).to(galleryTimeline(o.trunk.length).doneAt + 50);
  await expect(stageEl(page)).toHaveAttribute('data-phase', 'done');
  await expectTreeAtDone(page, o, statsOf(o.id, DEFAULT_BAND));
});

test('G3 arrows and buttons: ArrowRight → next opening, remounted at board3d; prev/next disabled at the ends, no wrap', async ({ page }) => {
  const { galleryTimeline } = await timelineModule();
  expect(LIST.length, 'needs ≥ 2 AVAILABLE openings with stats').toBeGreaterThanOrEqual(2);
  const [first, second] = LIST;
  const last = LIST[LIST.length - 1];
  const gallery = galleryEl(page);
  const stage = stageEl(page);
  const prev = page.getByTestId('gallery-prev');
  const next = page.getByTestId('gallery-next');

  await openGalleryWithClock(page);
  await expect(prev).toHaveAttribute('aria-label', 'Previous opening');
  await expect(next).toHaveAttribute('aria-label', 'Next opening');
  await stageClock(page).to(galleryTimeline(first.trunk.length).doneAt + 50);
  await expect(stage).toHaveAttribute('data-phase', 'done');

  // Index 0: prev disabled; ArrowLeft neither wraps nor remounts.
  await expect(gallery).toHaveAttribute('data-index', '0');
  await expect(prev).toBeDisabled();
  await expect(next).toBeEnabled();
  await page.keyboard.press('ArrowLeft');
  await expect(gallery).toHaveAttribute('data-index', '0');
  await expect(stage).toHaveAttribute('data-opening-id', first.id);
  await expect(stage, 'no remount at index 0').toHaveAttribute('data-phase', 'done');

  // ArrowRight → the second opening, remounted at the start of its timeline.
  await page.keyboard.press('ArrowRight');
  await expect(gallery).toHaveAttribute('data-index', '1');
  await expect(page.getByTestId('gallery-title')).toHaveText(second.name);
  await expect(stage).toHaveAttribute('data-opening-id', second.id);
  await expect(stage).toHaveAttribute('data-phase', 'board3d');
  await expect(boardEl(page)).toHaveAttribute('data-played', '0');
  await expect(page.getByTestId('gallery-cta')).toHaveAttribute('href', `#/learn/${second.id}`);
  await expect(prev).toBeEnabled();
  // Its own timeline and tree (this stage mounted at the keypress; the clock is paused).
  await page.clock.runFor(galleryTimeline(second.trunk.length).doneAt + 50);
  await expect(stage).toHaveAttribute('data-phase', 'done');
  await expectTreeAtDone(page, second, statsOf(second.id, DEFAULT_BAND));

  // gallery-prev → back to the first.
  await prev.click();
  await expect(gallery).toHaveAttribute('data-index', '0');
  await expect(page.getByTestId('gallery-title')).toHaveText(first.name);
  await expect(prev).toBeDisabled();

  // gallery-next to the last index: next disabled; ArrowRight neither wraps nor remounts.
  for (let i = 1; i < LIST.length; i++) {
    await next.click();
    await expect(gallery).toHaveAttribute('data-index', String(i));
    await expect(page.getByTestId('gallery-title')).toHaveText(LIST[i].name);
  }
  await expect(next).toBeDisabled();
  await expect(prev).toBeEnabled();
  await page.clock.runFor(galleryTimeline(last.trunk.length).doneAt + 50);
  await expect(stage).toHaveAttribute('data-phase', 'done');
  await page.keyboard.press('ArrowRight');
  await expect(gallery).toHaveAttribute('data-index', String(LIST.length - 1));
  await expect(stage).toHaveAttribute('data-opening-id', last.id);
  await expect(stage, 'no remount at the last index').toHaveAttribute('data-phase', 'done');
});

test('G3 wheel: two deltaY-120 events 200ms apart advance exactly one opening; deltas accumulate to |60|; line-mode ×40; every wheel event is prevented', async ({ page }) => {
  expect(LIST.length, 'needs ≥ 3 AVAILABLE openings with stats').toBeGreaterThanOrEqual(3);
  const gallery = galleryEl(page);
  const LOCK_PASSED = 1000; // > the 900ms lock (§4.8)

  await page.goto('/#/openings');
  await expect(stageEl(page)).toBeVisible();
  await expect(gallery).toHaveAttribute('data-index', '0');
  // Record, at window (after main's listener), whether each wheel event was default-prevented.
  await page.evaluate(() => {
    const g = globalThis as unknown as PageGlobals;
    const seen: boolean[] = [];
    g.__wheelPrevented = seen;
    g.addEventListener('wheel', (e) => seen.push(e.defaultPrevented), { passive: true });
  });
  const box = await stageEl(page).boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);

  // Up at index 0: no wrap.
  await page.mouse.wheel(0, -120);
  await page.waitForTimeout(300);
  await expect(gallery).toHaveAttribute('data-index', '0');
  await page.waitForTimeout(LOCK_PASSED);

  // Two 120s, 200ms apart → exactly one step (the second falls in the 900ms lock).
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(200);
  await page.mouse.wheel(0, 120);
  await expect(gallery).toHaveAttribute('data-index', '1');
  await page.waitForTimeout(400);
  await expect(gallery, 'the second event was swallowed by the lock').toHaveAttribute('data-index', '1');
  await expect(page.getByTestId('gallery-title')).toHaveText(LIST[1].name);
  await page.waitForTimeout(LOCK_PASSED);

  // 30 + 30 = 60 reaches the threshold (≥ 60); 30 alone does not.
  await page.mouse.wheel(0, 30);
  await page.waitForTimeout(300);
  await expect(gallery, 'acc 30 < 60: no step').toHaveAttribute('data-index', '1');
  await page.mouse.wheel(0, 30);
  await expect(gallery, 'acc 60: one step').toHaveAttribute('data-index', '2');
  await page.waitForTimeout(LOCK_PASSED);

  // Negative deltas step back.
  await page.mouse.wheel(0, -120);
  await expect(gallery).toHaveAttribute('data-index', '1');
  await page.waitForTimeout(LOCK_PASSED);

  // deltaMode !== 0 multiplies by 40: 2 lines = 80px → one step; and it is prevented.
  const notPrevented = await page.getByTestId('gallery').evaluate((main) => {
    const g = globalThis as unknown as PageGlobals;
    const event = new g.WheelEvent('wheel', { deltaY: 2, deltaMode: g.WheelEvent.DOM_DELTA_LINE, bubbles: true, cancelable: true });
    return (main as unknown as DomEl).dispatchEvent(event);
  });
  expect(notPrevented, 'dispatchEvent returns false when preventDefault() was called').toBe(false);
  await expect(gallery, 'line-mode 2 × 40 = 80 ≥ 60').toHaveAttribute('data-index', '2');

  const prevented = await page.evaluate(() => (globalThis as unknown as PageGlobals).__wheelPrevented ?? []);
  expect(prevented.length, 'every wheel event reached the recorder').toBeGreaterThanOrEqual(7);
  expect(prevented, 'every wheel event is preventDefault()ed, including those in the lock').toEqual(prevented.map(() => true));
});

test('G4 gallery-cta: href #/learn/<id> and "Study the <name> →"; clicking it opens the study app for that opening', async ({ page }) => {
  const o = LIST[0];
  await page.goto('/#/openings');
  const cta = page.getByTestId('gallery-cta');
  await expect(cta).toHaveAttribute('href', `#/learn/${o.id}`);
  await expect(cta).toHaveText(`Study the ${o.name} →`);
  await cta.click();
  await expect.poll(() => hashOf(page)).toBe(`#/learn/${o.id}`);
  await expect(page.locator('h1')).toHaveText(o.name);
  await expect(page.getByTestId('tree-node').first()).toBeVisible();
});

test('G5 band switch: band-1800plus remounts the stage at board3d with that band\'s stats and branches; the band carries over to the next opening', async ({ page }) => {
  const { galleryTimeline } = await timelineModule();
  const o = LIST[0];
  const tl = galleryTimeline(o.trunk.length);
  const stage = stageEl(page);

  await openGalleryWithClock(page);
  await expect(page.getByTestId(`band-${DEFAULT_BAND}`)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('band-1800plus')).toHaveAttribute('aria-pressed', 'false');
  await expect(stage).toHaveAttribute('data-band', DEFAULT_BAND);
  await expectStats(page, o, 0, DEFAULT_BAND);
  await stageClock(page).to(tl.doneAt + 50);
  await expect(stage).toHaveAttribute('data-phase', 'done');

  await page.getByTestId('band-1800plus').click();
  await expect(page.getByTestId('band-1800plus')).toHaveAttribute('aria-pressed', 'true');
  await expect(stage).toHaveAttribute('data-band', '1800plus');
  await expect(stage, 'remounted').toHaveAttribute('data-phase', 'board3d');
  await expect(boardEl(page), 'remounted').toHaveAttribute('data-played', '0');
  await expect(page.getByTestId('gallery-reach')).toHaveText(formatPercent(statsOf(o.id, '1800plus').reach));
  await expectStats(page, o, 0, '1800plus');
  await page.clock.runFor(tl.doneAt + 50);
  await expect(stage).toHaveAttribute('data-phase', 'done');
  await expectTreeAtDone(page, o, statsOf(o.id, '1800plus'));

  await page.getByTestId('band-u1400').click();
  await expect(stage).toHaveAttribute('data-band', 'u1400');
  await expect(stage).toHaveAttribute('data-phase', 'board3d');
  await expectStats(page, o, 0, 'u1400');

  // Band state lives in Gallery (§4.8), so the next opening opens on the same band.
  expect(LIST.length, 'needs ≥ 2 AVAILABLE openings with stats').toBeGreaterThanOrEqual(2);
  await page.keyboard.press('ArrowRight');
  await expect(stage).toHaveAttribute('data-opening-id', LIST[1].id);
  await expect(stage).toHaveAttribute('data-band', 'u1400');
  await expect(page.getByTestId('band-u1400')).toHaveAttribute('aria-pressed', 'true');
  await expectStats(page, LIST[1], 1, 'u1400');
});

test('G6 reduced motion: every listed opening shows data-phase=done and its full tree on first render, with no timers and no transitions or animations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // Clock paused: a timer-driven implementation could never reach `done` here.
  await openGalleryWithClock(page);
  const gallery = galleryEl(page);
  const stage = stageEl(page);

  for (const [i, o] of LIST.entries()) {
    if (i > 0) await page.keyboard.press('ArrowRight');
    await expect(gallery).toHaveAttribute('data-index', String(i));
    await expect(stage).toHaveAttribute('data-opening-id', o.id);
    await expect(stage, o.id).toHaveAttribute('data-phase', 'done');
    await expect(boardEl(page), o.id).toHaveAttribute('data-played', String(o.trunk.length));
    await expectPieces(page, o.trunk);
    await expectTreeAtDone(page, o, statsOf(o.id, DEFAULT_BAND));

    // Transitions off → the board already sits on the root node's board area.
    const r = await stageRects(page);
    const root = r.nodes.find((n) => n.level === '0');
    expect(r.board && root, `${o.id}: g-board3d and the level-0 node have boxes`).toBeTruthy();
    softly(Math.abs(r.board!.x - root!.x), `${o.id}: board x vs root x`).toBeLessThanOrEqual(PX);
    softly(Math.abs(r.board!.y - root!.y), `${o.id}: board y vs root y`).toBeLessThanOrEqual(PX);
    softly(Math.abs(r.board!.width - root!.width), `${o.id}: board width vs root width`).toBeLessThanOrEqual(PX);

    const moving = await page.evaluate(() => {
      const g = globalThis as unknown as PageGlobals;
      const els = [
        g.document.querySelector('[data-testid="g-board3d"]'),
        ...Array.from(g.document.querySelectorAll('[data-testid="gallery-node"], [data-testid="gallery-stage"] svg.g-edges path, .ab-piece')),
      ];
      const out: string[] = [];
      for (const el of els) {
        if (!el) continue;
        const cs = g.getComputedStyle(el);
        const animated = cs.animationName.split(',').some((nm) => nm.trim() !== 'none');
        const transitioned = cs.transitionDuration.split(',').some((d) => parseFloat(d) > 0);
        if (animated || transitioned) {
          const name = el.getAttribute('data-testid') ?? el.getAttribute('class') ?? el.tagName;
          out.push(`${name}: animation=${cs.animationName} transition-duration=${cs.transitionDuration}`);
        }
      }
      return out;
    });
    softly(moving, `${o.id}: reduced motion turns every transition and animation off`).toEqual([]);
  }
});

test('G7 nav-openings from #/learn/italian opens the gallery; its brand-link goes home', async ({ page }) => {
  await page.goto('/#/learn/italian');
  await expect(page.locator('h1')).toHaveText('Italian Game');
  await page.getByTestId('nav-openings').click();
  await expect.poll(() => hashOf(page)).toBe('#/openings');
  await expect(galleryEl(page)).toBeVisible();
  await expect(stageEl(page)).toBeVisible();
  await expect(page.getByTestId('openings-placeholder')).toHaveCount(0);

  await page.getByTestId('brand-link').click();
  await expect(page.getByTestId('landing')).toBeVisible();
});

test('G8 3D→2D lands on the root: at done (+1500ms real) g-board3d covers the root\'s board area from layoutBranches, and every node sits at its laid-out box', async ({ page }) => {
  const { galleryTimeline } = await timelineModule();
  const { layoutBranches } = await layoutModule();
  const o = LIST[0];
  const st = statsOf(o.id, DEFAULT_BAND);

  await openGalleryWithClock(page);
  await stageClock(page).to(galleryTimeline(o.trunk.length).doneAt + 50);
  await expect(stageEl(page)).toHaveAttribute('data-phase', 'done');
  await page.waitForTimeout(1500); // CSS transitions/animations run on the real clock
  await page.screenshot({ path: 'test-results/gallery-tree.png' });

  const r = await stageRects(page);
  expect(r.stage, 'gallery-stage has a box').not.toBeNull();
  expect(r.board, 'g-board3d has a box').not.toBeNull();
  const stage = r.stage!;
  const board = r.board!;
  const layout = layoutBranches({ trunk: o.trunk, branches: st.branches, stage: { width: stage.width, height: stage.height } });
  await expect(stageEl(page)).toHaveAttribute('data-scale', layout.scale.toFixed(3));

  // The flattened board is the root's board: top-left at (root.x, root.y), root.boardSize square.
  const root = layout.root;
  expect(root.boardSize, 'root has a board').not.toBeNull();
  softly(Math.abs(board.x - (stage.x + root.x)), `board x ${board.x} vs stage.x + root.x ${stage.x + root.x}`).toBeLessThanOrEqual(PX);
  softly(Math.abs(board.y - (stage.y + root.y)), `board y ${board.y} vs stage.y + root.y ${stage.y + root.y}`).toBeLessThanOrEqual(PX);
  softly(Math.abs(board.width - root.boardSize!), `board width ${board.width} vs root.boardSize ${root.boardSize}`).toBeLessThanOrEqual(PX);
  softly(Math.abs(board.height - root.boardSize!), `board height ${board.height} vs root.boardSize ${root.boardSize} (flat)`).toBeLessThanOrEqual(PX);

  // The level-0 node: the board's top-left and width match it too (the spec's fallback form).
  const level0 = r.nodes.filter((n) => n.level === '0');
  expect(level0.length, 'one level-0 node').toBe(1);
  softly(Math.abs(board.x - level0[0].x), 'board x vs level-0 node x').toBeLessThanOrEqual(PX);
  softly(Math.abs(board.y - level0[0].y), 'board y vs level-0 node y').toBeLessThanOrEqual(PX);
  softly(Math.abs(board.width - level0[0].width), 'board width vs level-0 node width').toBeLessThanOrEqual(PX);

  // Every rendered node sits at its laid-out (x, y, w, h), and the two key sets are identical.
  expect(r.nodes.map((n) => n.key).sort(), 'rendered node keys = laid-out node keys').toEqual(layout.nodes.map((n) => n.key).sort());
  for (const laid of layout.nodes) {
    const got = r.nodes.find((n) => n.key === laid.key);
    if (!got) continue;
    softly(String(got.level), `${laid.key}: data-level`).toBe(String(laid.level));
    softly(Math.abs(got.x - (stage.x + laid.x)), `${laid.key}: x`).toBeLessThanOrEqual(PX);
    softly(Math.abs(got.y - (stage.y + laid.y)), `${laid.key}: y`).toBeLessThanOrEqual(PX);
    softly(Math.abs(got.width - laid.w), `${laid.key}: w`).toBeLessThanOrEqual(PX);
    softly(Math.abs(got.height - laid.h), `${laid.key}: h`).toBeLessThanOrEqual(PX);
  }
});

// ---------------------------------------------------------------------------------------------
// §4.8 list rule and §2 lazy route. The stats module is replaced with fabricated data at the network
// layer (Vite serves `src/data/openings.stats.json?import` as JS); the gallery code path is real.
// ---------------------------------------------------------------------------------------------

async function serveStats(page: Page, openings: OpeningsStatsFile['openings']): Promise<void> {
  const file = { generatedAt: STATS.generatedAt, openings };
  const body =
    `const stats = ${JSON.stringify(file)};\n` +
    'export const generatedAt = stats.generatedAt;\nexport const openings = stats.openings;\nexport default stats;\n';
  await page.route(/\/src\/data\/openings\.stats\.json(\?.*)?$/, (route) =>
    route.fulfill({ status: 200, contentType: 'text/javascript', body }),
  );
}

test('gallery list: only AVAILABLE openings that have stats, in OPENINGS order (not stats-file order)', async ({ page }) => {
  // Fabricated stats with only London and Italian, London first.
  await serveStats(page, { london: STATS.openings.london, italian: STATS.openings.italian });
  await page.goto('/#/openings');
  const gallery = galleryEl(page);
  await expect(gallery).toHaveAttribute('data-count', '2');
  await expect(gallery).toHaveAttribute('data-index', '0');
  await expect(page.getByTestId('gallery-title')).toHaveText('Italian Game');
  await expect(page.locator('.g-eco')).toContainText('1 / 2');
  await page.keyboard.press('ArrowRight');
  await expect(gallery).toHaveAttribute('data-index', '1');
  await expect(page.getByTestId('gallery-title')).toHaveText('London System');
  await expect(stageEl(page)).toHaveAttribute('data-opening-id', 'london');
  await expect(page.getByTestId('gallery-next')).toBeDisabled();
});

test('gallery list: no openings with stats → gallery-empty linking to #/learn/italian, and no stage', async ({ page }) => {
  await serveStats(page, {});
  await page.goto('/#/openings');
  const empty = page.getByTestId('gallery-empty');
  await expect(empty).toBeVisible();
  await expect(empty.locator('a[href="#/learn/italian"]')).toHaveCount(1);
  await expect(stageEl(page)).toHaveCount(0);
  await expect(page.getByTestId('gallery-cta')).toHaveCount(0);
});

test('lazy route: #/openings shows the loading fallback while the Gallery chunk loads, then the gallery', async ({ page }) => {
  await page.route(/\/src\/gallery\/Gallery\.tsx(\?.*)?$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });
  await page.goto('/#/openings');
  await expect(page.getByTestId('loading')).toBeVisible();
  await expect(page.getByTestId('loading')).toHaveText('Loading…');
  await expect(galleryEl(page)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('loading')).toHaveCount(0);
});

// ---------------------------------------------------------------------------------------------
// Review regressions (coordinator-approved additions).
// ---------------------------------------------------------------------------------------------

interface EventGlobals {
  dispatchEvent(event: unknown): boolean;
  KeyboardEvent: new (type: string, init: Record<string, unknown>) => unknown;
  WheelEvent: new (type: string, init: Record<string, unknown>) => unknown;
}

test('review: a failed Gallery chunk load shows load-error (ErrorBoundary), not a blank page', async ({ page }) => {
  await page.route(/\/src\/gallery\/Gallery\.tsx(\?.*)?$/, (route) => route.abort());
  await page.goto('/#/openings');
  await expect(page.getByTestId('load-error')).toBeVisible();
  await expect(page.getByTestId('load-retry')).toBeVisible();
});

test('review: with no openings, the arrows and keys keep data-index at 0', async ({ page }) => {
  await serveStats(page, {});
  await page.goto('/#/openings');
  await expect(page.getByTestId('gallery-empty')).toBeVisible();
  await expect(page.getByTestId('gallery-prev')).toBeDisabled();
  await expect(page.getByTestId('gallery-next')).toBeDisabled();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(galleryEl(page)).toHaveAttribute('data-index', '0');
});

test('review: Ctrl+wheel (pinch zoom) is neither prevented nor a step; modified arrow keys are ignored', async ({ page }) => {
  expect(LIST.length, 'needs ≥ 2 AVAILABLE openings with stats').toBeGreaterThanOrEqual(2);
  await page.goto('/#/openings');
  const gallery = galleryEl(page);
  await expect(stageEl(page)).toBeVisible();

  const notPrevented = await gallery.evaluate((main) => {
    const g = globalThis as unknown as EventGlobals;
    const event = new g.WheelEvent('wheel', { deltaY: 200, ctrlKey: true, bubbles: true, cancelable: true });
    return (main as unknown as DomEl).dispatchEvent(event);
  });
  expect(notPrevented, 'ctrl+wheel keeps its default (zoom)').toBe(true);
  await page.waitForTimeout(300);
  await expect(gallery, 'ctrl+wheel is not a step').toHaveAttribute('data-index', '0');

  const pressRight = (mods: Record<string, boolean>) =>
    page.evaluate((m) => {
      const g = globalThis as unknown as EventGlobals;
      g.dispatchEvent(new g.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, ...m }));
    }, mods);
  for (const mod of ['altKey', 'metaKey', 'ctrlKey']) {
    await pressRight({ [mod]: true });
    await expect(gallery, `${mod}+ArrowRight is ignored`).toHaveAttribute('data-index', '0');
  }
  await pressRight({});
  await expect(gallery, 'a plain ArrowRight still steps').toHaveAttribute('data-index', '1');
});

test('review: in a short window the stats column scrolls from its top instead of clipping it (safe center)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 420 });
  await page.goto('/#/openings');
  await expect(stageEl(page)).toBeVisible();
  const stats = await page.locator('.g-stats').boundingBox();
  const eco = await page.locator('.g-eco').boundingBox();
  expect(stats && eco, 'stats column and eco line have boxes').toBeTruthy();
  expect(eco!.y, 'the first line starts inside the column').toBeGreaterThanOrEqual(stats!.y);
});

test('review: a captured piece stays on its square while the capturer glides in, then drops (Scotch exd4, Nxd4)', async ({ page }) => {
  const { galleryTimeline, MOVE_MS } = await timelineModule();
  const i = LIST.findIndex((o) => o.id === 'scotch');
  expect(i, 'Scotch is in the gallery').toBeGreaterThan(0);
  const scotch = LIST[i];
  const tl = galleryTimeline(scotch.trunk.length);
  expect(scotch.trunk.slice(5)).toEqual(['e5d4', 'f3d4']);
  const piece = (id: string) => page.locator(`[data-testid="animated-board"] [data-piece-id="${id}"]`);

  await openGalleryWithClock(page);
  for (let k = 0; k < i; k++) await page.keyboard.press('ArrowRight');
  await expect(stageEl(page)).toHaveAttribute('data-opening-id', 'scotch');
  await expect(boardEl(page)).toHaveAttribute('data-played', '0');
  const clock = stageClock(page);

  // 3…exd4 takes White's d-pawn: still rendered (fading) right after the move starts, gone after MOVE_MS.
  await clock.to(tl.moveStarts[5] + 50);
  await expect(boardEl(page)).toHaveAttribute('data-played', '6');
  await expect(piece('wP-d2')).toHaveClass(/ab-piece--captured/);
  await clock.to(tl.moveStarts[5] + 50 + MOVE_MS + 50);
  await expect(piece('wP-d2')).toHaveCount(0);

  // 4.Nxd4 takes that pawn (bP-e7) the same way.
  await clock.to(tl.moveStarts[6] + 50);
  await expect(boardEl(page)).toHaveAttribute('data-played', '7');
  await expect(piece('bP-e7')).toHaveClass(/ab-piece--captured/);
  await expect(piece('wN-g1')).not.toHaveClass(/ab-piece--captured/);
  await clock.to(tl.moveStarts[6] + 50 + MOVE_MS + 50);
  await expect(piece('bP-e7')).toHaveCount(0);
  await expectPieces(page, scotch.trunk);
});
