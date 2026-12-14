import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { installFakeSupabase } from './fakes/account';

// ui-ux ticket 24 (plan 8.2, 8.3, 8.7): type a move after "/" (Practice and the bot game), an "Analyse" link to
// Lichess's analysis board (Explore, after a line, after a game), and your own marks: a right-click rings a square,
// a right-drag draws an arrow, both in Lichess's colours by the key held, cleared by the next position.

const WAIT = { timeout: 15_000 };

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
  });
});
