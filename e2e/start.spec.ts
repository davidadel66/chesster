import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { AVAILABLE, OPENINGS } from '../src/openings';
import { boxesIn } from './cardless';
import { installFakeSupabase } from './fakes/account';

// ui-ux ticket 18: the first run. A visitor with nothing practised presses "Start learning" (the landing's, or
// Progress's empty state) and gets #/start: "Play as", two boards (White, Black); then that side's openings as
// boards with their names; then straight into Practice on the one picked. Each step is its own hash, so Back
// goes back a step. No copy beyond titles, no boxes, and it fits a phone.

// e2e is typechecked without the DOM lib: the page-side probes see the DOM through these shapes.
interface ProbeGlobals {
  document: { documentElement: { scrollWidth: number; clientWidth: number }; title: string };
}

const PROGRESS_KEY = 'chess-tree:progress';
const hashOf = (page: Page) => page.evaluate(() => (globalThis as unknown as { location: { hash: string } }).location.hash);
const sideOpenings = (side: 'white' | 'black') => OPENINGS.filter((o) => o.learner === side && AVAILABLE.includes(o.id));

/** Stores `record` as the progress record before the app first loads. */
async function storeProgress(page: Page, record: unknown): Promise<void> {
  await page.addInitScript(
    ({ key, value }) => {
      const g = globalThis as unknown as { localStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void } };
      if (g.localStorage.getItem(key) === null) g.localStorage.setItem(key, value);
    },
    { key: PROGRESS_KEY, value: JSON.stringify(record) },
  );
}

const title = (page: Page) => page.getByTestId('start-page').locator('h1');
const sideLinks = (page: Page) => page.getByTestId('start-sides').getByRole('link');
const openingLinks = (page: Page) => page.getByTestId('start-opening');

/** Where the square is drawn: facing Black, h1 is top-left and a8 bottom-right. */
async function facesBlack(page: Page): Promise<boolean> {
  const [h1, a8] = await Promise.all([page.locator('[data-square="h1"]').boundingBox(), page.locator('[data-square="a8"]').boundingBox()]);
  return h1 !== null && a8 !== null && h1.x < a8.x && h1.y < a8.y;
}

const sidewaysOverflow = (page: Page) =>
  page.evaluate(() => {
    const d = (globalThis as unknown as ProbeGlobals).document.documentElement;
    return d.scrollWidth - d.clientWidth;
  });

test('a fresh visitor: "Start learning" asks the side, then shows the Black openings as boards with their names; the Sicilian opens Practice as Black; Back goes back a step at a time', async ({ page }) => {
  await installFakeSupabase(page);
  await page.goto('/#/');
  await expect(page.getByTestId('landing')).toBeVisible();
  for (const id of ['nav-start', 'cta-start']) {
    await expect(page.getByTestId(id), id).toHaveText('Start learning');
    await expect(page.getByTestId(id), id).toHaveAttribute('href', '#/start');
  }
  await page.getByTestId('cta-start').click();

  // Step 1: the title, then two boards titled White and Black (in that order), each a link to its openings.
  await expect.poll(() => hashOf(page)).toBe('#/start');
  await expect(title(page)).toHaveText('Play as');
  await expect.poll(() => page.title()).toBe('Start · chesster');
  await expect(sideLinks(page)).toHaveText(['White', 'Black']);
  await expect(sideLinks(page).nth(0)).toHaveAttribute('href', '#/start?side=white');
  await expect(sideLinks(page).nth(1)).toHaveAttribute('href', '#/start?side=black');
  for (const link of await sideLinks(page).all()) await expect(link.locator('.mini-board')).toHaveCount(1);
  // The start position from each side: White's top-left corner is a8 (a black rook), Black's is h1 (a white rook),
  // and Black's bottom-right corner is a8 again.
  const corner = (link: Locator, i: number) => link.locator('.mini-board > div').nth(i).innerHTML();
  const [whiteTop, blackTop, blackBottom] = await Promise.all([corner(sideLinks(page).nth(0), 0), corner(sideLinks(page).nth(1), 0), corner(sideLinks(page).nth(1), 63)]);
  expect(whiteTop, 'a piece in the corner').toContain('svg');
  expect(blackTop, "Black's board is turned round").not.toBe(whiteTop);
  expect(blackBottom, "a8 is at the bottom of Black's board").toBe(whiteTop);
  // No copy beyond the title and the two names; no skip button (the header's links are the way out).
  await expect(page.locator('main p')).toHaveCount(0);
  await expect(page.locator('main button')).toHaveCount(0);
  // The first run is in no section of the site.
  await expect(page.locator('header.app-header nav a[aria-current="page"]')).toHaveCount(0);

  // Step 2: Black's seven openings, each a board with its name, each into Practice.
  await sideLinks(page).nth(1).click();
  await expect.poll(() => hashOf(page)).toBe('#/start?side=black');
  await expect(title(page)).toHaveText('Black openings');
  const black = sideOpenings('black');
  expect(black, 'data: Black has seven openings').toHaveLength(7);
  await expect(openingLinks(page)).toHaveText(black.map((o) => o.name));
  for (const [i, o] of black.entries()) {
    const link = openingLinks(page).nth(i);
    await expect(link, o.id).toHaveAttribute('href', `#/learn/${o.id}?mode=practice`);
    await expect(link.locator('.mini-board'), o.id).toHaveCount(1);
  }
  await expect(page.locator('main p')).toHaveCount(0);
  await expect(page.locator('main button')).toHaveCount(0);

  // The Sicilian: Practice, as Black, on a board facing Black.
  await page.locator('[data-testid="start-opening"][data-opening="sicilian"]').click();
  await expect.poll(() => hashOf(page)).toBe('#/learn/sicilian?mode=practice');
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.app-header h1')).toContainText('Sicilian Defense');
  await expect(page.getByTestId('side-chip')).toHaveText('as Black');
  await expect(page.locator('[data-square="h1"]')).toBeVisible();
  expect(await facesBlack(page), 'the board faces Black').toBe(true);

  // Back: the Black openings, then the side step.
  await page.goBack();
  await expect.poll(() => hashOf(page)).toBe('#/start?side=black');
  await expect(title(page)).toHaveText('Black openings');
  await page.goBack();
  await expect.poll(() => hashOf(page)).toBe('#/start');
  await expect(title(page)).toHaveText('Play as');
});

test('White: the nav\'s "Start learning", then White shows its five openings; the Italian opens Practice as White', async ({ page }) => {
  await installFakeSupabase(page);
  await page.goto('/#/');
  await page.getByTestId('nav-start').click();
  await expect.poll(() => hashOf(page)).toBe('#/start');
  await sideLinks(page).nth(0).click();
  await expect.poll(() => hashOf(page)).toBe('#/start?side=white');
  await expect(title(page)).toHaveText('White openings');
  await expect(openingLinks(page)).toHaveText(sideOpenings('white').map((o) => o.name));
  await page.locator('[data-testid="start-opening"][data-opening="italian"]').click();
  await expect.poll(() => hashOf(page)).toBe('#/learn/italian?mode=practice');
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('side-chip')).toHaveText('as White');
  await expect(page.locator('[data-square="a1"]')).toBeVisible();
  expect(await facesBlack(page), 'the board faces White').toBe(false);
});

test("Progress's empty state: its one button opens the first run", async ({ page }) => {
  await installFakeSupabase(page);
  await page.goto('/#/progress');
  const button = page.getByTestId('progress-empty').getByTestId('progress-openings');
  await expect(button).toHaveText('Start learning');
  await expect(button).toHaveAttribute('href', '#/start');
  await button.click();
  await expect.poll(() => hashOf(page)).toBe('#/start');
  await expect(title(page)).toHaveText('Play as');
});

test('having opened Practice once counts as practised: no first run, "Start learning" keeps its target', async ({ page }) => {
  await installFakeSupabase(page);
  // Practice opened on the Sicilian (its index written), nothing played yet.
  await storeProgress(page, { version: 1, moves: {}, openingIndex: { sicilian: { moves: ['sic|1'], punishes: [] } }, days: {}, goal: 20 });
  await page.goto('/#/');
  for (const id of ['nav-start', 'cta-start']) {
    await expect(page.getByTestId(id), id).toHaveText('Start learning');
    await expect(page.getByTestId(id), id).not.toHaveAttribute('href', '#/start');
  }
  await page.goto('/#/progress');
  await expect(page.getByTestId('progress-empty')).toHaveCount(0);
});

test('no boxes: the boards are the only objects on either step (their one frame), the rest is type and spacing', async ({ page }) => {
  await installFakeSupabase(page);
  for (const hash of ['#/start', '#/start?side=black']) {
    await page.goto(`/${hash}`);
    await expect(page.getByTestId('start-page')).toBeVisible();
    expect(await boxesIn(page.locator('main'), { exempt: '.start-board' }), hash).toEqual([]);
    // Each board sits in the one board frame (the board radius and shadow) on the side step, the mini radius below it.
    const board = page.locator('main .start-board').first();
    expect(await board.evaluate((el) => (globalThis as unknown as { getComputedStyle(e: unknown): { boxShadow: string } }).getComputedStyle(el).boxShadow), hash).not.toBe('none');
  }
});

test('390×844: both steps fit with no sideways scroll, the sides side by side and the openings in two columns; axe passes on both', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installFakeSupabase(page);

  await page.goto('/#/start');
  await expect(title(page)).toHaveText('Play as');
  expect(await sidewaysOverflow(page), 'the side step').toBeLessThanOrEqual(0);
  const [white, black] = await Promise.all([sideLinks(page).nth(0).boundingBox(), sideLinks(page).nth(1).boundingBox()]);
  expect(white && black && Math.abs(white.y - black.y) < 1 && white.x < black.x, 'White and Black side by side').toBe(true);
  for (const link of await sideLinks(page).all()) await expect(link, 'each side whole on screen').toBeInViewport({ ratio: 1 });
  const axeSide = await new AxeBuilder({ page }).analyze();
  expect(axeSide.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id), 'axe, side step').toEqual([]);

  await page.goto('/#/start?side=black');
  await expect(title(page)).toHaveText('Black openings');
  expect(await sidewaysOverflow(page), 'the opening step').toBeLessThanOrEqual(0);
  const xs = new Set<number>();
  for (const link of await openingLinks(page).all()) {
    const b = await link.boundingBox();
    expect(b, 'a box').not.toBeNull();
    expect(b!.x, 'inside the screen').toBeGreaterThanOrEqual(0);
    expect(b!.x + b!.width, 'inside the screen').toBeLessThanOrEqual(390);
    xs.add(Math.round(b!.x));
  }
  expect(xs.size, 'two columns').toBe(2);
  const axeOpenings = await new AxeBuilder({ page }).analyze();
  expect(axeOpenings.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id), 'axe, opening step').toEqual([]);
});
