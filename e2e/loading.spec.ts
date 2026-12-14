import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page, Request } from '@playwright/test';
import { installFakeSupabase } from './fakes/account';

// ui-ux ticket 20: the entry chunk holds the landing; the study app (with React Flow), My Games, Profile and the
// Supabase library are their own chunks, loaded when a page needs them. The dev server serves each module and
// pre-bundled dependency as its own request, so the requests name what a page downloaded.

const STUDY_APP = /\/src\/App\.tsx(\?|$)/;
const REACT_FLOW = /@xyflow|xyflow_react/;
const SUPABASE = /@supabase|supabase_supabase-js/;

/** Every request the page makes from now on. */
function requests(page: Page): string[] {
  const urls: string[] = [];
  page.on('request', (r: Request) => urls.push(r.url()));
  return urls;
}

/** Holds back every request matching `pattern` until `release()`. */
async function hold(page: Page, pattern: RegExp): Promise<() => void> {
  let open!: () => void;
  const gate = new Promise<void>((resolve) => (open = resolve));
  await page.route(pattern, async (route) => {
    await gate;
    await route.continue();
  });
  return open;
}

test('#/ paints the landing without requesting the study app, React Flow or Supabase', async ({ page }) => {
  await installFakeSupabase(page);
  const urls = requests(page);
  // With accounts on, the Supabase chunk loads once the session is read: hold it back, and the hero still paints.
  const release = await hold(page, SUPABASE);
  await page.goto('/#/');
  await expect(page.getByTestId('landing-title')).toBeVisible();
  await expect(page.getByTestId('cta-start')).toBeVisible();
  expect(urls.filter((u) => SUPABASE.test(u)).length, 'the Supabase chunk is asked for (and held)').toBeGreaterThan(0);
  release();
  await page.waitForLoadState('networkidle');
  expect(urls.filter((u) => STUDY_APP.test(u)), 'the study app').toEqual([]);
  expect(urls.filter((u) => REACT_FLOW.test(u)), 'React Flow (its code and its CSS)').toEqual([]);
});

/** The box of `locator`, rounded to whole pixels. */
async function box(locator: ReturnType<Page['locator']>): Promise<{ x: number; y: number; width: number; height: number }> {
  const b = await locator.boundingBox();
  if (b === null) throw new Error('no box');
  return { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) };
}

test('#/learn/italian?mode=practice: the board-shaped shell holds while the study chunk is slow, then Practice lands on it', async ({ page }) => {
  const release = await hold(page, STUDY_APP);
  await page.goto('/#/learn/italian?mode=practice');
  const shell = page.getByTestId('loading');
  await expect(shell).toBeVisible();
  await expect(shell).toHaveAttribute('aria-busy', 'true');
  await expect(shell.locator('header.app-header')).toBeVisible();
  await expect(shell.getByTestId('nav-openings')).toHaveAttribute('aria-current', 'page');
  await expect(shell.locator('header.app-header')).toContainText('Italian Game');
  const block = shell.getByTestId('loading-board');
  await expect(block).toBeVisible();
  const held = await box(block);
  expect(held.width, 'the drill board at 1440×900').toBe(680);
  expect(held.height, 'a square').toBe(held.width);
  await page.waitForTimeout(1_000);
  await expect(shell, 'still up while the chunk is held').toBeVisible();

  release();
  await expect(page.getByTestId('drill-status')).toHaveText('Your move');
  await expect(shell).toHaveCount(0);
  expect(await box(page.locator('.practice-board .board-wrapper')), 'the board lands where the block was').toEqual(held);
});

test('#/learn/italian: Explore gets the same shell with the block where its board will be', async ({ page }) => {
  const release = await hold(page, STUDY_APP);
  await page.goto('/#/learn/italian');
  const shell = page.getByTestId('loading');
  await expect(shell).toBeVisible();
  const held = await box(shell.getByTestId('loading-board'));
  expect(held.height).toBe(held.width);
  release();
  await expect(page.getByTestId('tree-node').first()).toBeVisible();
  await expect(shell).toHaveCount(0);
  expect(await box(page.locator('.study .board-wrapper')), 'the board lands where the block was').toEqual(held);
});

test('390×844: the study shell fits the phone (no sideways scroll), its block as wide as Practice board, under Practice’s short header (ui-ux 19), where the board lands', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const release = await hold(page, STUDY_APP);
  await page.goto('/#/learn/italian?mode=practice');
  const shell = page.getByTestId('loading');
  await expect(shell).toBeVisible();
  const held = await box(shell.getByTestId('loading-board'));
  expect(held.height).toBe(held.width);
  expect(await page.evaluate(() => (globalThis as unknown as { document: { documentElement: { scrollWidth: number } } }).document.documentElement.scrollWidth)).toBe(390);
  await expect(shell.getByTestId('nav-openings'), 'the short header: no links').toHaveCount(0);
  const heldHead = await box(shell.locator('header.app-header'));
  release();
  await expect(page.getByTestId('drill-status')).toHaveText('Your move');
  const board = await box(page.locator('.practice-board .board-wrapper'));
  expect(board.width).toBe(held.width);
  expect(board.x).toBe(held.x);
  expect(Math.abs(board.y - held.y), 'the board lands where the block was').toBeLessThanOrEqual(1);
  expect(await box(page.locator('header.app-header')), 'the same header height').toEqual(heldHead);
});

for (const [width, height] of [
  [1000, 800],
  [820, 800],
  [1000, 1200],
]) {
  test(`${width}×${height}: Practice's shell holds the header's rows of controls too (no side panels), so the board lands where the block was (review pages-spec-3)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const release = await hold(page, STUDY_APP);
    await page.goto('/#/learn/italian?mode=practice');
    const shell = page.getByTestId('loading');
    await expect(shell).toBeVisible();
    const held = await box(shell.getByTestId('loading-board'));
    expect(held.height).toBe(held.width);
    release();
    await expect(page.getByTestId('drill-status')).toHaveText('Your move');
    // One line of name, as the Italian's first line has here.
    await expect(page.getByTestId('practice-line-name')).toBeVisible();
    expect((await page.getByTestId('practice-line-name').boundingBox())!.height).toBeLessThan(40);
    const board = await box(page.locator('.practice-board .board-wrapper'));
    expect(board.width).toBe(held.width);
    expect(board.x).toBe(held.x);
    expect(Math.abs(board.y - held.y), 'the board lands where the block was').toBeLessThanOrEqual(1);
  });
}

/** The running animation's name on `el` ('none' when there is none). */
const animationOf = (el: unknown) =>
  (globalThis as unknown as { getComputedStyle(e: unknown): { animationName: string } }).getComputedStyle(el).animationName;

test('the shell shimmers, and stands still under reduced motion', async ({ page }) => {
  const release = await hold(page, STUDY_APP);
  await page.goto('/#/learn/italian?mode=practice');
  const block = page.getByTestId('loading-board');
  await expect(block).toBeVisible();
  expect(await block.evaluate(animationOf)).not.toBe('none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await block.evaluate(animationOf)).toBe('none');
  release();
});

test('#/openings: while the gallery chunk is slow, a stage-and-stats shell under the header', async ({ page }) => {
  const release = await hold(page, /\/src\/gallery\/Gallery\.tsx(\?.*)?$/);
  await page.goto('/#/openings');
  const shell = page.getByTestId('loading');
  await expect(shell).toBeVisible();
  await expect(shell.getByTestId('nav-openings')).toHaveAttribute('aria-current', 'page');
  await expect(shell.getByTestId('loading-stage')).toBeVisible();
  await expect(shell.getByTestId('loading-stats')).toBeVisible();
  release();
  await expect(page.getByTestId('gallery')).toBeVisible({ timeout: 15_000 });
  await expect(shell).toHaveCount(0);
});

for (const { hash, module, ready, current } of [
  { hash: '#/games', module: /\/src\/components\/GamesPage\.tsx(\?.*)?$/, ready: 'games-page', current: 'nav-games' },
  { hash: '#/profile', module: /\/src\/components\/ProfilePage\.tsx(\?.*)?$/, ready: 'profile-page', current: 'account-chip' },
]) {
  test(`${hash} is its own chunk: the header (its section marked) while it loads, then the page`, async ({ page }) => {
    await installFakeSupabase(page);
    const release = await hold(page, module);
    await page.goto(`/${hash}`);
    const shell = page.getByTestId('loading');
    await expect(shell).toBeVisible();
    await expect(shell.getByTestId(current)).toHaveAttribute('aria-current', 'page');
    release();
    await expect(page.getByTestId(ready)).toBeVisible();
    await expect(shell).toHaveCount(0);
  });

  test(`${hash}: a chunk that doesn't arrive offers Retry`, async ({ page }) => {
    await installFakeSupabase(page);
    await page.route(module, (route) => route.abort());
    await page.goto(`/${hash}`);
    await expect(page.getByTestId('load-error')).toBeVisible();
    await expect(page.getByTestId('load-error')).toContainText("Couldn't load this page.");
    await expect(page.getByTestId('load-retry')).toBeVisible();
  });
}

for (const { hash, module } of [
  { hash: '#/learn/italian?mode=practice', module: STUDY_APP },
  { hash: '#/openings/black', module: /\/src\/gallery\/Gallery\.tsx(\?.*)?$/ },
]) {
  test(`axe: the loading shell of ${hash} has no serious or critical violation`, async ({ page }) => {
    const release = await hold(page, module);
    await page.goto(`/${hash}`);
    await expect(page.getByTestId('loading')).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
    expect(serious).toEqual([]);
    release();
  });
}

test('a failed My Games chunk does not stick: going on to Profile loads Profile', async ({ page }) => {
  await installFakeSupabase(page);
  await page.route(/\/src\/components\/GamesPage\.tsx(\?.*)?$/, (route) => route.abort());
  await page.goto('/#/games');
  await expect(page.getByTestId('load-error')).toBeVisible();
  await page.evaluate(() => ((globalThis as unknown as { location: { hash: string } }).location.hash = '#/profile'));
  await expect(page.getByTestId('profile-page')).toBeVisible();
  await expect(page.getByTestId('load-error')).toHaveCount(0);
});

test('the study route names its tab while it loads and when it fails, never the page before (review pages-correctness-2)', async ({ page }) => {
  await installFakeSupabase(page);
  await page.goto('/#/progress');
  await expect(page).toHaveTitle('Progress · chesster');
  const release = await hold(page, STUDY_APP);
  await page.evaluate(() => ((globalThis as unknown as { location: { hash: string } }).location.hash = '#/learn/italian?mode=practice'));
  await expect(page.getByTestId('loading')).toBeVisible();
  await expect(page).toHaveTitle('Italian Game · chesster');
  release();
  await expect(page.getByTestId('drill-status')).toHaveText('Your move');
  await expect(page).toHaveTitle('Italian Game · Practice · chesster'); // the study app refines it

  // A fresh load (a hash-only goto keeps the app, its study chunk already in), with the study chunk failing.
  await page.unrouteAll();
  await page.route(STUDY_APP, (route) => route.abort());
  await page.goto('about:blank');
  await page.goto('/#/games');
  await expect(page).toHaveTitle('My Games · chesster');
  await page.evaluate(() => ((globalThis as unknown as { location: { hash: string } }).location.hash = '#/learn/sicilian'));
  await expect(page.getByTestId('load-error')).toBeVisible();
  await expect(page).toHaveTitle('Sicilian Defense · chesster');
});
