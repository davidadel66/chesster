import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { Chess } from 'chess.js';
import type { Square } from 'chess.js';
import type { Page } from '@playwright/test';
import { AVAILABLE, BANDS, DEFAULT_BAND, OPENINGS } from '../src/openings';
import type { BandId, OpeningConfig, OpeningId } from '../src/openings';
import type { OpeningBandStats, OpeningsStatsFile } from '../src/tree/stats';
import { formatLine, formatPercent, moveLabel, sanLine } from '../src/tree/format';
import { formatEval } from '../src/tree/annotations';

// design-v2 (docs/active/design-v2.spec.md §4.4, §6 gallery.spec.ts, §8.8, §8.15, §8.18): the openings
// gallery as a three.js stage. Pixels are never asserted (§3): the stage's testable surface is the wrapper's
// data attributes (data-opening-id, data-band, data-phase, data-played, data-fallback), its overlays, and
// the visually hidden `gallery-replies` list.
// src/gallery/stage/timeline is imported lazily, inside the tests that need it, so this file loads (and
// the tests that don't need it run) before that module exists.

type StageTimelineModule = typeof import('../src/gallery/stage/timeline');
const stageTimelineModule = (): Promise<StageTimelineModule> => import('../src/gallery/stage/timeline');

const STATS = JSON.parse(
  readFileSync(new URL('../src/data/openings.stats.json', import.meta.url), 'utf8'),
) as OpeningsStatsFile;

/** OPENINGS filtered to White ids in both AVAILABLE and stats.openings, in OPENINGS order (gallery list rule). */
const LIST: OpeningConfig[] = OPENINGS.filter(
  (o) => o.learner === 'white' && AVAILABLE.includes(o.id) && STATS.openings[o.id] !== undefined,
);

function statsOf(id: OpeningId, band: BandId): OpeningBandStats {
  const s = STATS.openings[id]?.[band];
  if (!s) throw new Error(`openings.stats.json has no ${id} / ${band}`);
  return s;
}

function bandLabel(id: BandId): string {
  const b = BANDS.find((x) => x.id === id);
  if (!b) throw new Error(`no band ${id}`);
  return b.label;
}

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
  dispatchEvent(event: unknown): boolean;
}
interface PageGlobals {
  getComputedStyle(el: DomEl): { clip: string; clipPath: string; opacity: string; display: string; visibility: string };
  addEventListener(type: 'wheel', fn: (e: { defaultPrevented: boolean }) => void, opts: { passive: boolean }): void;
  WheelEvent: { new (type: string, init: Record<string, unknown>): unknown; DOM_DELTA_LINE: number };
  __wheelPrevented?: boolean[];
}

const galleryEl = (page: Page) => page.getByTestId('gallery');
const stageEl = (page: Page) => page.getByTestId('gallery-stage');
const replyEls = (page: Page) => page.getByTestId('gallery-reply');

/**
 * §8.18 clock recipe: install({time:0}) → pauseAt(0) → goto → runFor(500). Paused, only runFor/fastForward
 * move the page's clock, so the stage's phase timers and rAF loop are fully under the test's control.
 */
async function openGalleryWithClock(page: Page, path = '/#/openings'): Promise<void> {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(0);
  await page.goto(path);
  await page.clock.runFor(500); // let React 19's Suspense reveal timer fire
  await expect(stageEl(page)).toBeVisible();
}

/**
 * Fake-clock cursor from the moment the current stage was mounted. `to(ms)` walks with
 * `clock.fastForward(ms - elapsed)` (§8.18: runFor across a whole sequence is ~2.5× slower than real time).
 * After `openGalleryWithClock` the first stage mounted somewhere in the 500ms runFor window, so its own
 * timeline is in [ms, ms + 500]; a stage remounted by a click or key press while the clock is paused
 * starts exactly at the cursor's 0. Every window probed here (`mark + 50` … `mark + 550`) lies inside the
 * phase / ply it targets: phases last ≥ 700ms (drop) and ≥ 1160ms (branches), plies 760ms.
 */
function stageClock(page: Page) {
  let elapsed = 0;
  return {
    async to(ms: number): Promise<void> {
      expect(ms, 'the stage clock only moves forward').toBeGreaterThanOrEqual(elapsed);
      if (ms > elapsed) await page.clock.fastForward(ms - elapsed);
      elapsed = ms;
    },
  };
}

/** §4.4: `{moveLabel(n, san)} · {formatPercent(share)}` + ` → {moveLabel(n+1, reply)}` when there is a reply. */
function expectedReplies(o: OpeningConfig, st: OpeningBandStats): string[] {
  const n = o.trunk.length;
  return st.branches.map(
    (b) => `${moveLabel(n, b.san)} · ${formatPercent(b.share)}${b.reply ? ` → ${moveLabel(n + 1, b.reply)}` : ''}`,
  );
}

async function expectReplies(page: Page, o: OpeningConfig, band: BandId): Promise<void> {
  const st = statsOf(o.id, band);
  await expect(page.getByTestId('gallery-replies'), `${o.id} / ${band}: one reply list`).toHaveCount(1);
  await expect(replyEls(page), `${o.id} / ${band}: gallery-reply texts = stats branches, in order`).toHaveText(
    expectedReplies(o, st),
  );
}

/** The reply list's box and the CSS that can hide it visually (but keep it in the a11y tree). */
const replyListStyle = (page: Page) =>
  page.getByTestId('gallery-replies').evaluate((el) => {
    const g = globalThis as unknown as PageGlobals;
    const d = el as unknown as DomEl;
    const r = d.getBoundingClientRect();
    const cs = g.getComputedStyle(d);
    return { width: r.width, height: r.height, clip: cs.clip, clipPath: cs.clipPath, opacity: cs.opacity };
  });

/**
 * §4.4 overlays: "Most played replies · {band.label}" plus the trunk, and "Move your cursor to look around".
 * Coordinator decision: the WebGL fallback keeps every overlay except the cursor hint (no 3D to look around).
 */
async function expectOverlays(page: Page, o: OpeningConfig, band: BandId, { fallback = false } = {}): Promise<void> {
  const gallery = galleryEl(page);
  const label = bandLabel(band).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await expect(gallery.getByText(new RegExp(`most played replies · ${label}`, 'i')), `${o.id}: replies label`).toBeVisible();
  const hint = gallery.getByText('Move your cursor to look around');
  if (fallback) await expect(hint, `${o.id}: no cursor hint in the 2D fallback`).toHaveCount(0);
  else await expect(hint, `${o.id}: cursor hint`).toBeVisible();
  // The trunk shows twice: in the stage overlay and in the stats panel.
  const trunk = gallery.getByText(formatLine(sanLine(o.trunk)), { exact: true });
  await expect(trunk.first()).toBeVisible();
  expect(await trunk.count(), `${o.id}: trunk in the stage overlay and in the stats panel`).toBeGreaterThanOrEqual(2);
}

/** §4.4 stats panel for opening `o` at list position `index` with band `band`. */
async function expectStats(page: Page, o: OpeningConfig, index: number, band: BandId): Promise<void> {
  const st = statsOf(o.id, band);
  const tag = `${o.id} / ${band}`;
  await expect(page.getByTestId('gallery-title'), tag).toHaveText(o.name);
  await expect(page.locator('.g-eco'), tag).toHaveText(
    `${st.opening?.eco ? `${st.opening.eco} · ` : ''}${index + 1} / ${LIST.length}`,
  );
  await expect(page.locator('.g-trunk'), tag).toHaveText(formatLine(sanLine(o.trunk)));
  await expect(page.locator('.g-blurb'), tag).toHaveText(o.blurb);
  // W/D/L: three labels spread across the bar's width, each its own element (inventory §3.3).
  const wdl = page.getByTestId('gallery-wdl');
  for (const text of [`White ${formatPercent(st.white)}`, `Draw ${formatPercent(st.draws)}`, `Black ${formatPercent(st.black)}`]) {
    await expect(wdl.getByText(text, { exact: true }), `${tag}: W/D/L label "${text}" is its own element`).toHaveCount(1);
  }
  await expect(page.getByTestId('gallery-reach'), tag).toHaveText(formatPercent(st.reach));
  await expect(page.getByTestId('gallery-lines'), tag).toHaveText(String(st.lines));
  await expect(page.getByTestId('gallery-punish'), `${tag}: punish is a count (stats.punishable)`).toHaveText(
    String(st.punishable),
  );
  await expect(page.getByTestId('gallery-eval'), tag).toHaveText(formatEval(st.evalAtRoot));
  await expect(page.getByTestId('gallery-cta'), tag).toHaveAttribute('href', `#/learn/${o.id}`);
}

// ---------------------------------------------------------------------------------------------

test('G1 stage timeline: #/openings shows gallery-stage for the first opening; data-phase drop → trunk → branches → done at stageTimeline marks; data-played follows moveStarts', async ({ page }) => {
  const { stageTimeline } = await stageTimelineModule();
  expect(LIST.length, 'at least one AVAILABLE opening with stats').toBeGreaterThan(0);
  const o = LIST[0];
  const st = statsOf(o.id, DEFAULT_BAND);
  const tl = stageTimeline(o.trunk.length, st.branches.length);

  await openGalleryWithClock(page);
  const gallery = galleryEl(page);
  const stage = stageEl(page);
  await expect(gallery).toHaveAttribute('data-index', '0');
  await expect(gallery).toHaveAttribute('data-count', String(LIST.length));
  await expect(page.getByTestId('gallery-title')).toHaveText(o.name);
  await expect(stage).toHaveAttribute('data-opening-id', o.id);
  await expect(stage).toHaveAttribute('data-band', DEFAULT_BAND);
  // WebGL works headless (SwiftShader): a real canvas, not the 2D fallback.
  await expect(stage.locator('canvas'), 'one WebGL canvas in the stage').toHaveCount(1);
  await expect(stage).not.toHaveAttribute('data-fallback', 'true');
  await expectOverlays(page, o, DEFAULT_BAND);

  // Mounted ≤ 500ms ago, before the first move at 700ms: pieces dropping, nothing played.
  await expect(stage).toHaveAttribute('data-phase', 'drop');
  await expect(stage).toHaveAttribute('data-played', '0');

  const clock = stageClock(page);
  for (let i = 0; i < tl.moveStarts.length; i++) {
    await clock.to(tl.moveStarts[i] + 50);
    await expect(stage, `after moveStarts[${i}]`).toHaveAttribute('data-phase', 'trunk');
    await expect(stage, `after moveStarts[${i}]`).toHaveAttribute('data-played', String(i + 1));
  }

  await clock.to(tl.branchesAt + 50);
  await expect(stage).toHaveAttribute('data-phase', 'branches');
  await expect(stage).toHaveAttribute('data-played', String(o.trunk.length));

  await clock.to(tl.doneAt + 50);
  await expect(stage).toHaveAttribute('data-phase', 'done');
  await expect(stage).toHaveAttribute('data-played', String(o.trunk.length));
  await expect(stage).toHaveAttribute('data-opening-id', o.id);
});

test('G2 replies at done: gallery-reply texts equal the default-band stats branches in order, in a visually hidden list; screenshot gallery.png after done + runFor(1000)', async ({ page }) => {
  const { stageTimeline } = await stageTimelineModule();
  const o = LIST[0];
  const st = statsOf(o.id, DEFAULT_BAND);
  await openGalleryWithClock(page);
  await stageClock(page).to(stageTimeline(o.trunk.length, st.branches.length).doneAt + 50);
  await expect(stageEl(page)).toHaveAttribute('data-phase', 'done');

  // §8.18: after done, runFor(1000) (rAF frames) before any screenshot. The stage stays done.
  await page.clock.runFor(1000);
  await expect(stageEl(page)).toHaveAttribute('data-phase', 'done');
  await page.screenshot({ path: 'test-results/gallery.png' });

  await expectReplies(page, o, DEFAULT_BAND);
  expect(st.branches.length, 'the default band has 3–5 branches').toBeGreaterThanOrEqual(3);

  const s = await replyListStyle(page);
  const visuallyHidden =
    s.width <= 1 || s.height <= 1 || (s.clipPath !== 'none' && s.clipPath !== '') || (s.clip !== 'auto' && s.clip !== '') || s.opacity === '0';
  expect(visuallyHidden, `gallery-replies is visually hidden over the WebGL stage (${JSON.stringify(s)})`).toBe(true);
});

test('G3 arrows and buttons: ArrowRight → next opening, remounted at drop; prev/next disabled at the ends, no wrap, no remount', async ({ page }) => {
  const { stageTimeline } = await stageTimelineModule();
  expect(LIST.length, 'needs ≥ 2 AVAILABLE openings with stats').toBeGreaterThanOrEqual(2);
  const [first, second] = LIST;
  const last = LIST[LIST.length - 1];
  const doneOf = (o: OpeningConfig) => stageTimeline(o.trunk.length, statsOf(o.id, DEFAULT_BAND).branches.length).doneAt;
  const gallery = galleryEl(page);
  const stage = stageEl(page);
  const prev = page.getByTestId('gallery-prev');
  const next = page.getByTestId('gallery-next');

  await openGalleryWithClock(page);
  await expect(prev).toHaveAttribute('aria-label', 'Previous opening');
  await expect(next).toHaveAttribute('aria-label', 'Next opening');
  await stageClock(page).to(doneOf(first) + 50);
  await expect(stage).toHaveAttribute('data-phase', 'done');

  // Index 0: prev disabled; ArrowLeft neither wraps nor remounts.
  await expect(gallery).toHaveAttribute('data-index', '0');
  await expect(prev).toBeDisabled();
  await expect(next).toBeEnabled();
  await page.keyboard.press('ArrowLeft');
  await expect(gallery).toHaveAttribute('data-index', '0');
  await expect(stage).toHaveAttribute('data-opening-id', first.id);
  await expect(stage, 'no remount at index 0').toHaveAttribute('data-phase', 'done');

  // ArrowRight → the second opening: a hard restart at drop with nothing played.
  await page.keyboard.press('ArrowRight');
  await expect(gallery).toHaveAttribute('data-index', '1');
  await expect(page.getByTestId('gallery-title')).toHaveText(second.name);
  await expect(stage).toHaveAttribute('data-opening-id', second.id);
  await expect(stage).toHaveAttribute('data-phase', 'drop');
  await expect(stage).toHaveAttribute('data-played', '0');
  await expect(page.getByTestId('gallery-cta')).toHaveAttribute('href', `#/learn/${second.id}`);
  await expect(prev).toBeEnabled();
  // Its own timeline (this stage mounted at the key press; the clock is paused) and its own replies.
  await stageClock(page).to(doneOf(second) + 50);
  await expect(stage).toHaveAttribute('data-phase', 'done');
  await expect(stage).toHaveAttribute('data-played', String(second.trunk.length));
  await expectReplies(page, second, DEFAULT_BAND);

  // gallery-prev → back to the first.
  await prev.click();
  await expect(gallery).toHaveAttribute('data-index', '0');
  await expect(page.getByTestId('gallery-title')).toHaveText(first.name);
  await expect(stage).toHaveAttribute('data-opening-id', first.id);
  await expect(prev).toBeDisabled();

  // gallery-next to the last index: next disabled; ArrowRight neither wraps nor remounts.
  for (let i = 1; i < LIST.length; i++) {
    await next.click();
    await expect(gallery).toHaveAttribute('data-index', String(i));
    await expect(page.getByTestId('gallery-title')).toHaveText(LIST[i].name);
    await expect(stage).toHaveAttribute('data-opening-id', LIST[i].id);
  }
  await expect(next).toBeDisabled();
  await expect(prev).toBeEnabled();
  await stageClock(page).to(doneOf(last) + 50);
  await expect(stage).toHaveAttribute('data-phase', 'done');
  await page.keyboard.press('ArrowRight');
  await expect(gallery).toHaveAttribute('data-index', String(LIST.length - 1));
  await expect(stage).toHaveAttribute('data-opening-id', last.id);
  await expect(stage, 'no remount at the last index').toHaveAttribute('data-phase', 'done');
});

test('G3 dots: one gallery-dot per opening; clicking a dot jumps to that opening and restarts the stage at drop', async ({ page }) => {
  expect(LIST.length, 'needs ≥ 3 AVAILABLE openings with stats').toBeGreaterThanOrEqual(3);
  const gallery = galleryEl(page);
  const stage = stageEl(page);
  const dots = page.getByTestId('gallery-dot');

  await openGalleryWithClock(page);
  await expect(dots).toHaveCount(LIST.length);

  const target = LIST.length - 2; // not adjacent to index 0, not the end
  await dots.nth(target).click();
  await expect(gallery).toHaveAttribute('data-index', String(target));
  await expect(page.getByTestId('gallery-title')).toHaveText(LIST[target].name);
  await expect(stage).toHaveAttribute('data-opening-id', LIST[target].id);
  await expect(stage, 'a dot click is a hard restart').toHaveAttribute('data-phase', 'drop');
  await expect(stage).toHaveAttribute('data-played', '0');
  await expect(page.getByTestId('gallery-prev')).toBeEnabled();

  await dots.nth(LIST.length - 1).click();
  await expect(gallery).toHaveAttribute('data-index', String(LIST.length - 1));
  await expect(stage).toHaveAttribute('data-opening-id', LIST[LIST.length - 1].id);
  await expect(page.getByTestId('gallery-next')).toBeDisabled();

  await dots.nth(0).click();
  await expect(gallery).toHaveAttribute('data-index', '0');
  await expect(stage).toHaveAttribute('data-opening-id', LIST[0].id);
  await expect(page.getByTestId('gallery-prev')).toBeDisabled();
});

test('G3 wheel: two deltaY-120 events 200ms apart advance exactly one opening; deltas accumulate to |60|; line-mode ×40; every wheel event is prevented', async ({ page }) => {
  expect(LIST.length, 'needs ≥ 3 AVAILABLE openings with stats').toBeGreaterThanOrEqual(3);
  const gallery = galleryEl(page);
  const LOCK_PASSED = 1000; // > the 900ms lock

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
  await expect(stageEl(page)).toHaveAttribute('data-opening-id', LIST[1].id);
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

test('G4 gallery-cta: renders exactly "Study the Italian Game →" (spacing intact), links to #/learn/italian and opens the study app', async ({ page }) => {
  const o = LIST[0];
  expect(o.id, 'the first gallery opening is the Italian').toBe('italian');
  await page.goto('/#/openings');
  const cta = page.getByTestId('gallery-cta');
  await expect(cta).toHaveAttribute('href', '#/learn/italian');
  // innerText (as rendered), so the design's flex-whitespace bug ("Study theItalian Game→") fails it.
  await expect(cta).toHaveText('Study the Italian Game →', { useInnerText: true });
  await cta.click();
  await expect.poll(() => hashOf(page)).toBe('#/learn/italian');
  await expect(page.locator('h1')).toHaveText('Italian Game');
  await expect(page.getByTestId('tree-node').first()).toBeVisible();
});

test('G5 band switch: band-1800plus restarts the stage at drop with that band\'s reach, label and replies; the band carries over to the next opening', async ({ page }) => {
  const { stageTimeline } = await stageTimelineModule();
  const o = LIST[0];
  const stage = stageEl(page);
  const doneOf = (band: BandId) => stageTimeline(o.trunk.length, statsOf(o.id, band).branches.length).doneAt;
  expect(statsOf(o.id, '1800plus').reach, 'fixture: the bands differ in reach').not.toBe(statsOf(o.id, DEFAULT_BAND).reach);
  expect(expectedReplies(o, statsOf(o.id, '1800plus')), 'fixture: the bands differ in replies').not.toEqual(
    expectedReplies(o, statsOf(o.id, DEFAULT_BAND)),
  );

  await openGalleryWithClock(page);
  await expect(page.getByTestId(`band-${DEFAULT_BAND}`)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('band-1800plus')).toHaveAttribute('aria-pressed', 'false');
  await expect(stage).toHaveAttribute('data-band', DEFAULT_BAND);
  await expectStats(page, o, 0, DEFAULT_BAND);
  await stageClock(page).to(doneOf(DEFAULT_BAND) + 50);
  await expect(stage).toHaveAttribute('data-phase', 'done');
  await expectReplies(page, o, DEFAULT_BAND);

  await page.getByTestId('band-1800plus').click();
  await expect(page.getByTestId('band-1800plus')).toHaveAttribute('aria-pressed', 'true');
  await expect(stage).toHaveAttribute('data-band', '1800plus');
  await expect(stage).toHaveAttribute('data-opening-id', o.id);
  await expect(stage, 'remounted: back to drop').toHaveAttribute('data-phase', 'drop');
  await expect(stage, 'remounted: nothing played').toHaveAttribute('data-played', '0');
  await expect(page.getByTestId('gallery-reach')).toHaveText(formatPercent(statsOf(o.id, '1800plus').reach));
  await expectStats(page, o, 0, '1800plus');
  await expectOverlays(page, o, '1800plus');
  await stageClock(page).to(doneOf('1800plus') + 50);
  await expect(stage).toHaveAttribute('data-phase', 'done');
  await expectReplies(page, o, '1800plus');

  await page.getByTestId('band-u1400').click();
  await expect(stage).toHaveAttribute('data-band', 'u1400');
  await expect(stage).toHaveAttribute('data-phase', 'drop');
  await expectStats(page, o, 0, 'u1400');

  // Band state lives in Gallery, so the next opening opens on the same band.
  expect(LIST.length, 'needs ≥ 2 AVAILABLE openings with stats').toBeGreaterThanOrEqual(2);
  await page.keyboard.press('ArrowRight');
  await expect(stage).toHaveAttribute('data-opening-id', LIST[1].id);
  await expect(stage).toHaveAttribute('data-band', 'u1400');
  await expect(page.getByTestId('band-u1400')).toHaveAttribute('aria-pressed', 'true');
  await expectStats(page, LIST[1], 1, 'u1400');
});

test('G6 stats panel: every opening shows its stats; gallery-punish is the count stats.punishable (London "0") under "opponent replies you can punish"; eval caption "engine eval"', async ({ page }) => {
  const london = LIST.findIndex((o) => o.id === 'london');
  expect(london, 'London is in the gallery').toBeGreaterThan(0);
  expect(statsOf('london', DEFAULT_BAND).punishable, 'fixture: London has no punishable replies').toBe(0);

  await page.goto('/#/openings');
  await expect(stageEl(page)).toBeVisible();
  for (const [i, o] of LIST.entries()) {
    if (i > 0) await page.keyboard.press('ArrowRight');
    await expect(galleryEl(page)).toHaveAttribute('data-index', String(i));
    await expect(stageEl(page)).toHaveAttribute('data-opening-id', o.id);
    await expectStats(page, o, i, DEFAULT_BAND);
    await expect(page.getByText('opponent replies you can punish', { exact: true })).toBeVisible();
    await expect(page.getByText('engine eval', { exact: true }), 'the eval caption is just "engine eval"').toBeVisible();
    if (o.id === 'london') {
      await expect(page.getByTestId('gallery-punish'), 'London: "0", not "—"').toHaveText('0');
    }
  }
});

test('G7 reduced motion: every listed opening shows data-phase=done, every ply played and its replies on first render, with the clock paused', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // Clock paused: a timer-driven stage could never reach `done` here.
  await openGalleryWithClock(page);
  const gallery = galleryEl(page);
  const stage = stageEl(page);

  for (const [i, o] of LIST.entries()) {
    if (i > 0) await page.keyboard.press('ArrowRight');
    await expect(gallery).toHaveAttribute('data-index', String(i));
    await expect(stage).toHaveAttribute('data-opening-id', o.id);
    await expect(stage, o.id).toHaveAttribute('data-phase', 'done');
    await expect(stage, o.id).toHaveAttribute('data-played', String(o.trunk.length));
    // The final state is rendered by the WebGL stage itself, not the fallback.
    await expect(stage.locator('canvas'), `${o.id}: still a WebGL canvas`).toHaveCount(1);
    await expect(stage, o.id).not.toHaveAttribute('data-fallback', 'true');
    await expectReplies(page, o, DEFAULT_BAND);
  }
});

test('G8 nav-openings from #/learn/italian opens the gallery; its brand-link goes home', async ({ page }) => {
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

/** Makes WebGL unavailable: canvas getContext('webgl2' | 'webgl' | 'experimental-webgl') returns null. */
const NO_WEBGL = `(() => {
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    if (type === 'webgl2' || type === 'webgl' || type === 'experimental-webgl') return null;
    return orig.call(this, type, ...rest);
  };
})();`;

test('G9 WebGL unavailable: the stage falls back to a 2D MiniBoard with data-fallback="true", data-phase="done" and the reply list made visible', async ({ page }) => {
  await page.addInitScript({ content: NO_WEBGL });
  await page.goto('/#/openings');
  const stage = stageEl(page);
  const o = LIST[0];

  await expect(stage).toBeVisible();
  await expect(stage).toHaveAttribute('data-fallback', 'true');
  await expect(stage).toHaveAttribute('data-opening-id', o.id);
  await expect(stage).toHaveAttribute('data-band', DEFAULT_BAND);
  await expect(stage, 'fallback is the final state at once').toHaveAttribute('data-phase', 'done');
  await expect(stage.locator('.mini-board'), 'a MiniBoard of the trunk end').toHaveCount(1);
  await expectOverlays(page, o, DEFAULT_BAND, { fallback: true });

  await expectReplies(page, o, DEFAULT_BAND);
  await expect(page.getByTestId('gallery-replies')).toBeVisible();
  for (let i = 0; i < statsOf(o.id, DEFAULT_BAND).branches.length; i++) await expect(replyEls(page).nth(i)).toBeVisible();
  const s = await replyListStyle(page);
  expect(
    s.width > 1 && s.height > 1 && (s.clipPath === 'none' || s.clipPath === '') && (s.clip === 'auto' || s.clip === '') && s.opacity !== '0',
    `the reply list is made visible in the fallback (${JSON.stringify(s)})`,
  ).toBe(true);

  // The next opening falls back the same way, with its own replies; the gallery is still usable.
  expect(LIST.length, 'needs ≥ 2 AVAILABLE openings with stats').toBeGreaterThanOrEqual(2);
  await page.keyboard.press('ArrowRight');
  await expect(stage).toHaveAttribute('data-opening-id', LIST[1].id);
  await expect(stage).toHaveAttribute('data-fallback', 'true');
  await expect(stage).toHaveAttribute('data-phase', 'done');
  await expectReplies(page, LIST[1], DEFAULT_BAND);
  await expect(page.getByTestId('gallery-title')).toHaveText(LIST[1].name);
});

test('G10 no WebGL context leak: after 20 opening switches there is exactly one canvas and no "Too many active WebGL contexts" warning', async ({ page }) => {
  test.setTimeout(90_000);
  expect(LIST.length, 'needs ≥ 2 AVAILABLE openings with stats').toBeGreaterThanOrEqual(2);
  const messages: string[] = [];
  const errors: string[] = [];
  page.on('console', (msg) => messages.push(msg.text()));
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/#/openings');
  const stage = stageEl(page);
  await expect(stage).toHaveAttribute('data-opening-id', LIST[0].id);
  await expect(stage.locator('canvas')).toHaveCount(1);

  // Sweep → to the end and ← back to the start until 20 switches have happened.
  let index = 0;
  let dir = 1;
  for (let k = 0; k < 20; k++) {
    if (index + dir < 0 || index + dir >= LIST.length) dir = -dir;
    await page.keyboard.press(dir > 0 ? 'ArrowRight' : 'ArrowLeft');
    index += dir;
    await expect(galleryEl(page), `switch ${k + 1}`).toHaveAttribute('data-index', String(index));
    await expect(stage, `switch ${k + 1}`).toHaveAttribute('data-opening-id', LIST[index].id);
  }
  await page.waitForTimeout(1000); // let any lost-context warning surface

  await expect(page.locator('canvas'), 'exactly one canvas in the DOM after 20 switches').toHaveCount(1);
  await expect(stage, 'still a live WebGL stage, not the fallback').not.toHaveAttribute('data-fallback', 'true');
  expect(
    messages.filter((m) => m.includes('Too many active WebGL contexts')),
    'no "Too many active WebGL contexts" console message',
  ).toEqual([]);
  expect(errors, 'no page errors while switching').toEqual([]);
});

test('G11 three.js stays in the gallery chunk: the study and the landing never request three; the gallery does', async ({ page }) => {
  const THREE = /(^|\/)three(\.module)?(\.min)?\.js$|\/node_modules\/three\//;
  const threeRequests: string[] = [];
  page.on('request', (req) => {
    if (THREE.test(new URL(req.url()).pathname)) threeRequests.push(req.url());
  });

  await page.goto('/#/learn/italian');
  await expect(page.getByTestId('tree-node').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.goto('/#/');
  await page.waitForLoadState('networkidle');
  expect(threeRequests, 'no three request outside the gallery').toEqual([]);

  // Positive control: the gallery does load it (so the pattern above can match).
  await page.goto('/#/openings');
  await expect(stageEl(page).locator('canvas')).toHaveCount(1);
  expect(threeRequests.length, 'the gallery requests three').toBeGreaterThan(0);
});

// ---------------------------------------------------------------------------------------------
// black-side spec "Gallery" (ticket 07): the White / Black toggle, `#/openings/black`, the Black screens, and
// the band line (the trunk plus the level's `rootLearnerUci`) on the stage, in its timeline, in both trunk
// texts and in the reply labels. Ticket 08 (B6–B8, below) turns the stage to Black's side.
// ---------------------------------------------------------------------------------------------

/** OPENINGS filtered to Black ids in both AVAILABLE and stats.openings, in OPENINGS order. */
const BLACK_LIST: OpeningConfig[] = OPENINGS.filter(
  (o) => o.learner === 'black' && AVAILABLE.includes(o.id) && STATS.openings[o.id] !== undefined,
);

/**
 * A Black level's band line, from its stats: the trunk, plus your first move when the level's root carries one
 * (the old openings "as Black"; Black's own openings end their trunk on your move, so they have none).
 */
function bandLineOf(o: OpeningConfig, st: OpeningBandStats): string[] {
  return st.rootLearnerUci ? [...o.trunk, st.rootLearnerUci] : [...o.trunk];
}

/** "At this level you play 3…Bc5": your first move, numbered after the trunk. */
function firstMoveText(o: OpeningConfig, st: OpeningBandStats): string {
  if (!st.rootLearnerSan) throw new Error(`${o.id}: Black stats without rootLearnerSan`);
  return `At this level you play ${moveLabel(o.trunk.length, st.rootLearnerSan)}`;
}

/** Like `expectedReplies`, numbered after the band line: White's reply, then your answer. */
function expectedBlackReplies(o: OpeningConfig, st: OpeningBandStats): string[] {
  const n = bandLineOf(o, st).length;
  return st.branches.map(
    (b) => `${moveLabel(n, b.san)} · ${formatPercent(b.share)}${b.reply ? ` → ${moveLabel(n + 1, b.reply)}` : ''}`,
  );
}

async function expectBlackScreen(page: Page, o: OpeningConfig, index: number, band: BandId): Promise<void> {
  const st = statsOf(o.id, band);
  const tag = `${o.id} / ${band}`;
  const lineText = formatLine(sanLine(bandLineOf(o, st)));
  await expect(page.getByTestId('gallery-title'), tag).toHaveText(o.name);
  await expect(stageEl(page), tag).toHaveAttribute('data-opening-id', o.id);
  await expect(stageEl(page), tag).toHaveAttribute('data-band', band);
  await expect(page.locator('.g-eco'), tag).toContainText(`${index + 1} / ${BLACK_LIST.length}`);
  if (st.rootLearnerSan) {
    await expect(page.getByTestId('gallery-first-move'), `${tag}: first move from that level's stats`).toHaveText(
      firstMoveText(o, st),
    );
  } else {
    await expect(page.getByTestId('gallery-first-move'), `${tag}: no first move, so no first-move line`).toHaveCount(0);
  }
  await expect(page.locator('.g-trunk'), `${tag}: the stats' trunk text is the band line`).toHaveText(lineText);
  await expect(page.locator('.g-overlay-trunk'), `${tag}: the overlay's trunk text is the band line`).toHaveText(lineText);
  await expect(page.getByTestId('gallery-reach'), tag).toHaveText(formatPercent(st.reach));
  await expect(page.getByTestId('gallery-punish'), tag).toHaveText(String(st.punishable));
  await expect(replyEls(page), `${tag}: gallery-reply texts = that level's Black stats branches, after the band line`).toHaveText(
    expectedBlackReplies(o, st),
  );
  await expect(page.getByTestId('gallery-cta'), tag).toHaveAttribute('href', `#/learn/${o.id}`);
  await expect(page.getByTestId('gallery-cta'), tag).toHaveText(`Study the ${o.name} as Black →`, { useInnerText: true });
}

test('B1 side toggle: White / Black after the gallery label, White by default; gallery-side-black goes to #/openings/black and lists the available Black openings, first the King\'s Pawn Game', async ({ page }) => {
  expect(BLACK_LIST.length, 'at least one AVAILABLE Black opening with stats').toBeGreaterThan(0);
  expect(BLACK_LIST[0].id, "the first Black screen is the King's Pawn Game (1.e4 answers first, by popularity)").toBe('kings-pawn');
  const gallery = galleryEl(page);
  const white = page.getByTestId('gallery-side-white');
  const black = page.getByTestId('gallery-side-black');

  await page.goto('/#/openings');
  await expect(stageEl(page)).toBeVisible();
  // Same markup as the level switcher: a button group of aria-pressed buttons, right after "Openings".
  const toggle = page.locator('.gallery-label + .button-group[role="group"]');
  await expect(toggle).toHaveCount(1);
  await expect(toggle.locator('button')).toHaveText(['White', 'Black']);
  await expect(toggle.getByTestId('gallery-side-white')).toHaveCount(1);
  await expect(toggle.getByTestId('gallery-side-black')).toHaveCount(1);
  await expect(white).toHaveAttribute('aria-pressed', 'true');
  await expect(black).toHaveAttribute('aria-pressed', 'false');
  await expect(gallery).toHaveAttribute('data-count', String(LIST.length));
  await expect(page.getByTestId('gallery-first-move'), 'White screens have no first-move line').toHaveCount(0);

  await black.click();
  await expect.poll(() => hashOf(page)).toBe('#/openings/black');
  await expect(black).toHaveAttribute('aria-pressed', 'true');
  await expect(white).toHaveAttribute('aria-pressed', 'false');
  await expect(gallery).toHaveAttribute('data-count', String(BLACK_LIST.length));
  await expect(gallery).toHaveAttribute('data-index', '0');
  await expect(page.getByTestId('gallery-dot')).toHaveCount(BLACK_LIST.length);
  await expect(page.getByTestId('gallery-prev')).toBeDisabled();
  for (const [i, o] of BLACK_LIST.entries()) {
    if (i > 0) await page.keyboard.press('ArrowRight');
    await expect(gallery).toHaveAttribute('data-index', String(i));
    await expectBlackScreen(page, o, i, DEFAULT_BAND);
  }
  await expect(page.getByTestId('gallery-next'), 'the last Black screen').toBeDisabled();
});

test('B2 Black stage: it plays the band line (the King\'s Pawn Game: the trunk, ending on your e5) on the stageTimeline marks, then the replies of that level\'s Black stats', async ({ page }) => {
  const { stageTimeline } = await stageTimelineModule();
  const o = BLACK_LIST[0];
  const st = statsOf(o.id, DEFAULT_BAND);
  const line = bandLineOf(o, st);
  expect(st.rootLearnerUci, "data: Black's own opening has no first move at the root").toBeUndefined();
  expect(line, 'the band line is the trunk').toEqual(o.trunk);
  const tl = stageTimeline(line.length, st.branches.length);

  await openGalleryWithClock(page, '/#/openings/black');
  const stage = stageEl(page);
  await expect(page.getByTestId('gallery-side-black')).toHaveAttribute('aria-pressed', 'true');
  await expect(stage.locator('canvas'), 'one WebGL canvas in the stage').toHaveCount(1);
  await expect(stage).not.toHaveAttribute('data-fallback', 'true');
  await expectBlackScreen(page, o, 0, DEFAULT_BAND);
  await expect(stage).toHaveAttribute('data-phase', 'drop');
  await expect(stage).toHaveAttribute('data-played', '0');

  const clock = stageClock(page);
  for (let i = 0; i < tl.moveStarts.length; i++) {
    await clock.to(tl.moveStarts[i] + 50);
    await expect(stage, `after moveStarts[${i}]`).toHaveAttribute('data-phase', 'trunk');
    await expect(stage, `after moveStarts[${i}]`).toHaveAttribute('data-played', String(i + 1));
  }
  await clock.to(tl.branchesAt + 50);
  await expect(stage).toHaveAttribute('data-phase', 'branches');
  await expect(stage, 'the band line, ending on your move, was played before the branches').toHaveAttribute('data-played', String(line.length));
  await clock.to(tl.doneAt + 50);
  await expect(stage).toHaveAttribute('data-phase', 'done');
  await expect(stage).toHaveAttribute('data-played', String(line.length));
  await expect(replyEls(page)).toHaveText(expectedBlackReplies(o, st));
});

test('B3 Black CTA: "Study the King\'s Pawn Game as Black →" opens #/learn/kings-pawn, and Back returns to the Black list; White\'s CTA is unchanged', async ({ page }) => {
  const o = BLACK_LIST[0];
  await page.goto('/#/openings/black');
  const cta = page.getByTestId('gallery-cta');
  await expect(cta).toHaveAttribute('href', `#/learn/${o.id}`);
  await expect(cta).toHaveText(`Study the ${o.name} as Black →`, { useInnerText: true });

  await cta.click();
  await expect.poll(() => hashOf(page)).toBe(`#/learn/${o.id}`);
  await expect(page.locator('h1')).toHaveText(o.name);
  await expect(page.getByTestId('side-chip')).toHaveText('as Black');

  await page.goBack();
  await expect.poll(() => hashOf(page)).toBe('#/openings/black');
  await expect(galleryEl(page)).toBeVisible();
  await expect(page.getByTestId('gallery-side-black')).toHaveAttribute('aria-pressed', 'true');
  await expect(galleryEl(page)).toHaveAttribute('data-count', String(BLACK_LIST.length));
  await expectBlackScreen(page, o, 0, DEFAULT_BAND);

  await page.getByTestId('gallery-side-white').click();
  await expect.poll(() => hashOf(page)).toBe('#/openings');
  await expect(cta).toHaveAttribute('href', '#/learn/italian');
  await expect(cta).toHaveText('Study the Italian Game →', { useInnerText: true });
});

// black-openings ticket 02: the Sicilian Defense joins the Black gallery, with no first-move line (its trunk
// ends on your move).
test('black-openings: the Black gallery includes the Sicilian Defense; its screen has no gallery-first-move, and its CTA "Study the Sicilian Defense as Black →" links to #/learn/sicilian', async ({ page }) => {
  const index = BLACK_LIST.findIndex((o) => o.id === 'sicilian');
  expect(index, 'the Sicilian is an AVAILABLE Black opening with stats').toBeGreaterThanOrEqual(0);
  const o = BLACK_LIST[index];
  expect(statsOf('sicilian', DEFAULT_BAND).rootLearnerSan, 'data: no first move in the Sicilian stats').toBeUndefined();

  await page.goto('/#/openings/black');
  const gallery = galleryEl(page);
  await expect(gallery).toHaveAttribute('data-count', String(BLACK_LIST.length));
  for (let i = 1; i <= index; i++) {
    await page.keyboard.press('ArrowRight');
    await expect(gallery).toHaveAttribute('data-index', String(i));
  }
  await expect(page.getByTestId('gallery-title')).toHaveText('Sicilian Defense');
  await expect(stageEl(page)).toHaveAttribute('data-opening-id', 'sicilian');
  await expect(page.getByTestId('gallery-first-move')).toHaveCount(0);
  const cta = page.getByTestId('gallery-cta');
  await expect(cta).toHaveAttribute('href', '#/learn/sicilian');
  await expect(cta).toHaveText('Study the Sicilian Defense as Black →', { useInnerText: true });
  await expectBlackScreen(page, o, index, DEFAULT_BAND);
});

test('B4 switching sides keeps the level and resets to the first opening, both ways', async ({ page }) => {
  expect(LIST.length, 'needs ≥ 2 White openings').toBeGreaterThanOrEqual(2);
  const gallery = galleryEl(page);
  const stage = stageEl(page);
  await page.goto('/#/openings');
  await expect(stage).toBeVisible();

  // White, 1800+, second opening → Black: the first Black opening, still 1800+.
  await page.getByTestId('band-1800plus').click();
  await page.keyboard.press('ArrowRight');
  await expect(gallery).toHaveAttribute('data-index', '1');
  await expect(stage).toHaveAttribute('data-opening-id', LIST[1].id);
  await page.getByTestId('gallery-side-black').click();
  await expect.poll(() => hashOf(page)).toBe('#/openings/black');
  await expect(gallery).toHaveAttribute('data-index', '0');
  await expect(page.getByTestId('band-1800plus')).toHaveAttribute('aria-pressed', 'true');
  await expectBlackScreen(page, BLACK_LIST[0], 0, '1800plus');

  // A level change on the Black side carries back to White, which starts at its first opening again.
  await page.getByTestId('band-u1400').click();
  await expectBlackScreen(page, BLACK_LIST[0], 0, 'u1400');
  await page.getByTestId('gallery-side-white').click();
  await expect.poll(() => hashOf(page)).toBe('#/openings');
  await expect(gallery).toHaveAttribute('data-index', '0');
  await expect(gallery).toHaveAttribute('data-count', String(LIST.length));
  await expect(page.getByTestId('band-u1400')).toHaveAttribute('aria-pressed', 'true');
  await expect(stage).toHaveAttribute('data-band', 'u1400');
  await expectStats(page, LIST[0], 0, 'u1400');
  await expectReplies(page, LIST[0], 'u1400');
  await expect(page.getByTestId('gallery-first-move')).toHaveCount(0);
});

test('B5 the empty state is per side: no Black openings with stats → gallery-empty on Black only', async ({ page }) => {
  await serveStats(page, { italian: STATS.openings.italian });
  await page.goto('/#/openings/black');
  await expect(page.getByTestId('gallery-empty')).toBeVisible();
  await expect(stageEl(page)).toHaveCount(0);
  await expect(galleryEl(page)).toHaveAttribute('data-count', '0');
  await expect(page.getByTestId('gallery-side-black')).toHaveAttribute('aria-pressed', 'true');

  await page.getByTestId('gallery-side-white').click();
  await expect.poll(() => hashOf(page)).toBe('#/openings');
  await expect(page.getByTestId('gallery-empty')).toHaveCount(0);
  await expect(galleryEl(page)).toHaveAttribute('data-count', '1');
  await expect(stageEl(page)).toHaveAttribute('data-opening-id', 'italian');
});

test('B5 the empty state is per side: no White openings with stats → gallery-empty on White only', async ({ page }) => {
  await serveStats(page, { 'italian-black': STATS.openings['italian-black'] });
  await page.goto('/#/openings');
  await expect(page.getByTestId('gallery-empty')).toBeVisible();
  await expect(stageEl(page)).toHaveCount(0);
  await expect(galleryEl(page)).toHaveAttribute('data-count', '0');

  await page.getByTestId('gallery-side-black').click();
  await expect.poll(() => hashOf(page)).toBe('#/openings/black');
  await expect(page.getByTestId('gallery-empty')).toHaveCount(0);
  await expect(galleryEl(page)).toHaveAttribute('data-count', '1');
  await expect(stageEl(page)).toHaveAttribute('data-opening-id', 'italian-black');
  const italianBlack = OPENINGS.find((o) => o.id === 'italian-black')!;
  await expect(page.getByTestId('gallery-first-move')).toHaveText(firstMoveText(italianBlack, statsOf('italian-black', DEFAULT_BAND)));
});

// ---------------------------------------------------------------------------------------------
// black-side spec "3D stage" / "2D fallback" (ticket 08): a Black screen is seen from Black's side. The turn
// itself (board and branch group half a turn round, the camera and the light put; the cards behind the board,
// most played first left to right as seen; card boards drawn from your side) is pure geometry in
// src/gallery/stage/layout, unit-tested through the stage's own camera. Pixels are never asserted (§3): here
// the Black WebGL stage still plays to done, leaves a settled screenshot for the eye, the 2D fallback is
// flipped, and no WebGL context leaks across side toggles.
// ---------------------------------------------------------------------------------------------

test('B6 Black stage from Black\'s side: the WebGL stage reaches done with the band line played; settled screenshot gallery-black.png (checked by eye)', async ({ page }) => {
  const { stageTimeline } = await stageTimelineModule();
  const o = BLACK_LIST[0];
  const st = statsOf(o.id, DEFAULT_BAND);
  const line = bandLineOf(o, st);
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await openGalleryWithClock(page, '/#/openings/black');
  const stage = stageEl(page);
  await expect(stage.locator('canvas'), 'one WebGL canvas in the stage').toHaveCount(1);
  await expect(stage).not.toHaveAttribute('data-fallback', 'true');
  await expect(stage).toHaveAttribute('data-opening-id', o.id);
  await stageClock(page).to(stageTimeline(line.length, st.branches.length).doneAt + 50);
  await expect(stage).toHaveAttribute('data-phase', 'done');
  await expect(stage, 'the band line, ending on your move').toHaveAttribute('data-played', String(line.length));
  await expect(page.locator('.g-overlay-trunk')).toHaveText(formatLine(sanLine(line)));

  // §8.18: after done, runFor(1000) (rAF frames) before the screenshot. Look at it: Black's pieces at the
  // bottom, h1 far-left, the reply cards above the far edge (none over the board), most played on the left.
  await page.clock.runFor(1000);
  await expect(stage).toHaveAttribute('data-phase', 'done');
  await page.screenshot({ path: 'test-results/gallery-black.png' });
  await expect(replyEls(page)).toHaveText(expectedBlackReplies(o, st));
  expect(errors, 'no page errors on the Black stage').toEqual([]);
});

// e2e is typechecked without the DOM lib: the page-side mini-board probe sees the DOM through this shape.
interface MiniBoardCellEl {
  hasAttribute(name: string): boolean;
  getAttribute(name: string): string | null;
  innerHTML: string;
}

/** What the fallback board shows, cell by cell in reading order (top-left first). */
interface FallbackCell {
  light: boolean;
  tinted: boolean;
  piece: string; // the cell's piece markup; '' when empty
}

const fallbackCells = (page: Page): Promise<FallbackCell[]> =>
  stageEl(page)
    .locator('.mini-board')
    .evaluate((el) =>
      Array.from((el as unknown as { children: ArrayLike<MiniBoardCellEl> }).children).map((c) => ({
        light: (c.getAttribute('style') ?? '').includes('--square-light'),
        tinted: c.hasAttribute('data-last-move'),
        piece: c.innerHTML,
      })),
    );

/** The square in reading-order cell `i` of a board seen from Black: h1 top-left, a8 bottom-right. */
const blackViewSquare = (i: number): Square => `${'hgfedcba'[i % 8]}${Math.floor(i / 8) + 1}` as Square;

test('B7 Black WebGL fallback: the 2D board is flipped to Black\'s side (h1 at the top-left) and shows the band-line end with your last move tinted', async ({ page }) => {
  await page.addInitScript({ content: NO_WEBGL });
  const o = BLACK_LIST[0];
  const st = statsOf(o.id, DEFAULT_BAND);
  const line = bandLineOf(o, st);
  const first = line[line.length - 1];
  const end = new Chess();
  for (const uci of line) end.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

  await page.goto('/#/openings/black');
  const stage = stageEl(page);
  await expect(stage).toHaveAttribute('data-fallback', 'true');
  await expect(stage).toHaveAttribute('data-opening-id', o.id);
  await expect(stage, 'fallback is the final state at once').toHaveAttribute('data-phase', 'done');
  await expect(stage).toHaveAttribute('data-played', String(line.length));
  await expect(stage.locator('.mini-board'), 'one MiniBoard, of the band-line end').toHaveCount(1);
  await expectOverlays(page, { ...o, trunk: line }, DEFAULT_BAND, { fallback: true });

  const cells = await fallbackCells(page);
  expect(cells).toHaveLength(64);
  // h1 at the top-left: a light square holding White's rook, the same piece as on a1 (top-right); a8 bottom-right.
  expect(blackViewSquare(0)).toBe('h1');
  expect(blackViewSquare(7)).toBe('a1');
  expect(blackViewSquare(63)).toBe('a8');
  expect(end.get('h1'), 'data: h1 still holds White\'s rook at the band-line end').toEqual({ type: 'r', color: 'w' });
  expect(cells[0].light, 'the top-left square is light, like h1').toBe(true);
  expect(cells[0].piece, 'the top-left square holds a piece').not.toBe('');
  expect(cells[0].piece, 'top-left (h1) and top-right (a1): White\'s rooks').toBe(cells[7].piece);
  expect(cells[0].piece, 'top-left is not a8\'s Black rook (an unflipped board)').not.toBe(cells[63].piece);

  // Every cell is the band-line end seen from Black: square colour, occupancy, and one look per piece kind.
  const lookOf = new Map<string, string>();
  cells.forEach((cell, i) => {
    const sq = blackViewSquare(i);
    const fileIdx = sq.charCodeAt(0) - 97;
    const piece = end.get(sq);
    expect(cell.light, `${sq} (cell ${i}) square colour`).toBe((fileIdx + Number(sq[1])) % 2 === 0);
    expect(cell.piece !== '', `${sq} (cell ${i}) occupied`).toBe(piece !== undefined);
    if (!piece) return;
    const kind = piece.color + piece.type;
    const look = lookOf.get(kind);
    if (look === undefined) lookOf.set(kind, cell.piece);
    else expect(cell.piece, `${sq} (cell ${i}) looks like every other ${kind}`).toBe(look);
  });
  expect(new Set(lookOf.values()).size, 'different pieces look different').toBe(lookOf.size);

  // Your move ends the band line, tinted where Black sees its squares.
  const tinted = cells.flatMap((c, i) => (c.tinted ? [blackViewSquare(i)] : [])).sort();
  expect(tinted, `your move ${first} is tinted`).toEqual([first.slice(0, 2), first.slice(2, 4)].sort());
});

/** Counts WebGL contexts in the page: canvases that got one (`made`), and those whose context was lost since. */
const COUNT_CONTEXTS = `(() => {
  const seen = new WeakSet();
  const counts = (globalThis.__webgl = { made: 0, lost: 0 });
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const ctx = orig.call(this, type, ...rest);
    if (ctx && (type === 'webgl2' || type === 'webgl' || type === 'experimental-webgl') && !seen.has(this)) {
      seen.add(this);
      counts.made++;
      this.addEventListener('webglcontextlost', () => counts.lost++, { once: true });
    }
    return ctx;
  };
})();`;

const webglCounts = (page: Page): Promise<{ made: number; lost: number }> =>
  page.evaluate(() => (globalThis as unknown as { __webgl: { made: number; lost: number } }).__webgl);

test('B8 no WebGL context leak across side toggles: after 20 White ⇄ Black switches, one canvas and one live context, and no "Too many active WebGL contexts" warning', async ({ page }) => {
  test.setTimeout(90_000);
  expect(BLACK_LIST.length, 'needs a Black opening').toBeGreaterThan(0);
  const messages: string[] = [];
  const errors: string[] = [];
  page.on('console', (msg) => messages.push(msg.text()));
  page.on('pageerror', (err) => errors.push(err.message));
  await page.addInitScript({ content: COUNT_CONTEXTS });

  await page.goto('/#/openings');
  const stage = stageEl(page);
  await expect(stage).toHaveAttribute('data-opening-id', LIST[0].id);
  await expect(stage.locator('canvas')).toHaveCount(1);

  // Each switch remounts the screens (keyed by side), so the old stage is disposed and a new one made.
  for (let k = 0; k < 20; k++) {
    const side = k % 2 === 0 ? 'black' : 'white';
    await page.getByTestId(`gallery-side-${side}`).click();
    await expect.poll(() => hashOf(page), `switch ${k + 1}`).toBe(side === 'black' ? '#/openings/black' : '#/openings');
    await expect(stage, `switch ${k + 1}`).toHaveAttribute('data-opening-id', (side === 'black' ? BLACK_LIST : LIST)[0].id);
    await expect(stage.locator('canvas'), `switch ${k + 1}: the new stage's canvas`).toHaveCount(1);
  }
  await page.waitForTimeout(1000); // let any lost-context warning surface

  await expect(page.locator('canvas'), 'exactly one canvas in the DOM after 20 switches').toHaveCount(1);
  await expect(stage, 'still a live WebGL stage, not the fallback').not.toHaveAttribute('data-fallback', 'true');
  expect((await webglCounts(page)).made, 'a context per stage made (21 stages at least)').toBeGreaterThanOrEqual(21);
  await expect
    .poll(async () => {
      const { made, lost } = await webglCounts(page);
      return made - lost;
    }, 'every disposed stage lost its context: only the live stage still holds one')
    .toBe(1);
  expect(
    messages.filter((m) => m.includes('Too many active WebGL contexts')),
    'no "Too many active WebGL contexts" console message',
  ).toEqual([]);
  expect(errors, 'no page errors while switching').toEqual([]);
});

// ---------------------------------------------------------------------------------------------
// Gallery list rule and lazy route. The stats module is replaced with fabricated data at the network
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
  await expect(page.getByTestId('gallery-dot')).toHaveCount(2);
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
  await expect(page.locator('canvas')).toHaveCount(0);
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
  await expect(stageEl(page)).toBeVisible();
  await expect(page.getByTestId('loading')).toHaveCount(0);
});

// ---------------------------------------------------------------------------------------------
// Review regressions (kept from the openings-gallery review).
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

// Review fix: WebGL2 is there (the probe gets a context), but the renderer's own context request fails —
// e.g. a lost GPU or a context limit. That mount must fall back to 2D instead of reaching the ErrorBoundary.
const RENDERER_CONTEXT_FAILS = `(() => {
  const orig = HTMLCanvasElement.prototype.getContext;
  let webglCalls = 0;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    if (type === 'webgl2' || type === 'webgl' || type === 'experimental-webgl') {
      webglCalls += 1;
      if (webglCalls > 1) return null; // only the first request (the app's WebGL2 probe) succeeds
    }
    return orig.call(this, type, ...rest);
  };
})();`;

test('review: when the WebGL2 probe succeeds but the renderer gets no context, the stage falls back to 2D (no load-error)', async ({ page }) => {
  await page.addInitScript({ content: RENDERER_CONTEXT_FAILS });
  await page.goto('/#/openings');
  const stage = stageEl(page);
  const o = LIST[0];

  await expect(stage).toBeVisible();
  await expect(stage).toHaveAttribute('data-fallback', 'true');
  await expect(stage).toHaveAttribute('data-opening-id', o.id);
  await expect(stage).toHaveAttribute('data-phase', 'done');
  await expect(stage.locator('.mini-board'), 'a MiniBoard of the trunk end').toHaveCount(1);
  await expect(page.locator('canvas'), 'no WebGL canvas left behind').toHaveCount(0);
  await expect(page.getByTestId('load-error')).toHaveCount(0);
  await expectReplies(page, o, DEFAULT_BAND);
  await expect(page.getByTestId('gallery-replies')).toBeVisible();

  // The next opening falls back the same way; the gallery stays usable.
  await page.keyboard.press('ArrowRight');
  await expect(stage).toHaveAttribute('data-opening-id', LIST[1].id);
  await expect(stage).toHaveAttribute('data-fallback', 'true');
  await expect(page.getByTestId('load-error')).toHaveCount(0);
  await expect(page.getByTestId('gallery-title')).toHaveText(LIST[1].name);
});
