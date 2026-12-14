import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { yourMoveKeys } from '../src/tree/annotations';
import { bandLine } from '../src/tree/format';
import { oneTree } from '../src/tree/types';
import type { OpeningTree } from '../src/tree/types';
import { installFakeSupabase } from './fakes/account';
import { SCRIPTED_BOT_URL, installScriptedBot, plainBot } from './fakes/engine';

// ui-ux ticket 19 (ADR 0017): Practice on a phone. Up to 760px wide, Practice (and the bot game) has its own short
// header: the brand, the opening's name, an icon-only Explore/Practice toggle and the gear, in one row. The line's
// name opens a sheet with the chapters and Lines/Punish; the foot's actions sit in a bar pinned to the bottom; the
// board fills the width between the two. Wider windows, and Explore on a phone, keep the one header.

const TREE = JSON.parse(readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree;
const BAND = oneTree(TREE);
const WAIT = { timeout: 15_000 };

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

const header = (page: Page) => page.locator('header.app-header');
const status = (page: Page) => page.getByTestId('drill-status');

/** Practice on the Italian, seed 42, fresh; waits for the first "Your move". */
async function openPractice(page: Page, query = ''): Promise<void> {
  await installFakeSupabase(page);
  await page.goto(`/?seed=42${query}#/learn/italian?mode=practice`);
  await expect(status(page)).toHaveText('Your move', WAIT);
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (box === null) throw new Error(`${locator} has no box`);
  return box;
}

/** The UCI moves played so far, read back from drill-line's SAN `data-line`. */
async function movesPlayed(page: Page): Promise<string[]> {
  const chess = new Chess();
  const text = (await page.getByTestId('drill-line').getAttribute('data-line')) ?? '';
  for (const token of text.split(' ').filter(Boolean)) chess.move(token.replace(/^\d+(\.|…)/, ''));
  return chess.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''));
}

/** Your move after `moves` in the tree: the band line's, then the learner move of the node reached. */
function yourMoveAfter(moves: string[]): string {
  const line = bandLine(TREE, BAND);
  if (moves.length < line.length) return line[moves.length];
  const prefix = moves.slice(line.length).join('.');
  const node = Object.values(BAND.nodes).find((n) => n.learnerMove && n.id === `${prefix}.${n.learnerMove.uci}`);
  if (!node) throw new Error(`no move of yours after ${prefix}`);
  return node.learnerMove!.uci;
}

async function clickMove(page: Page, uci: string): Promise<void> {
  await page.locator(`[data-square="${uci.slice(0, 2)}"]`).click();
  await page.locator(`[data-square="${uci.slice(2, 4)}"]`).click();
}

/** Plays the line in hand to its end, cleanly, by clicks. */
async function playLine(page: Page): Promise<void> {
  for (let k = 0; k < 40; k++) {
    await expect(status(page)).toHaveText(/^(Your move|Line complete!|Session done.*)$/, WAIT);
    if ((await status(page).textContent()) !== 'Your move') return;
    const moves = await movesPlayed(page);
    await clickMove(page, yourMoveAfter(moves));
    await expect.poll(async () => (await movesPlayed(page)).length).toBeGreaterThan(moves.length);
  }
  throw new Error('the line never completed');
}

/** Whether the page scrolls sideways. */
const scrollsSideways = (page: Page) =>
  page.evaluate(() => {
    const g = globalThis as unknown as { innerWidth: number; document: { documentElement: { scrollWidth: number } } };
    return g.document.documentElement.scrollWidth > g.innerWidth;
  });

test('the short header: one row of the brand, the opening’s name, the icon-only Explore/Practice toggle and the gear; no links, no streak, no account chip; each control at least 44 × 44', async ({ page }) => {
  await openPractice(page);
  const head = header(page);
  await expect(head.getByTestId('brand-link')).toBeVisible();
  await expect(head.locator('h1')).toHaveText('Italian Game');
  for (const id of ['nav-openings', 'nav-progress', 'nav-games', 'account-chip', 'streak-chip', 'side-chip']) await expect(head.getByTestId(id), id).toHaveCount(0);

  const explore = head.getByTestId('mode-explore');
  const practice = head.getByTestId('mode-practice');
  await expect(explore).toHaveAccessibleName('Explore');
  await expect(practice).toHaveAccessibleName('Practice');
  await expect(explore).toHaveAttribute('aria-pressed', 'false');
  await expect(practice).toHaveAttribute('aria-pressed', 'true');
  await expect(explore, 'icon only').toHaveText('');
  await expect(practice, 'icon only').toHaveText('');

  // One row: every item's middle on one line, inside the screen, none over another.
  const items = [head.getByTestId('brand-link'), head.locator('h1'), explore, practice, head.getByTestId('settings-gear')];
  const boxes = await Promise.all(items.map(boxOf));
  const middle = boxes[0].y + boxes[0].height / 2;
  for (const [i, b] of boxes.entries()) {
    expect(Math.abs(b.y + b.height / 2 - middle), `item ${i} on the brand's row`).toBeLessThanOrEqual(2);
    expect(b.x, `item ${i} left`).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width, `item ${i} right`).toBeLessThanOrEqual(390);
  }
  for (let i = 1; i < boxes.length; i++) expect(boxes[i].x, `item ${i} after item ${i - 1}`).toBeGreaterThanOrEqual(boxes[i - 1].x + boxes[i - 1].width - 0.5);
  for (const [i, b] of boxes.entries()) if (i !== 1) expect(Math.min(b.width, b.height), `item ${i} is a 44px target`).toBeGreaterThanOrEqual(44);
  expect((await boxOf(head)).height, 'one row').toBeLessThanOrEqual(64);
  // The name is the opening switcher (ui-ux 17), a 44px-tall target.
  const name = head.getByTestId('opening-switch');
  expect((await boxOf(name)).height, 'the name is a 44px target').toBeGreaterThanOrEqual(44);

  // The icon toggle works: Explore, then back to Practice.
  await explore.click();
  await expect(page.locator('.study')).toBeVisible();
  // Explore on a phone keeps the one header: the links and the account chip are back.
  await expect(header(page).getByTestId('nav-openings')).toBeVisible();
  await expect(header(page).getByTestId('account-chip')).toBeVisible();
  await header(page).getByTestId('mode-practice').click();
  await expect(status(page)).toHaveText('Your move', WAIT);
  await expect(header(page).getByTestId('nav-openings')).toHaveCount(0);
});

const sheet = (page: Page) => page.getByTestId('session-sheet');

test('the line’s name opens the sheet: Lines/Punish and the chapters; the session controls are not in the header; picking Punish switches; Escape or a tap outside closes it', async ({ page }) => {
  await openPractice(page);
  // Under the name only the plan's dots: the chapter and the toggle are in the sheet.
  await expect(page.getByTestId('plan-dots')).toBeVisible();
  for (const id of ['chapter-toggle', 'practice-kind-lines', 'practice-kind-punish']) await expect(page.getByTestId(id), id).toHaveCount(0);
  const name = page.getByRole('button', { name: /Fried Liver Attack/ });
  await expect(name).toHaveAttribute('aria-haspopup', 'dialog');
  await expect(name).toHaveAttribute('aria-expanded', 'false');
  expect((await boxOf(name)).height, 'the name is a 44px target').toBeGreaterThanOrEqual(44);
  const dots = await boxOf(page.getByTestId('plan-dots'));
  expect(dots.y, 'the dots under the name').toBeGreaterThanOrEqual((await boxOf(name)).y + (await boxOf(name)).height - 1);

  // Open: a modal sheet from the bottom, with the toggle and the chapters, the current one marked.
  await name.tap();
  await expect(sheet(page)).toBeVisible();
  await expect(sheet(page)).toHaveRole('dialog');
  await expect(sheet(page)).toHaveAccessibleName('Session');
  await expect(name).toHaveAttribute('aria-expanded', 'true');
  const box = await boxOf(sheet(page));
  expect(box.y + box.height, 'from the bottom').toBeGreaterThanOrEqual(844 - 1);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await expect(sheet(page).getByTestId('practice-kind-lines')).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet(page).getByTestId('chapter-option').first()).toHaveAttribute('aria-current', 'true');
  for (const target of await sheet(page).getByRole('button').all()) expect((await boxOf(target)).height, `${await target.textContent()}: a 44px target`).toBeGreaterThanOrEqual(44);
  expect(await scrollsSideways(page)).toBe(false);

  // Escape closes it, focus back on the name.
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toHaveCount(0);
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute('aria-expanded', 'false');

  // A tap outside (on the board above it) closes it.
  await name.tap();
  await expect(sheet(page)).toBeVisible();
  await page.touchscreen.tap(195, 300);
  await expect(sheet(page)).toHaveCount(0);
  await expect(status(page), 'the tap outside played nothing').toHaveText('Your move');

  // Punish: a fresh session of punishes; the sheet closes.
  await name.tap();
  await sheet(page).getByTestId('practice-kind-punish').tap();
  await expect(sheet(page)).toHaveCount(0);
  await expect(status(page)).toHaveText(/Punish it|leaves the book/, WAIT);
  await page.getByTestId('practice-line-name').getByRole('button').tap();
  await expect(sheet(page).getByTestId('practice-kind-punish')).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet(page).getByTestId('chapter-option'), 'Punish has no chapters').toHaveCount(0);
});

test('the sheet open as the window grows past 760px: it goes, and Practice runs on (your move is answered); narrowing again does not reopen it', async ({ page }) => {
  await openPractice(page);
  await page.getByRole('button', { name: /Fried Liver Attack/ }).tap();
  await expect(sheet(page)).toBeVisible();
  await page.setViewportSize({ width: 1000, height: 844 });
  await expect(sheet(page)).toHaveCount(0);
  await expect(status(page)).toHaveText('Your move');
  await clickMove(page, yourMoveAfter([]));
  await expect.poll(async () => (await movesPlayed(page)).length, { message: 'the reply plays', ...WAIT }).toBe(2);
  await expect(status(page)).toHaveText('Your move', WAIT);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: /Fried Liver Attack/ })).toHaveAttribute('aria-expanded', 'false');
  await expect(sheet(page)).toHaveCount(0);
});

test('with no line to name (caught up), the sheet is still one tap away: the head names the lines', async ({ page }) => {
  // Every move of yours Known, none due before 2099: Practice stops at once, with no line in hand.
  const known = { state: 'known', clean: 3, due: '2099-01-01', last: Date.now() - 86_400_000 };
  const record = { version: 1, moves: Object.fromEntries(yourMoveKeys(TREE, BAND).map((k) => [k, known])), openingIndex: {}, days: {}, goal: 20 };
  await page.addInitScript((stored) => {
    (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem('chess-tree:progress', stored);
  }, JSON.stringify(record));
  await installFakeSupabase(page);
  await page.goto('/?seed=42#/learn/italian?mode=practice');
  await expect(status(page)).toHaveText('All caught up', WAIT);
  const name = page.getByTestId('practice-line-name').getByRole('button');
  await expect(name).toHaveText('Lines');
  await name.tap();
  await expect(sheet(page).getByTestId('practice-kind-lines')).toHaveAttribute('aria-pressed', 'true');
  await expect(bar(page).getByTestId('practice-review-anyway'), 'the stop’s action is in the bar').toBeVisible();
});

test('a chapter picked in the sheet starts its lines', async ({ page }) => {
  await openPractice(page);
  await page.getByTestId('practice-line-name').getByRole('button').tap();
  const option = sheet(page).getByTestId('chapter-option').nth(2);
  await expect(option).toContainText('Anti-Fried Liver Defense');
  await option.tap();
  await expect(sheet(page)).toHaveCount(0);
  await page.getByTestId('practice-line-name').getByRole('button').tap();
  await expect(sheet(page).getByTestId('chapter-option').nth(2)).toHaveAttribute('aria-current', 'true');
});

const bar = (page: Page) => page.locator('.practice-foot-actions');

/** The board, the foot's left slot and the bar: the board whole between the header and the bar, the left slot over the bar. */
async function fitsBetween(page: Page, height: number, left: string): Promise<void> {
  const head = await boxOf(header(page));
  const board = await boxOf(page.locator('.practice-board'));
  const foot = await boxOf(bar(page));
  expect(board.y, 'the board under the header').toBeGreaterThanOrEqual(head.y + head.height - 0.5);
  expect(board.y + board.height, 'the board above the bar').toBeLessThanOrEqual(foot.y + 0.5);
  expect(foot.y + foot.height, 'the bar at the bottom').toBeGreaterThanOrEqual(height - 0.5);
  expect(foot.y + foot.height).toBeLessThanOrEqual(height + 0.5);
  const slot = await boxOf(page.getByTestId(left));
  expect(slot.y, `${left} under the board`).toBeGreaterThanOrEqual(board.y + board.height - 0.5);
  expect(slot.y + slot.height, `${left} above the bar`).toBeLessThanOrEqual(foot.y + 0.5);
  expect(await page.evaluate(() => (globalThis as unknown as { scrollY: number }).scrollY), 'the page itself never scrolls').toBe(0);
  const shell = page.getByTestId('drill-line');
  expect(await shell.evaluate((el) => (el as unknown as { scrollTop: number }).scrollTop), 'nothing scrolled to see them').toBe(0);
  expect(await scrollsSideways(page)).toBe(false);
}

test('the bottom bar: Hint and Skip pinned to the bottom, then Review, Play on and Next after a line, each a 44px target; the board whole between the header and the bar; no sideways scroll', async ({ page }) => {
  await openPractice(page);
  for (const id of ['practice-hint', 'practice-skip']) {
    const button = bar(page).getByTestId(id);
    await expect(button).toBeVisible();
    expect((await boxOf(button)).height, `${id}: 44px tall`).toBeGreaterThanOrEqual(44);
    expect((await boxOf(button)).width, `${id}: 44px wide`).toBeGreaterThanOrEqual(44);
  }
  expect(await bar(page).evaluate((el) => (globalThis as unknown as { getComputedStyle(e: unknown): { position: string } }).getComputedStyle(el).position)).toBe('fixed');
  // The page may run under a phone's rounded corners and home bar; the bar pads itself by the safe area.
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/);
  await fitsBetween(page, 844, 'practice-cue');

  await playLine(page);
  for (const id of ['practice-review', 'practice-play-on', 'practice-next']) {
    const button = bar(page).getByTestId(id);
    await expect(button).toBeVisible();
    expect((await boxOf(button)).height, `${id}: 44px tall`).toBeGreaterThanOrEqual(44);
  }
  await fitsBetween(page, 844, 'practice-outcome');
});

/** The short header's items, left to right, none over another and each inside the screen. */
async function headerInOneRow(page: Page, width: number): Promise<void> {
  const head = header(page);
  const items = [head.getByTestId('brand-link'), head.locator('h1'), head.getByTestId('mode-explore'), head.getByTestId('mode-practice'), head.getByTestId('settings-gear')];
  const boxes = await Promise.all(items.map(boxOf));
  // The bar's middle, above its 1px border: the row sits in it whatever the wider header's rules at this width say.
  const bar = await boxOf(head);
  const middle = bar.y + (bar.height - 1) / 2;
  for (const [i, b] of boxes.entries()) {
    expect(b.x, `item ${i} left`).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width, `item ${i} right`).toBeLessThanOrEqual(width);
    if (i > 0) expect(b.x, `item ${i} after item ${i - 1}`).toBeGreaterThanOrEqual(boxes[i - 1].x + boxes[i - 1].width - 0.5);
    expect(Math.abs(b.y + b.height / 2 - middle), `item ${i} centred in the bar at ${width}px`).toBeLessThanOrEqual(1);
  }
}

for (const size of [
  { width: 390, height: 664 },
  { width: 360, height: 740 },
]) {
  test(`${size.width} × ${size.height}: the board, the cue and the bar fit with nothing over another`, async ({ page }) => {
    await page.setViewportSize(size);
    await openPractice(page);
    await headerInOneRow(page, size.width);
    await fitsBetween(page, size.height, 'practice-cue');
    // A slip's line (the tried move, the cue and what it costs) fits too.
    await clickMove(page, 'a2a3');
    await expect(page.getByTestId('practice-slip')).toBeVisible();
    await fitsBetween(page, size.height, 'practice-slip');
  });
}

test('the bot game on a phone: the same short header and bottom bar (Resign, Play this on Lichess, Leave game); the board whole between them, the licence above the bar', async ({ page }) => {
  await installFakeSupabase(page);
  await installScriptedBot(page, plainBot());
  await page.goto(`/?seed=42&engine=${SCRIPTED_BOT_URL}#/learn/italian?mode=practice`);
  await expect(status(page)).toHaveText('Your move', WAIT);
  await playLine(page);
  await bar(page).getByTestId('practice-play-on').tap();
  await expect(page.getByTestId('game-turn')).toHaveText('Your move', WAIT);

  await expect(header(page).locator('h1')).toHaveText('Italian Game');
  for (const id of ['nav-openings', 'account-chip', 'streak-chip']) await expect(header(page).getByTestId(id), id).toHaveCount(0);
  await expect(header(page).getByTestId('mode-practice')).toHaveAccessibleName('Practice');
  await expect(header(page).getByTestId('settings-gear')).toBeVisible();
  for (const id of ['game-resign', 'game-lichess', 'game-exit']) {
    const control = bar(page).getByTestId(id);
    await expect(control).toBeVisible();
    expect((await boxOf(control)).height, `${id}: 44px tall`).toBeGreaterThanOrEqual(44);
  }
  const head = await boxOf(header(page));
  const board = await boxOf(page.locator('.practice-board'));
  const foot = await boxOf(bar(page));
  expect(board.y).toBeGreaterThanOrEqual(head.y + head.height - 0.5);
  expect(board.y + board.height).toBeLessThanOrEqual(foot.y + 0.5);
  expect(foot.y + foot.height).toBeGreaterThanOrEqual(844 - 0.5);
  const licence = await boxOf(page.getByTestId('game-licence'));
  expect(licence.y + licence.height, 'the licence above the bar').toBeLessThanOrEqual(foot.y + 0.5);
  expect(await scrollsSideways(page)).toBe(false);

  // Leave game: back to the line's end, the short header still.
  await bar(page).getByTestId('game-exit').tap();
  await expect(page.getByTestId('practice-outcome')).toBeVisible();
  await expect(header(page).getByTestId('nav-openings')).toHaveCount(0);
});

test('740 × 800, the longest name with a streak: the short header is one row, the name cut short rather than pushing the controls off', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 800 });
  const today = new Date();
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  await page.addInitScript((day) => {
    (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem(
      'chess-tree:progress',
      JSON.stringify({ version: 1, moves: {}, openingIndex: {}, days: { [day]: { reviews: 20, goal: 20 } }, goal: 20 }),
    );
  }, iso);
  await installFakeSupabase(page);
  await page.goto('/?seed=42#/learn/scandinavian?mode=practice');
  await expect(header(page).locator('h1')).toHaveText('Scandinavian Defense');
  await expect(header(page).getByTestId('streak-chip')).toHaveCount(0);
  await headerInOneRow(page, 740);
  expect((await boxOf(header(page))).height).toBeLessThanOrEqual(64);
  await page.setViewportSize({ width: 360, height: 740 });
  await headerInOneRow(page, 360);
  const name = header(page).locator('.opening-switch-name');
  expect(await name.evaluate((el) => (el as unknown as { scrollWidth: number; clientWidth: number }).scrollWidth > (el as unknown as { clientWidth: number }).clientWidth), 'cut short at 360').toBe(true);
  expect(await name.evaluate((el) => (globalThis as unknown as { getComputedStyle(e: unknown): { textOverflow: string } }).getComputedStyle(el).textOverflow)).toBe('ellipsis');
  // The switcher's menu opens under the header, inside the gutters, and a pick keeps Practice.
  await header(page).getByTestId('opening-switch').click();
  const menu = page.getByTestId('opening-menu');
  await expect(menu).toBeVisible();
  const [m, h] = [await boxOf(menu), await boxOf(header(page))];
  expect(m.y, 'under the header').toBeGreaterThanOrEqual(h.y + h.height);
  expect(m.x).toBeGreaterThanOrEqual(8);
  expect(m.x + m.width).toBeLessThanOrEqual(360 - 8);
  expect(m.y + m.height).toBeLessThanOrEqual(740);
  expect(await scrollsSideways(page)).toBe(false);
  await menu.getByRole('menuitem', { name: /^Italian Game/ }).click();
  await expect(header(page).locator('h1')).toHaveText('Italian Game', WAIT);
  await expect(page).toHaveURL(/mode=practice/);
  await headerInOneRow(page, 360);
});

test('768 × 1024 (a tablet) keeps the layout above 760px: the one header, the chapter, dots and toggle under the name (which is no button), the foot’s actions under the board; no side panels', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await openPractice(page);
  for (const id of ['nav-openings', 'nav-progress', 'nav-games', 'account-chip', 'side-chip']) await expect(header(page).getByTestId(id), id).toBeVisible();
  await expect(header(page).getByTestId('mode-practice')).toHaveText('Practice');
  for (const id of ['chapter-toggle', 'plan-dots', 'practice-kind-lines']) await expect(page.getByTestId(id), id).toBeVisible();
  await expect(page.getByTestId('practice-line-name').getByRole('button'), 'the name is text').toHaveCount(0);
  await expect(page.getByTestId('practice-session')).toHaveCount(0);
  expect(await bar(page).evaluate((el) => (globalThis as unknown as { getComputedStyle(e: unknown): { position: string } }).getComputedStyle(el).position)).not.toBe('fixed');
  const board = await boxOf(page.locator('.practice-board'));
  const hint = await boxOf(page.getByTestId('practice-hint'));
  expect(hint.y, 'Hint under the board').toBeGreaterThanOrEqual(board.y + board.height);
  expect(hint.y + hint.height, 'and in view').toBeLessThanOrEqual(1024);
  expect(await scrollsSideways(page)).toBe(false);
});

/** axe on the page as it is: no serious or critical violation. */
async function axe(page: Page, what: string): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.impact} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`);
  expect(serious, what).toEqual([]);
}

// Reduced motion, as e2e/a11y.spec.ts runs: a cue or result still fading in reads as low contrast.
test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('axe passes on phone Practice: a move to play, the sheet open, a line’s end, the bot game', async ({ page }) => {
    test.setTimeout(90_000);
    await installScriptedBot(page, plainBot());
    await openPractice(page, `&engine=${SCRIPTED_BOT_URL}`);
    await axe(page, 'your move');
    await page.getByTestId('practice-line-name').getByRole('button').tap();
    await expect(sheet(page)).toBeVisible();
    await axe(page, 'the sheet open');
    await page.keyboard.press('Escape');
    await playLine(page);
    await expect(page.getByTestId('practice-outcome')).toBeVisible();
    await axe(page, 'a line’s end');
    await bar(page).getByTestId('practice-play-on').tap();
    await expect(page.getByTestId('game-turn')).toHaveText('Your move', WAIT);
    await axe(page, 'the bot game');
  });
});
