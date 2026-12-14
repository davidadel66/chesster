import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { AVAILABLE, OPENINGS } from '../src/openings';
import { installFakeSupabase } from './fakes/account';

// ui-ux ticket 06: the landing holds at phone, tablet and laptop widths (no sideways scroll, the hero's title, button
// and board in view on a phone), its openings strip shows either side by a White / Black switch, its copy makes no
// promise of levels (ADR 0008), and it has no cards: §01 is the page's one tinted band, the boards stand alone, the
// openings are boards with their labels, the eyebrow is text.

// e2e is typechecked without the DOM lib: the page-side probes see the DOM through these shapes.
interface ProbeEl {
  getBoundingClientRect(): { x: number; width: number };
}
interface ProbeGlobals {
  document: { documentElement: { scrollWidth: number; clientWidth: number } };
  getComputedStyle(el: unknown): { getPropertyValue(p: string): string };
  innerWidth: number;
  scrollTo(x: number, y: number): void;
}

const SURFACE_2 = 'rgb(244, 241, 236)'; // --surface-2 #f4f1ec

// Layout, not motion: every section shows its end state at once, so nothing moves while it is measured.
test.use({ reducedMotion: 'reduce' });

const section = (page: Page, name: string) => page.locator(`[data-testid="landing-section"][data-section="${name}"]`);

/** Opens the landing and scrolls to its footer, so the lazy story chunk is in and every section revealed. */
async function openToFooter(page: Page): Promise<void> {
  await installFakeSupabase(page);
  await page.goto('/#/');
  await expect(page.getByTestId('landing')).toBeVisible();
  await page.mouse.wheel(0, 20_000);
  await expect(page.getByTestId('cta-openings')).toBeVisible({ timeout: 15_000 });
  for (const s of await page.getByTestId('landing-section').all()) await s.scrollIntoViewIfNeeded();
  await page.locator('.landing-footer').scrollIntoViewIfNeeded();
  await expect(page.getByTestId('landing-tree-card').first()).toBeVisible();
}

const sidewaysOverflow = (page: Page) =>
  page.evaluate(() => {
    const d = (globalThis as unknown as ProbeGlobals).document.documentElement;
    return d.scrollWidth - d.clientWidth;
  });

/** A computed style of the element. */
const css = (loc: Locator, prop: string) =>
  loc.evaluate((el, p) => (globalThis as unknown as ProbeGlobals).getComputedStyle(el).getPropertyValue(p), prop);

const sideOpenings = (side: 'white' | 'black') => OPENINGS.filter((o) => o.learner === side && AVAILABLE.includes(o.id));

for (const size of [
  { width: 390, height: 844 },
  { width: 760, height: 900 },
  { width: 1100, height: 800 },
]) {
  test(`${size.width}×${size.height}: no sideways scroll anywhere on the landing, down to the footer`, async ({ page }) => {
    await page.setViewportSize(size);
    await openToFooter(page);
    expect(await sidewaysOverflow(page), 'sideways overflow').toBeLessThanOrEqual(0);
    // The Black strip has seven boards: it fits, or scrolls inside itself, never the page.
    await page.getByTestId('landing-side-black').click();
    await expect(page.getByTestId('opening-card')).toHaveCount(sideOpenings('black').length);
    expect(await sidewaysOverflow(page), 'sideways overflow with the Black strip').toBeLessThanOrEqual(0);
  });
}

test('390×844: the hero title, "Start learning" and the hero board are in view at the top', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installFakeSupabase(page);
  await page.goto('/#/');
  await expect(page.getByTestId('landing-title')).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId('cta-start')).toBeInViewport({ ratio: 1 });
  await expect(section(page, 'hero').locator('.hero-board')).toBeInViewport({ ratio: 0.9 });
});

test('390×844: the §01 tree is laid out for the phone and fits the width, its labels at 11px or more', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openToFooter(page);
  const tree = page.getByTestId('landing-tree');
  await expect(tree).toHaveAttribute('data-geometry', 'narrow');
  const box = await tree.boundingBox();
  expect(box!.x, 'tree left').toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width, 'tree right').toBeLessThanOrEqual(390);
  const smallest = await tree.evaluate((root) => {
    const r = root as unknown as { querySelectorAll(s: string): ArrayLike<{ getBoundingClientRect(): { height: number }; offsetHeight: number }> };
    const g = globalThis as unknown as ProbeGlobals;
    let min = Infinity;
    for (const el of Array.from(r.querySelectorAll('.lt-reply, .lt-card-label, .lt-card-reply, .lt-trunk'))) {
      const scale = el.getBoundingClientRect().height / el.offsetHeight;
      min = Math.min(min, parseFloat(g.getComputedStyle(el).getPropertyValue('font-size')) * scale);
    }
    return min;
  });
  expect(smallest, 'the smallest label on screen, px').toBeGreaterThanOrEqual(11);
});

test("the strip: White's openings by default, Black's after the switch; each opens its study; See all goes to that side", async ({ page }) => {
  await openToFooter(page);
  const white = sideOpenings('white');
  const black = sideOpenings('black');
  expect([white.length, black.length], 'data: five White, seven Black').toEqual([5, 7]);

  const toggle = page.getByTestId('landing-side');
  await expect(toggle.getByRole('button')).toHaveText(['White', 'Black']);
  await expect(page.getByTestId('landing-side-white')).toHaveAttribute('aria-pressed', 'true');
  const cards = page.getByTestId('opening-card');
  await expect(cards).toHaveCount(5);
  for (const [i, o] of white.entries()) await expect(cards.nth(i), o.id).toHaveAttribute('href', `#/learn/${o.id}`);
  await expect(page.getByTestId('cta-openings')).toHaveAttribute('href', '#/openings');

  await page.getByTestId('landing-side-black').click();
  await expect(page.getByTestId('landing-side-black')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('landing-side-white')).toHaveAttribute('aria-pressed', 'false');
  await expect(cards).toHaveCount(7);
  for (const [i, o] of black.entries()) {
    await expect(cards.nth(i), o.id).toHaveAttribute('href', `#/learn/${o.id}`);
    await expect(cards.nth(i), o.id).toContainText(o.name);
  }
  await expect(page.getByTestId('cta-openings')).toHaveAttribute('href', '#/openings/black');
  await page.getByTestId('cta-openings').click();
  await expect(page).toHaveURL(/#\/openings\/black$/);
  await expect(page.getByTestId('gallery-side-black')).toHaveAttribute('aria-pressed', 'true', { timeout: 30_000 });

  // The switch's buttons are buttons, not links: the landing's one button-styled link is still "Start learning".
  await page.goBack();
  await expect(page.getByTestId('landing')).toBeVisible();
  await expect(page.locator('.landing a.btn-primary, .landing a.btn-secondary')).toHaveText(['Start learning', 'Start learning']);
});

test('the copy promises no levels: nothing "at your rating"', async ({ page }) => {
  await openToFooter(page);
  await expect(section(page, 'branches')).toContainText('Built from millions of real games');
  await expect(page.getByTestId('landing')).not.toContainText(/at your rating/i);
});

test('1440: no cards. §01 is one tinted band edge to edge; no tree card, opening or board mat has a border or shadow; the eyebrow is text', async ({ page }) => {
  await openToFooter(page);

  // §01: --surface-2 from the window's left edge to its right, with no border or radius.
  const band = section(page, 'branches');
  expect(await css(band, 'background-color'), '§01 background').toBe(SURFACE_2);
  const edges = await band.evaluate((el) => {
    const r = (el as unknown as ProbeEl).getBoundingClientRect();
    return { left: r.x, right: r.x + r.width, window: (globalThis as unknown as ProbeGlobals).innerWidth };
  });
  expect(edges.left, '§01 starts at the left edge').toBe(0);
  expect(edges.right, '§01 ends at the right edge').toBe(edges.window);
  for (const prop of ['border-top-width', 'border-bottom-width', 'border-top-left-radius']) expect(await css(band, prop), `§01 ${prop}`).toBe('0px');
  // The tree sits on the band itself: no inset panel around it.
  for (const prop of ['border-top-width', 'border-left-width']) expect(await css(page.locator('.tree-showcase'), prop), `.tree-showcase ${prop}`).toBe('0px');
  expect(await css(page.locator('.tree-showcase'), 'background-color'), '.tree-showcase background').toBe('rgba(0, 0, 0, 0)');

  // Each part draws no box: no border, no shadow, no fill.
  const boxless = page.locator('.opening-card, .lt-card, .lt-root, .lt-reply, .board-card, .engine-board, .practice-demo');
  expect(await boxless.count(), 'the parts are on the page').toBeGreaterThan(10);
  for (const part of await boxless.all()) {
    const name = await part.getAttribute('class');
    for (const side of ['top', 'right', 'bottom', 'left']) expect(await css(part, `border-${side}-width`), `${name} border-${side}`).toBe('0px');
    expect(await css(part, 'box-shadow'), `${name} box-shadow`).toBe('none');
    expect(await css(part, 'background-color'), `${name} background`).toBe('rgba(0, 0, 0, 0)');
  }
  await expect(page.locator('.board-card'), 'no white mats').toHaveCount(0);
  await expect(page.locator('.hero-chip'), 'the hero caption is not a floating card').toHaveCount(0);

  // The boards keep the one board frame.
  const frame = page.locator('.engine-board .board-wrapper');
  expect(await css(frame, 'box-shadow'), 'the §02 board keeps its frame').not.toBe('none');
  expect(await css(page.locator('.practice-demo .animated-board'), 'box-shadow'), 'the §03 board keeps its frame').not.toBe('none');

  // §02's note is text under a hairline.
  const note = section(page, 'engine').getByTestId('move-note');
  expect(await css(note, 'box-shadow'), 'note shadow').toBe('none');
  expect(await css(note, 'border-left-width'), 'note left border').toBe('0px');
  expect(await css(note, 'border-top-width'), 'note hairline').toBe('1px');

  // The hero's eyebrow: the landing's accent eyebrow text, no pill.
  await page.evaluate(() => (globalThis as unknown as ProbeGlobals).scrollTo(0, 0));
  const eyebrow = section(page, 'hero').getByText('Both sides · real games · engine-checked', { exact: true });
  await expect(eyebrow).toBeVisible();
  expect(await css(eyebrow, 'background-color'), 'eyebrow background').toBe('rgba(0, 0, 0, 0)');
  expect(await css(eyebrow, 'border-top-width'), 'eyebrow border').toBe('0px');
  expect(await css(eyebrow, 'text-transform'), 'eyebrow case').toBe('uppercase');
  expect(await css(eyebrow, 'font-size'), 'eyebrow size').toBe('11px');
});
