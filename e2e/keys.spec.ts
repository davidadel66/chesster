import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { localDate } from '../src/progress/progress';
import { yourMoveKeys } from '../src/tree/annotations';
import { oneTree } from '../src/tree/types';
import type { MastersFile, OpeningTree } from '../src/tree/types';
import { installFakeSupabase } from './fakes/account';
import { SCRIPTED_BOT_URL, installScriptedBot, plainBot } from './fakes/engine';
import { status } from './practice';

// ui-ux ticket 17 (plan 4.3, 4.4): the opening switcher in the study header, the "?" sheet of the screen's keys,
// H (Hint), S (Skip), F (flip, Explore) and M (sound), all through one key filter (src/keys.ts): a key is the page's
// unless what has focus uses it (a field, a dialog or menu, a button or link for Space/Enter and, from the keyboard,
// the arrows, a piece focused from the keyboard).

const WAIT = { timeout: 15_000 };

const lineMoves = (page: Page) => page.getByTestId('line-move');
const current = (page: Page) => page.locator('[data-testid="line-move"][aria-current="step"]');

interface FocusProbe {
  document: { activeElement: { matches(selector: string): boolean } | null };
}

/**
 * Focuses `target` the way the keyboard does: a Tab first (the keyboard is then where the hands are), so the
 * focus that follows matches :focus-visible, as a Tab to it would.
 */
async function keyboardFocus(page: Page, target: Locator): Promise<void> {
  await page.keyboard.press('Tab');
  await target.focus();
  await expect(target).toBeFocused();
  expect(await page.evaluate(() => (globalThis as unknown as FocusProbe).document.activeElement?.matches(':focus-visible'))).toBe(true);
}

/** Nothing in focus, as after a click on the page: the keys are the window's. */
const blur = (page: Page) =>
  page.evaluate(() => ((globalThis as unknown as { document: { activeElement: { blur?: () => void } | null } }).document.activeElement?.blur?.()));

/** The square's place on the board, as a fraction of its width and height from the top left (0…7/8). */
async function placeOf(page: Page, square: string): Promise<{ col: number; row: number }> {
  const board = await page.locator('.board-wrapper').first().boundingBox();
  const sq = await page.locator(`[data-square="${square}"]`).first().boundingBox();
  if (!board || !sq) throw new Error(`no box for ${square}`);
  return { col: Math.round(((sq.x - board.x) / board.width) * 8), row: Math.round(((sq.y - board.y) / board.height) * 8) };
}

test.describe('Explore', () => {
  test.beforeEach(async ({ page }) => {
    await installFakeSupabase(page);
    await page.goto('/#/learn/italian');
    await expect(page.locator('.app-header h1')).toHaveText('Italian Game', WAIT);
    await expect(current(page)).toHaveCount(1);
  });

  test('→ steps forward with focus on the page, and does nothing while a reply button has keyboard focus', async ({ page }) => {
    await page.keyboard.press('Home');
    await expect(current(page)).toHaveCount(0);
    await page.keyboard.press('ArrowRight');
    await expect(lineMoves(page).first()).toHaveAttribute('aria-current', 'step');

    // A reply focused from the keyboard keeps the arrows: → doesn't step.
    const reply = page.getByTestId('reply-option').first();
    await keyboardFocus(page, reply);
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(200);
    await expect(lineMoves(page).first()).toHaveAttribute('aria-current', 'step');

    // Back on the page, → steps again.
    await blur(page);
    await page.keyboard.press('ArrowRight');
    await expect(lineMoves(page).nth(1)).toHaveAttribute('aria-current', 'step');
  });

  test('a step button clicked with the mouse leaves the arrows to the page', async ({ page }) => {
    await page.getByTestId('step-start').click();
    await page.getByTestId('step-next').click();
    await expect(lineMoves(page).first()).toHaveAttribute('aria-current', 'step');
    await expect(page.getByTestId('step-next')).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(lineMoves(page).nth(1)).toHaveAttribute('aria-current', 'step');
  });

  test('F flips the board (a1 to the top) and back; so does the flip button among the step icons', async ({ page }) => {
    expect(await placeOf(page, 'a1')).toEqual({ col: 0, row: 7 });
    await page.keyboard.press('f');
    await expect.poll(() => placeOf(page, 'a1')).toEqual({ col: 7, row: 0 });
    const flip = page.getByTestId('step-flip');
    await expect(flip).toHaveAttribute('aria-pressed', 'true');
    // The eval bar and the material rows follow the board: Black at the bottom.
    await expect(page.getByTestId('eval-bar')).toHaveAttribute('data-orientation', 'black');
    await page.keyboard.press('F');
    await expect.poll(() => placeOf(page, 'a1')).toEqual({ col: 0, row: 7 });
    await expect(flip).toHaveAttribute('aria-pressed', 'false');

    await flip.click();
    await expect.poll(() => placeOf(page, 'a1')).toEqual({ col: 7, row: 0 });
    // The flip stays while you move through the tree.
    await page.getByTestId('reply-option').first().click();
    await expect.poll(() => placeOf(page, 'a1')).toEqual({ col: 7, row: 0 });
    await flip.click();
    await expect.poll(() => placeOf(page, 'a1')).toEqual({ col: 0, row: 7 });
  });
});

const HINT_RING = /rgba\(29, 78, 216, 0\.85\) 0px 0px 0px 4px inset/; // inset 0 0 0 4px var(--hint-ring)
const squareFill = (page: Page, square: string) => page.locator(`[data-square="${square}"] > div`);
const hint = (page: Page) => page.getByTestId('practice-hint');
const lineNo = (page: Page) => page.getByTestId('practice-line-no');
const piece = (page: Page, square: string) => page.locator(`[data-square="${square}"] [aria-roledescription="draggable"]`);

test.describe('Practice', () => {
  test.beforeEach(async ({ page }) => {
    await installFakeSupabase(page);
    // A fresh record: the line starts on 1.e4, a New move (its cue free, the Hint's one rung the move).
    await page.goto('/?seed=42#/learn/italian?mode=practice');
    await expect(status(page)).toHaveText('Your move', WAIT);
    await expect(hint(page)).toHaveText('Hint move');
    await expect(lineNo(page)).toHaveText('Line 1');
  });

  test('H shows the move (the hint rung) and S skips the line; with a piece focused from the keyboard, neither does anything', async ({ page }) => {
    await keyboardFocus(page, piece(page, 'e2'));
    await page.keyboard.press('h');
    await page.keyboard.press('s');
    await page.waitForTimeout(300);
    await expect(squareFill(page, 'e4'), 'no ring: H was the piece’s').not.toHaveCSS('box-shadow', HINT_RING);
    await expect(hint(page)).toHaveText('Hint move');
    await expect(lineNo(page), 'not skipped: S was the piece’s').toHaveText('Line 1');

    await blur(page);
    await page.keyboard.press('h');
    await expect(squareFill(page, 'e2')).toHaveCSS('box-shadow', HINT_RING);
    await expect(squareFill(page, 'e4')).toHaveCSS('box-shadow', HINT_RING);
    await expect(hint(page), 'no rung left').toHaveCount(0);

    await page.keyboard.press('s');
    await expect(lineNo(page)).toHaveText('Line 2');
  });

  test('inside the open settings popover H, S and "?" wait (it is a dialog); M still turns the sound off there', async ({ page }) => {
    const gear = page.getByTestId('settings-gear');
    await keyboardFocus(page, gear);
    await page.keyboard.press('Enter');
    const pop = page.getByTestId('settings-pop');
    await expect(pop).toBeVisible();
    await expect(pop.getByRole('switch')).toBeFocused();
    await page.keyboard.press('h');
    await page.keyboard.press('Tab'); // the first board swatch
    await page.keyboard.press('s');
    await page.keyboard.press('?');
    await page.waitForTimeout(300);
    await expect(hint(page), 'H was the popover’s').toHaveText('Hint move');
    await expect(squareFill(page, 'e2')).not.toHaveCSS('box-shadow', HINT_RING);
    await expect(lineNo(page), 'S was the popover’s').toHaveText('Line 1');
    await expect(page.getByRole('dialog', { name: 'Shortcuts' }), '"?" was the popover’s').toBeHidden();
    await expect(pop).toBeVisible();

    // M is the gear's own key: it turns the sound off from inside its popover too.
    await expect(pop.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('m');
    await expect(pop.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByTestId('sound-said')).toHaveText('Sound off');

    // Escape closes only the popover, and the page's keys are back.
    await page.keyboard.press('Escape');
    await expect(pop).toHaveCount(0);
    await expect(gear).toBeFocused();
    await page.keyboard.press('h');
    await expect(squareFill(page, 'e2')).toHaveCSS('box-shadow', HINT_RING);
  });

  test('a piece picked with the mouse leaves H to the page (a click focuses the piece)', async ({ page }) => {
    await page.locator('[data-square="d2"]').click();
    await expect(piece(page, 'd2')).toBeFocused();
    await page.keyboard.press('H');
    await expect(squareFill(page, 'e4')).toHaveCSS('box-shadow', HINT_RING);
  });
});

const sheet = (page: Page) => page.getByRole('dialog', { name: 'Shortcuts' });
/** The sheet's rows as "keys: action", e.g. "F: Flip board". */
const sheetRows = (page: Page) =>
  sheet(page)
    .locator('.keys-row')
    .evaluateAll((rows) =>
      rows.map((row) => {
        const r = row as unknown as { querySelector(s: string): { textContent: string | null } | null; querySelectorAll(s: string): ArrayLike<{ textContent: string | null }> };
        const keys = Array.from(r.querySelectorAll('dt kbd, dt .keys-mouse')).map((k) => k.textContent ?? '');
        return `${keys.join(' ')}: ${r.querySelector('dd')?.textContent ?? ''}`;
      }),
    );

test.describe('the "?" sheet', () => {
  test('Explore: "?" lists only Explore\'s keys; Escape closes it and gives focus back', async ({ page }) => {
    await installFakeSupabase(page);
    await page.goto('/#/learn/italian');
    await expect(current(page)).toHaveCount(1, WAIT);
    const flip = page.getByTestId('step-flip');
    await keyboardFocus(page, flip);
    await page.keyboard.press('?');
    await expect(sheet(page)).toBeVisible();
    expect(await sheetRows(page)).toEqual([
      '← →: Back, forward',
      'Home End: First, last',
      'F: Flip board',
      'M: Sound on/off',
      'Right-click: Mark square',
      'Right-drag: Draw arrow',
      'Shift Alt: Red, blue',
    ]);
    // The keys under it wait: → doesn't step, F doesn't flip.
    await page.keyboard.press('Home');
    await page.keyboard.press('f');
    await expect(current(page)).toHaveCount(1);
    await expect(flip).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toBeHidden();
    await expect(flip).toBeFocused();
    // "?" opens and closes it.
    await page.keyboard.press('?');
    await expect(sheet(page)).toBeVisible();
    await page.keyboard.press('?');
    await expect(sheet(page)).toBeHidden();
    await expect(flip).toBeFocused();
  });

  test('Practice: its keys, not Explore\'s', async ({ page }) => {
    await installFakeSupabase(page);
    await page.goto('/?seed=42#/learn/italian?mode=practice');
    await expect(status(page)).toHaveText('Your move', WAIT);
    await page.keyboard.press('?');
    await expect(sheet(page)).toBeVisible();
    expect(await sheetRows(page)).toEqual([
      'Space Enter →: Skip replay',
      'Enter: Next line',
      '/: Type a move',
      'H: Show hint',
      'S: Skip line',
      'Esc: Close note',
      'M: Sound on/off',
      'Right-click: Mark square',
      'Right-drag: Draw arrow',
      'Shift Alt: Red, blue',
    ]);
    // H waits under the sheet.
    await page.keyboard.press('h');
    await expect(hint(page)).toHaveText('Hint move');
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toBeHidden();
    await expect(hint(page)).toHaveText('Hint move');
  });

  test('the bot game: /, M and the marks', async ({ page }) => {
    const tree = JSON.parse(readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree;
    const band = oneTree(tree);
    let leaf = band.nodes.root.children[0];
    while (band.nodes[leaf].children.length) leaf = band.nodes[leaf].children[0];
    await installFakeSupabase(page);
    await installScriptedBot(page, plainBot());
    await page.goto(`/?engine=${SCRIPTED_BOT_URL}#/learn/italian?node=${leaf}`);
    await page.getByTestId('play-on').click({ timeout: 15_000 });
    await expect(page.getByTestId('game-resign')).toBeVisible(WAIT);
    await blur(page);
    await page.keyboard.press('?');
    await expect(sheet(page)).toBeVisible();
    expect(await sheetRows(page)).toEqual(['/: Type a move', 'M: Sound on/off', 'Right-click: Mark square', 'Right-drag: Draw arrow', 'Shift Alt: Red, blue']);
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toBeHidden();
  });
});

const DAY = 86_400_000;
const treeOf = (id: string) => JSON.parse(readFileSync(new URL(`../src/data/${id}.tree.json`, import.meta.url), 'utf8')) as OpeningTree;

/**
 * A record with moves due: 3 in the Ruy Lopez and 2 in the Sicilian (none of them a move of another opening's),
 * both openings indexed, as Practice there would have left them.
 */
async function storeDue(page: Page): Promise<void> {
  const now = Date.now();
  const italian = new Set(yourMoveKeys(treeOf('italian'), oneTree(treeOf('italian'))));
  const moves: { [key: string]: unknown } = {};
  const openingIndex: { [id: string]: { moves: string[]; punishes: string[] } } = {};
  for (const [id, due] of [['ruy-lopez', 3], ['sicilian', 2]] as const) {
    const tree = treeOf(id);
    const keys = yourMoveKeys(tree, oneTree(tree));
    for (const k of keys.filter((k) => !italian.has(k) && !(k in moves)).slice(0, due))
      moves[k] = { state: 'learning', clean: 1, due: localDate(now), last: now - 2 * DAY };
    openingIndex[id] = { moves: keys, punishes: [] };
  }
  const record = JSON.stringify({ version: 1, moves, openingIndex, days: {}, goal: 20 });
  await page.addInitScript((value) => {
    const g = globalThis as unknown as { localStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void } };
    if (g.localStorage.getItem('chess-tree:progress') === null) g.localStorage.setItem('chess-tree:progress', value);
  }, record);
}

const studyH1 = (page: Page) => page.locator('.app-header h1');
const switcher = (page: Page) => studyH1(page).getByRole('button');
const menu = (page: Page) => page.getByRole('menu', { name: 'Openings' });
const item = (page: Page, name: string) => menu(page).getByRole('menuitem', { name: new RegExp(`^${name}(, \\d+ due)?$`) });
const currentHash = (page: Page) => page.evaluate(() => (globalThis as unknown as { location: { hash: string } }).location.hash);

test.describe('the opening switcher', () => {
  test.beforeEach(async ({ page }) => {
    await storeDue(page);
    await installFakeSupabase(page);
  });

  test('the h1 opens it: White and Black openings, each with its moves due, the current one marked', async ({ page }) => {
    await page.goto('/?seed=42#/learn/italian?mode=practice');
    await expect(status(page)).toHaveText('Your move', WAIT);
    // The h1 keeps the name as its text; it holds the menu button.
    await expect(studyH1(page)).toHaveText('Italian Game');
    await expect(switcher(page)).toHaveAttribute('aria-haspopup', 'menu');
    await expect(switcher(page)).toHaveAttribute('aria-expanded', 'false');
    await switcher(page).click();
    await expect(menu(page)).toBeVisible();
    await expect(switcher(page)).toHaveAttribute('aria-expanded', 'true');
    const group = (side: string) =>
      menu(page)
        .getByRole('group', { name: side })
        .getByRole('menuitem')
        .evaluateAll((items) =>
          items.map((i) => {
            const el = i as unknown as { textContent: string | null; getAttribute(n: string): string | null };
            return { name: el.getAttribute('aria-label') ?? el.textContent ?? '', text: (el.textContent ?? '').replace(/\s+/g, ' ').trim() };
          }),
        );
    const names = async (side: string) => (await group(side)).map((i) => i.name);
    expect(await names('White')).toEqual(['Italian Game', 'Ruy Lopez, 3 due', 'Scotch Game', 'London System', "Queen's Gambit"]);
    expect(await names('Black')).toEqual([
      "King's Pawn Game",
      'Sicilian Defense, 2 due',
      'French Defense',
      'Caro-Kann Defense',
      'Scandinavian Defense',
      "Queen's Pawn Game",
      'Dutch Defense',
    ]);
    // What shows: the name, and the count when there is one.
    expect((await group('White'))[1].text).toBe('Ruy Lopez3 due');
    await expect(item(page, 'Italian Game')).toHaveAttribute('aria-current', 'page');
    await expect(menu(page).locator('[aria-current]')).toHaveCount(1);
    // The current one only closes it.
    await item(page, 'Italian Game').click();
    await expect(menu(page)).toBeHidden();
    expect(await currentHash(page)).toBe('#/learn/italian?mode=practice');
    await expect(status(page)).toHaveText('Your move');
  });

  test('a pick from Practice opens that opening in Practice', async ({ page }) => {
    await page.goto('/?seed=42#/learn/italian?mode=practice');
    await expect(status(page)).toHaveText('Your move', WAIT);
    await switcher(page).click();
    await item(page, 'Ruy Lopez').click();
    await expect.poll(() => currentHash(page)).toBe('#/learn/ruy-lopez?mode=practice');
    await expect(studyH1(page)).toHaveText('Ruy Lopez', WAIT);
    await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'true');
    await expect(status(page)).toHaveText(/Your move|Replaying…|White replies…|Black replies…/, WAIT);
  });

  test('a pick from Explore opens that opening in Explore', async ({ page }) => {
    await page.goto('/#/learn/italian');
    await expect(current(page)).toHaveCount(1, WAIT);
    await switcher(page).click();
    await item(page, 'Dutch Defense').click();
    await expect.poll(() => currentHash(page)).toBe('#/learn/dutch');
    await expect(studyH1(page)).toHaveText('Dutch Defense', WAIT);
    await expect(page.getByTestId('mode-explore')).toHaveAttribute('aria-pressed', 'true');
  });

  test('keys: Enter opens it on the current opening, ↑/↓ move, Escape closes it and gives focus back to the h1, Enter picks', async ({ page }) => {
    await page.goto('/#/learn/italian');
    await expect(current(page)).toHaveCount(1, WAIT);
    await keyboardFocus(page, switcher(page));
    await page.keyboard.press('Enter');
    await expect(menu(page)).toBeVisible();
    await expect(item(page, 'Italian Game')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(item(page, 'Ruy Lopez')).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await expect(item(page, 'Dutch Defense'), '↑ from the first wraps to the last').toBeFocused();
    // Explore's keys wait while it's open: Home is the menu's.
    await page.keyboard.press('Home');
    await expect(item(page, 'Italian Game')).toBeFocused();
    await expect(current(page)).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(menu(page)).toBeHidden();
    await expect(switcher(page)).toBeFocused();

    // Space opens it too; a click outside closes it.
    await page.keyboard.press(' ');
    await expect(menu(page)).toBeVisible();
    await page.mouse.click(5, 400);
    await expect(menu(page)).toBeHidden();

    await switcher(page).focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(item(page, 'Scotch Game')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect.poll(() => currentHash(page)).toBe('#/learn/scotch');
    await expect(studyH1(page)).toHaveText('Scotch Game', WAIT);
  });

  test('fits a phone: the menu stays inside the window at 390px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?seed=42#/learn/scandinavian?mode=practice');
    await expect(status(page)).toHaveText('Your move', WAIT);
    await switcher(page).click();
    await expect(menu(page)).toBeVisible();
    const box = await menu(page).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    expect(box!.y + box!.height).toBeLessThanOrEqual(844);
    expect(await page.evaluate(() => (globalThis as unknown as { document: { documentElement: { scrollWidth: number } } }).document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});

/** One short Italian master game, served for the Italian's masters chunk (as masters.spec does). */
const MASTERS: MastersFile = {
  games: [
    {
      id: 'fixture-1',
      white: 'Kasparov, Garry',
      black: 'Karpov, Anatoly',
      year: 1985,
      result: '1-0',
      sans: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb6 d5'.split(' '),
    },
  ],
};

test('Masters: "?" lists S, Enter, M and the marks; S plays the master\'s move', async ({ page }) => {
  await page.route('**/src/data/italian.masters.json*', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: `export default ${JSON.stringify(MASTERS)}` }),
  );
  await installFakeSupabase(page);
  await page.goto('/?seed=42#/learn/italian?mode=practice');
  await expect(status(page)).toHaveText('Your move', WAIT);
  await page.getByTestId('practice-kind-masters').click();
  const guessStatus = page.getByTestId('guess-status');
  await expect(guessStatus).toHaveText('Your move', WAIT);
  await blur(page);
  await page.keyboard.press('?');
  expect(await sheetRows(page)).toEqual(['S: Skip move', 'Enter: Next game', 'M: Sound on/off', 'Right-click: Mark square', 'Right-drag: Draw arrow', 'Shift Alt: Red, blue']);
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toBeHidden();
  await blur(page);
  await page.keyboard.press('s');
  // The master's 4.c3 plays, and the opponent's 4…Nf6 after it.
  await expect(page.getByTestId('guess-line')).toHaveAttribute('data-line', /4\.c3 Nf6$/, WAIT);
});
