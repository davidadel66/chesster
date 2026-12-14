import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { oneTree } from '../src/tree/types';
import type { OpeningTree } from '../src/tree/types';
import { installFakeSupabase } from './fakes/account';
import { SCRIPTED_BOT_URL, installScriptedBot, plainBot } from './fakes/engine';
import { linePlayed, openPractice, status, yourMoveAfter } from './practice';

// ui-ux ticket 24 (plan 8.2, 8.3, 8.7): type a move after "/" (Practice and the bot game), an "Analyse" link to
// Lichess's analysis board (Explore, after a line, after a game), and your own marks: a right-click rings a square,
// a right-drag draws an arrow, both in Lichess's colours by the key held, cleared by the next position.

const WAIT = { timeout: 15_000 };

const treeOf = (id: string) => JSON.parse(readFileSync(new URL(`../src/data/${id}.tree.json`, import.meta.url), 'utf8')) as OpeningTree;
/** A bot game (scripted bot) from the end of the Italian's first leaf in Explore; waits for your move. */
async function openBotGame(page: Page): Promise<void> {
  const band = oneTree(treeOf('italian'));
  let leaf = band.nodes[band.rootId].children[0];
  while (band.nodes[leaf].children.length) leaf = band.nodes[leaf].children[0];
  await installFakeSupabase(page);
  await installScriptedBot(page, plainBot());
  await page.goto(`/?engine=${SCRIPTED_BOT_URL}#/learn/italian?node=${leaf}`);
  await page.getByTestId('play-on').click(WAIT);
  await expect(page.getByTestId('game-resign')).toBeVisible(WAIT);
}


/** Plays the line in hand, cleanly by clicks, until it is complete; before each move, `asked` looks at the page. */
async function playLineToEnd(page: Page, asked: () => Promise<void> = async () => {}): Promise<void> {
  const tree = treeOf('italian');
  const band = oneTree(tree);
  for (let guard = 0; guard < 40; guard++) {
    await expect(status(page)).toHaveText(/^\s*(Your move|Line complete!|Session done.*)\s*$/, WAIT);
    if ((await status(page).textContent())?.trim() !== 'Your move') return;
    await asked();
    const { moves } = await linePlayed(page);
    const uci = yourMoveAfter(tree, band, moves);
    await page.locator(`.practice-board [data-square="${uci.slice(0, 2)}"]`).click();
    await page.locator(`.practice-board [data-square="${uci.slice(2, 4)}"]`).click();
    await expect.poll(async () => (await linePlayed(page)).moves.length).toBeGreaterThan(moves.length);
  }
  throw new Error('the line never completed');
}

/** react-chessboard's inner square div (the one `squareStyles` styles): its images. */
const squareImage = (board: Locator, square: string) =>
  board.locator(`[data-square="${square}"] > div`).evaluate((el) => (el as unknown as { style: { backgroundImage: string } }).style.backgroundImage);

/** A token's value as the page computes it. */
const token = (page: Page, name: string) =>
  page.evaluate((t) => {
    const g = globalThis as unknown as { getComputedStyle(el: unknown): { getPropertyValue(p: string): string }; document: { documentElement: unknown } };
    return g.getComputedStyle(g.document.documentElement).getPropertyValue(t).trim();
  }, name);

/** A right-button drag from one square to another, with `modifier` held if given. */
async function rightDrag(page: Page, board: Locator, from: string, to: string, modifier?: 'Shift' | 'Alt'): Promise<void> {
  const a = (await board.locator(`[data-square="${from}"]`).boundingBox())!;
  const b = (await board.locator(`[data-square="${to}"]`).boundingBox())!;
  if (modifier) await page.keyboard.down(modifier);
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 5 });
  await page.mouse.up({ button: 'right' });
  if (modifier) await page.keyboard.up(modifier);
}

test.describe('your marks', () => {
  test('Explore: a right-click rings e4 and another takes the ring off; Shift + right-drag draws a red arrow; the next step clears the rings', async ({ page }) => {
    await installFakeSupabase(page);
    await page.goto('/#/learn/italian');
    const board = page.locator('.study .board-wrapper');
    await expect(board.locator('[data-square="e4"]')).toBeVisible(WAIT);

    await board.locator('[data-square="e4"]').click({ button: 'right' });
    await expect.poll(() => squareImage(board, 'e4')).toContain('var(--mark-green)');
    await board.locator('[data-square="e4"]').click({ button: 'right' });
    await expect.poll(() => squareImage(board, 'e4')).not.toContain('--mark-');

    // Alt rings in blue; the ring stays beside the last move's tint (3.Bc4: c4).
    await page.keyboard.down('Alt');
    await board.locator('[data-square="c4"]').click({ button: 'right' });
    await page.keyboard.up('Alt');
    await expect.poll(() => squareImage(board, 'c4')).toContain('var(--mark-blue)');
    await expect(board.locator('[data-square="c4"] > div')).toHaveCSS('background-color', /rgba\(155, 199, 0, 0\.42\)/);

    // Shift + right-drag: an arrow in the red token's colour.
    const red = await token(page, '--mark-red');
    expect(red).not.toBe('');
    await rightDrag(page, board, 'd2', 'd4', 'Shift');
    await expect(board.locator(`svg path[stroke="${red}"]`)).toHaveCount(1);
    // A plain right-drag is green; the right-drag left no ring where it started.
    await rightDrag(page, board, 'b1', 'c3');
    await expect(board.locator(`svg path[stroke="${await token(page, '--mark-green')}"]`)).toHaveCount(1);
    expect(await squareImage(board, 'b1')).not.toContain('--mark-');

    // The next step clears the ring and the arrows.
    await page.getByTestId('step-prev').click();
    await expect.poll(() => squareImage(board, 'c4')).not.toContain('--mark-');
    await expect(board.locator(`svg path[stroke="${red}"]`)).toHaveCount(0);
    // Back on the position they were drawn on, neither comes back: the marks went with the position.
    await page.getByTestId('step-next').click();
    await expect(board.locator('[data-square="c4"] > div')).toHaveCSS('background-color', /rgba\(155, 199, 0, 0\.42\)/);
    expect(await squareImage(board, 'c4')).not.toContain('--mark-');
    await expect(board.locator(`svg path[stroke="${red}"]`)).toHaveCount(0);
  });
});

/** The FEN after the Italian's trunk (1.e4 e5 2.Nf3 Nc6 3.Bc4): the root position Explore opens on. */
function italianRoot(): string {
  const tree = JSON.parse(readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree;
  const chess = new Chess();
  for (const uci of tree.trunk) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return chess.fen();
}

test.describe('Analyse on Lichess', () => {
  test('Explore: a link among the step icons to the board\'s position on Lichess\'s analysis board, in a new tab', async ({ page }) => {
    await installFakeSupabase(page);
    await page.goto('/#/learn/italian');
    const link = page.getByRole('link', { name: 'Analyse on Lichess' });
    await expect(link).toBeVisible(WAIT);
    const root = italianRoot();
    await expect(link).toHaveAttribute('href', `https://lichess.org/analysis/${root.replaceAll(' ', '_')}?color=white`);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(await link.evaluate((a) => (a as unknown as { closest(s: string): unknown }).closest('.step-buttons') !== null)).toBe(true);
    // It follows the board: a step back is the position before 3.Bc4.
    await page.getByTestId('step-prev').click();
    await expect(link).toHaveAttribute('href', /^https:\/\/lichess\.org\/analysis\/r1bqkbnr\/pppp1ppp\/2n5\/4p3\/4P3\/5N2\/PPPP1PPP\/RNBQKB1R_w_KQkq_-_2_3\?color=white$/);
  });

  test('Practice: none while a move is asked; after a line, a quiet "Analyse" on its final position', async ({ page }) => {
    await openPractice(page);
    const analyse = page.getByRole('link', { name: 'Analyse' });
    await playLineToEnd(page, async () => {
      await expect(analyse).toHaveCount(0);
    });
    await expect(page.getByTestId('practice-next')).toBeVisible();
    const { fen } = await linePlayed(page);
    await expect(analyse).toHaveAttribute('href', `https://lichess.org/analysis/${fen.replaceAll(' ', '_')}?color=white`);
    await expect(analyse).toHaveAttribute('target', '_blank');
    await expect(analyse).toHaveAttribute('rel', 'noopener noreferrer');
    // In the foot, between Play on and Next.
    const actions = await page.locator('#practice-actions > *').allTextContents();
    expect(actions.map((t) => t.replace('↵', '').trim())).toEqual(['Why', 'Review', 'Play on', 'Analyse', 'Next']);
  });

  test('the bot game: none while it is on; after it, "Analyse" on its last position beside "Play this on Lichess"', async ({ page }) => {
    await openBotGame(page);
    const analyse = page.getByRole('link', { name: 'Analyse', exact: true });
    await expect(page.getByTestId('game-lichess')).toBeVisible();
    await expect(analyse).toHaveCount(0);
    await page.getByTestId('game-resign').click();
    await expect(page.getByTestId('game-status')).toHaveText('You resigned', WAIT);
    const { fen } = await linePlayed(page, 'game-line');
    await expect(analyse).toHaveAttribute('href', `https://lichess.org/analysis/${fen.replaceAll(' ', '_')}?color=white`);
    await expect(analyse).toHaveAttribute('target', '_blank');
    const actions = await page.locator('#practice-actions > *').allTextContents();
    expect(actions.map((t) => t.trim())).toEqual(['Play this on Lichess', 'Analyse', 'Back']);
  });
});

const HINT_RING = /rgba\(29, 78, 216, 0\.85\) 0px 0px 0px 4px inset/; // inset 0 0 0 4px var(--hint-ring)
const typed = (page: Page) => page.getByRole('textbox', { name: 'Type a move' });

/** Nothing in focus, as after a click on the page: the keys are the window's. */
const blur = (page: Page) =>
  page.evaluate(() => ((globalThis as unknown as { document: { activeElement: { blur?: () => void } | null } }).document.activeElement?.blur?.()));

test.describe('type a move', () => {
  test('Practice, a New move: "/" opens the field; an illegal entry keeps it open, Escape closes it, a wrong move is a wrong try, the taught one is played', async ({ page }) => {
    await openPractice(page);
    await expect(typed(page)).toHaveCount(0);
    await blur(page);
    await page.keyboard.press('/');
    await expect(typed(page)).toBeFocused();
    await expect(typed(page)).toHaveAttribute('placeholder', 'e.g. Nf3');
    await expect(typed(page), 'the "/" that opened it is not typed').toHaveValue('');

    // "/" inside the field is a character: nothing opens again.
    await page.keyboard.press('/');
    await expect(typed(page)).toHaveCount(1);
    await expect(typed(page)).toHaveValue('/');

    // An illegal entry, then an ambiguous-free illegal one: the field stays, marked, nothing played.
    await typed(page).fill('Nf9');
    await page.keyboard.press('Enter');
    await expect(typed(page)).toBeFocused();
    await expect(typed(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByTestId('slip-move')).toHaveCount(0);
    // A screen reader hears why, from a hidden status the field points to.
    const said = page.getByTestId('typed-move-said');
    await expect(said).toHaveText('Not a legal move');
    await expect(said).toHaveAttribute('role', 'status');
    await expect(typed(page)).toHaveAttribute('aria-describedby', (await said.getAttribute('id'))!);
    await page.keyboard.press('Enter'); // the same text again: said again
    await expect(said).toHaveText('Not a legal move');
    await page.keyboard.type('x');
    await expect(typed(page), 'typing again clears the mark').not.toHaveAttribute('aria-invalid', 'true');
    await expect(said, 'and what was said').toHaveText('');
    await typed(page).fill('');
    await page.keyboard.press('Enter');
    await expect(said).toHaveText('Type a move');

    // Escape closes it; the line is where it was.
    await page.keyboard.press('Escape');
    await expect(typed(page)).toHaveCount(0);
    expect((await linePlayed(page)).moves).toEqual([]);

    // A wrong legal move typed is a wrong try, as if dropped: struck, "not quite", and the New move's ladder
    // shows the move (its two squares ringed). The field closes so the slip shows.
    await page.keyboard.press('/');
    await page.keyboard.type('h4');
    await page.keyboard.press('Enter');
    await expect(typed(page)).toHaveCount(0);
    await expect(page.getByTestId('slip-move')).toHaveText('h4');
    await expect(page.getByTestId('practice-slip')).toContainText('not quite');
    await expect(status(page)).toHaveText('Not quite');
    await expect(page.locator('.practice-board [data-square="e4"] > div')).toHaveCSS('box-shadow', HINT_RING);

    // The taught move typed is played (a slip now: it took a wrong try first).
    await page.keyboard.press('/');
    await page.keyboard.type('e4');
    await page.keyboard.press('Enter');
    await expect(typed(page)).toHaveCount(0);
    await expect.poll(async () => (await linePlayed(page)).moves[0]).toBe('e2e4');
    await expect(page.getByTestId('drill-move').first()).toHaveAttribute('data-slip', 'true');
    await expect(status(page)).toHaveText('Your move', WAIT);
  });

  test('Practice: "/" does nothing while the opponent replies', async ({ page }) => {
    await openPractice(page);
    await page.locator('.practice-board [data-square="e2"]').click();
    await page.locator('.practice-board [data-square="e4"]').click();
    await blur(page);
    await page.keyboard.press('/');
    await expect(typed(page)).toHaveCount(0);
    await expect(status(page)).toHaveText('Your move', WAIT);
    await page.keyboard.press('/');
    await page.keyboard.type('nf3');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await linePlayed(page)).moves.slice(0, 3)).toEqual(['e2e4', 'e7e5', 'g1f3']);
  });

  test('the bot game below 1100px: with the field open the engine’s licence stays on screen', async ({ page }) => {
    for (const size of [{ width: 1000, height: 800 }, { width: 1024, height: 768 }, { width: 820, height: 900 }]) {
      await page.setViewportSize(size);
      if (size.width === 1000) await openBotGame(page);
      await expect(page.getByTestId('game-turn')).toHaveText('Your move', WAIT);
      await blur(page);
      await page.keyboard.press('/');
      await expect(typed(page)).toBeFocused();
      const licence = await page.getByTestId('game-licence').boundingBox();
      expect(licence!.y + licence!.height, `${size.width}×${size.height}: the licence in view`).toBeLessThanOrEqual(size.height);
      await expect(page.getByTestId('game-strip'), 'the moves keep their row beside the field').toBeVisible();
      await page.keyboard.press('Escape');
      await expect(typed(page)).toHaveCount(0);
    }
  });

  test('the bot game: "/" and a typed move plays it, as a drop does', async ({ page }) => {
    await openBotGame(page);
    await expect(page.getByTestId('game-turn')).toHaveText('Your move', WAIT); // the bot has answered the book's end
    const before = (await linePlayed(page, 'game-line')).moves.length;
    await blur(page);
    await page.keyboard.press('/');
    await expect(typed(page)).toBeFocused();
    await page.keyboard.type('a3');
    await page.keyboard.press('Enter');
    await expect(typed(page)).toHaveCount(0);
    await expect.poll(async () => (await linePlayed(page, 'game-line')).moves[before]).toBe('a2a3');
  });
});
