import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { MastersFile } from '../src/tree/types';
import { installFakeSupabase } from './fakes/account';

// ui-ux ticket 25 (ADR 0019): Practice's third kind, Masters: a master game in the opening, replayed on Practice's
// shell, where you guess your side's moves. The opponent's moves play themselves; a correct guess plays and gets a
// ✓; a wrong one is struck through, the master's move shown and played; the end reads "n of m guessed". Nothing is
// recorded. The games are a small fixture served for the Italian's masters chunk.

const WAIT = { timeout: 15_000 };
const PROGRESS_KEY = 'chess-tree:progress';

/** Two short Italian games (the app plays any length; the committed files hold games of 25 moves and more). */
const FIXTURE: MastersFile = {
  games: [
    {
      id: 'fixture-1',
      white: 'Kasparov, Garry',
      black: 'Karpov, Anatoly',
      year: 1985,
      result: '1-0',
      // 3…Bc5 4.c3 Nf6 5.d4 exd4 6.cxd4 Bb6 7.d5: your moves to guess are 4.c3, 5.d4, 6.cxd4 and 7.d5
      sans: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb6 d5'.split(' '),
    },
    {
      id: 'fixture-2',
      white: 'Carlsen, Magnus',
      black: 'Nakamura, Hikaru',
      year: 2025,
      result: '1/2-1/2',
      sans: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 h6 O-O'.split(' '),
    },
  ],
};

/** Serves `file` as the Italian's masters chunk (Vite serves a JSON import as a module); `served` once it was. */
async function serveMasters(page: Page, file: MastersFile): Promise<{ served: Promise<void> }> {
  let served!: () => void;
  const done = new Promise<void>((resolve) => (served = resolve));
  await page.route('**/src/data/italian.masters.json*', async (route) => {
    await route.fulfill({ contentType: 'text/javascript', body: `export default ${JSON.stringify(file)}` });
    served();
  });
  return { served: done };
}

async function openPractice(page: Page, opening = 'italian'): Promise<void> {
  await installFakeSupabase(page);
  await page.goto(`/?seed=42#/learn/${opening}?mode=practice`);
  await expect(page.getByTestId('drill-status')).toHaveText('Your move', WAIT);
}

const guessStatus = (page: Page) => page.getByTestId('guess-status');
const guessLine = (page: Page) => page.getByTestId('guess-line');

/** The moves on the board, from the shell's SAN `data-line`. */
async function movesPlayed(page: Page): Promise<string[]> {
  const chess = new Chess();
  const text = (await guessLine(page).getAttribute('data-line')) ?? '';
  for (const token of text.split(' ').filter(Boolean)) chess.move(token.replace(/^\d+(\.|…)/, ''));
  return chess.history();
}

async function clickMove(page: Page, uci: string): Promise<void> {
  await page.locator(`[data-square="${uci.slice(0, 2)}"]`).click();
  await page.locator(`[data-square="${uci.slice(2, 4)}"]`).click();
}

const storedProgress = (page: Page) => page.evaluate((key) => localStorage.getItem(key), PROGRESS_KEY);

test('Masters: the opponent plays, a correct guess plays with a ✓, a wrong one is struck and the master’s move played; the end reads "n of m guessed"; nothing is recorded', async ({ page }) => {
  await serveMasters(page, FIXTURE);
  await openPractice(page);
  const kinds = page.getByTestId('practice-session').getByRole('group', { name: 'What to practise' }).getByRole('button');
  await expect(kinds).toHaveText(['Lines', 'Punish', 'Masters']);
  const before = await storedProgress(page);

  await page.getByTestId('practice-kind-masters').click();
  await expect(page.getByTestId('guess-title')).toHaveText('Kasparov – Karpov · 1985', WAIT);
  // The session panel lists the games, the one in hand current.
  const rows = page.getByTestId('guess-game');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toHaveAccessibleName('Kasparov – Karpov 1985 · 1–0');
  await expect(rows.nth(0)).toHaveAttribute('aria-current', 'true');
  await expect(rows.nth(1)).toHaveAccessibleName('Carlsen – Nakamura 2025 · ½–½');

  // It opens at the trunk's end and the opponent's move plays itself: 3…Bc5.
  await expect(guessStatus(page)).toHaveText('Your move', WAIT);
  expect(await movesPlayed(page)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']);
  await expect(page.getByTestId('guess-heard')).toHaveText('Black played 3…Bc5.');

  // A correct guess (4.c3) plays, gets its ✓ in the game's rows, and the opponent replies (4…Nf6).
  await clickMove(page, 'c2c3');
  await expect(page.locator('[data-testid="drill-move"][data-guessed]')).toHaveText([/^c3✓/]);
  await expect.poll(() => movesPlayed(page), WAIT).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6']);

  // A wrong legal guess (5.d3, the master played 5.d4): struck through, "not quite", the master's move shown, then played.
  await expect(guessStatus(page)).toHaveText('Your move', WAIT);
  await clickMove(page, 'd2d3');
  await expect(page.getByTestId('guess-slip')).toContainText('not quite');
  await expect(page.getByTestId('guess-tried')).toHaveText('d3');
  await expect(page.getByTestId('guess-arrow')).toHaveAttribute('data-to', 'd4');
  await expect.poll(() => movesPlayed(page), WAIT).toContain('d4');
  await expect(page.locator('[data-testid="drill-move"][data-slip]')).toHaveText([/^d4/]);
  await expect(page.getByTestId('guess-arrow')).toHaveCount(0);

  // Skip plays the master's move (6.cxd4); then the last guess right (7.d5) ends the game: 2 of 4 guessed.
  await expect(guessStatus(page)).toHaveText('Your move', WAIT);
  await page.getByTestId('guess-skip').click();
  await expect(guessStatus(page)).toHaveText('Your move', WAIT);
  await clickMove(page, 'd4d5');
  await expect(page.getByTestId('guess-outcome')).toHaveText('2 of 4 guessed', WAIT);
  await expect(page.getByTestId('guess-outcome')).toHaveAttribute('data-tone', 'neutral');
  await expect(guessStatus(page)).toHaveText('2 of 4 guessed');

  // Nothing was recorded: no review, no tally, no index.
  expect(await storedProgress(page)).toBe(before);

  // Next game (Enter) opens the second game.
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('guess-title')).toHaveText('Carlsen – Nakamura · 2025', WAIT);
  await expect(rows.nth(1)).toHaveAttribute('aria-current', 'true');
  expect(await storedProgress(page)).toBe(before);
});

test('Masters agrees with Lines (decisions #17): the move Lines teaches is also good, in a neutral tone, then the master’s move plays; it counts as guessed', async ({ page }) => {
  await serveMasters(page, FIXTURE);
  await openPractice(page);
  await page.getByTestId('practice-kind-masters').click();
  await page.getByTestId('guess-game').nth(1).click();
  await expect(page.getByTestId('guess-title')).toHaveText('Carlsen – Nakamura · 2025', WAIT);

  // After 3…Nf6 Lines teaches 4.Ng5; Carlsen played 4.d3.
  await expect(guessStatus(page)).toHaveText('Your move', WAIT);
  await clickMove(page, 'f3g5');
  await expect(guessStatus(page)).toHaveText('Also good');
  const slip = page.getByTestId('guess-slip');
  await expect(slip).toHaveText('Ng5 is also good · the game plays another');
  await expect(slip.locator('s'), 'not struck through').toHaveCount(0);
  await expect(page.locator('[data-square="g5"] > div'), 'no red flash').not.toHaveAttribute('style', /--wrong/);
  await expect(page.getByTestId('guess-arrow')).toHaveAttribute('data-to', 'd3');
  await expect.poll(() => movesPlayed(page), WAIT).toContain('d3');
  await expect(page.locator('[data-testid="drill-move"][data-guessed]')).toHaveText([/^d3✓/]);
  await expect(page.locator('[data-testid="drill-move"][data-slip]')).toHaveCount(0);

  // 5.O-O guessed: the game ends, 2 of 2 guessed, all in the success tone.
  await expect(guessStatus(page)).toHaveText('Your move', WAIT);
  await clickMove(page, 'e1g1');
  await expect(page.getByTestId('guess-outcome')).toHaveText('2 of 2 guessed', WAIT);
  await expect(page.getByTestId('guess-outcome')).toHaveAttribute('data-tone', 'success');
});

test('Masters: Review opens Explore at the last position of the tree the game reached', async ({ page }) => {
  await serveMasters(page, FIXTURE);
  await openPractice(page);
  await page.getByTestId('practice-kind-masters').click();
  for (const uci of ['c2c3', 'd2d4', 'c3d4', 'd4d5']) {
    await expect(guessStatus(page)).toHaveText('Your move', WAIT);
    await clickMove(page, uci);
  }
  await expect(page.getByTestId('guess-outcome')).toHaveText('4 of 4 guessed', WAIT);
  await expect(page.getByTestId('guess-outcome')).toHaveAttribute('data-tone', 'success');
  await page.getByTestId('guess-review').click();
  await expect(page.getByTestId('mode-explore')).toHaveAttribute('aria-pressed', 'true');
  // 6…Bb6 is in the tree, but its 7.e5, not the game's 7.d5: the node of 6.cxd4 is the last reached.
  await expect(page.getByTestId('rf__node-f8c5.c2c3.g8f6.d2d4.e5d4.c3d4')).toHaveClass(/is-selected/);
});

test('Masters’ board is Practice’s (ui-ux 12): a picked piece of yours shows a dot on each square it can go to, none on the opponent’s move; “Skip to controls” lands on Skip', async ({ page }) => {
  await serveMasters(page, FIXTURE);
  await openPractice(page);
  await page.getByTestId('practice-kind-masters').click();
  await expect(guessStatus(page)).toHaveText('Your move', WAIT);
  const dots = () =>
    page.locator('.practice-board [data-square]').evaluateAll((squares) =>
      squares
        .filter((sq) => ((sq.lastElementChild as unknown as { style: { backgroundImage: string } } | null)?.style.backgroundImage ?? '').includes('var(--dest-dot)'))
        .map((sq) => sq.getAttribute('data-square'))
        .sort(),
    );
  // After 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5: the d-pawn can go to d3 and d4; the c-pawn only to c3 (the bishop is on c4).
  await page.locator('.practice-board [data-square="d2"]').click();
  await expect.poll(dots).toEqual(['d3', 'd4']);
  await page.locator('.practice-board [data-square="c2"]').click();
  await expect.poll(dots).toEqual(['c3']);
  await page.locator('.practice-board [data-square="c3"]').click();
  await expect(guessStatus(page)).toHaveText('Black replies…');
  expect(await dots()).toEqual([]);

  await expect(guessStatus(page)).toHaveText('Your move', WAIT);
  await page.getByRole('link', { name: 'Skip to controls' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('guess-skip')).toBeFocused();
});

test('Masters: a game picked from the list starts at once; back to Lines starts a session again', async ({ page }) => {
  await serveMasters(page, FIXTURE);
  await openPractice(page);
  await page.getByTestId('practice-kind-masters').click();
  await page.getByTestId('guess-game').nth(1).click();
  await expect(page.getByTestId('guess-title')).toHaveText('Carlsen – Nakamura · 2025', WAIT);
  await expect(guessStatus(page)).toHaveText('Your move', WAIT);
  expect(await movesPlayed(page)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6']);
  await page.getByTestId('practice-kind-lines').click();
  await expect(page.getByTestId('drill-status')).toHaveText('Your move', WAIT);
});

test('Masters below 1100px: the games are a picker in the header, with the toggle', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 800 });
  await serveMasters(page, FIXTURE);
  await openPractice(page);
  await page.getByTestId('practice-kind-masters').click();
  await expect(page.getByTestId('guess-title')).toHaveText('Kasparov – Karpov · 1985', WAIT);
  await expect(page.getByTestId('guess-session')).toHaveCount(0);
  await expect(page.getByTestId('guess-picker')).toContainText('Game 1 of 2');
  await page.getByTestId('guess-picker').click();
  await page.getByTestId('guess-game').nth(1).click();
  await expect(page.getByTestId('guess-title')).toHaveText('Carlsen – Nakamura · 2025', WAIT);
  const scrollWidth = await page.locator('html').evaluate((el) => (el as unknown as { scrollWidth: number }).scrollWidth);
  expect(scrollWidth, 'no sideways scroll').toBeLessThanOrEqual(1000);
});

test('Masters on a phone (ui-ux 19): the players’ names open the sheet with the toggle and the games; a pick starts that game; Lines from the sheet goes back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await serveMasters(page, FIXTURE);
  await openPractice(page);
  await page.getByTestId('practice-line-name').getByRole('button').click();
  await page.getByTestId('session-sheet').getByTestId('practice-kind-masters').click();
  await expect(page.getByTestId('guess-title')).toHaveText('Kasparov – Karpov · 1985', WAIT);
  await expect(page.getByTestId('guess-session')).toHaveCount(0);
  await expect(page.getByTestId('guess-picker'), 'no picker in the header: the sheet has the games').toHaveCount(0);
  await page.getByTestId('guess-title').getByRole('button').click();
  const sheet = page.getByTestId('session-sheet');
  await expect(sheet.getByTestId('practice-kind-masters')).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet.getByTestId('guess-game')).toHaveCount(2);
  await expect(sheet.getByTestId('guess-game').first()).toHaveAttribute('aria-current', 'true');
  await sheet.getByTestId('guess-game').nth(1).click();
  await expect(page.getByTestId('session-sheet')).toHaveCount(0);
  await expect(page.getByTestId('guess-title')).toHaveText('Carlsen – Nakamura · 2025', WAIT);
  const scrollWidth = await page.locator('html').evaluate((el) => (el as unknown as { scrollWidth: number }).scrollWidth);
  expect(scrollWidth, 'no sideways scroll').toBeLessThanOrEqual(390);
  await page.getByTestId('guess-title').getByRole('button').click();
  await page.getByTestId('session-sheet').getByTestId('practice-kind-lines').click();
  await expect(page.getByTestId('drill-status')).toHaveText('Your move', WAIT);
});

test('the committed Italian games load: Masters opens on the first, as White', async ({ page }) => {
  const committed = JSON.parse(readFileSync(new URL('../src/data/italian.masters.json', import.meta.url), 'utf8')) as MastersFile;
  await openPractice(page);
  await page.getByTestId('practice-kind-masters').click();
  const first = committed.games[0];
  const surname = (name: string) => name.split(',')[0].trim();
  await expect(page.getByTestId('guess-title')).toHaveText(`${surname(first.white)} – ${surname(first.black)} · ${first.year}`, WAIT);
  await expect(page.getByTestId('guess-game')).toHaveCount(committed.games.length);
  await expect(guessStatus(page)).toHaveText('Your move', WAIT);
});

test('an opening without master games has no Masters option; neither has one whose games don’t arrive', async ({ page }) => {
  const { served } = await serveMasters(page, { games: [] });
  await openPractice(page);
  await served;
  // The file arrived and a render followed: the toggle stays as it was.
  await page.waitForTimeout(300);
  const kinds = page.getByTestId('practice-session').getByRole('group', { name: 'What to practise' }).getByRole('button');
  await expect(kinds).toHaveText(['Lines', 'Punish']);
  await expect(page.getByTestId('practice-kind-masters')).toHaveCount(0);

  await page.unrouteAll({ behavior: 'wait' });
  let failed!: () => void;
  const gone = new Promise<void>((resolve) => (failed = resolve));
  await page.route('**/src/data/italian.masters.json*', async (route) => {
    await route.fulfill({ status: 404, body: 'gone' });
    failed();
  });
  await page.reload();
  await expect(page.getByTestId('drill-status')).toHaveText('Your move', WAIT);
  await gone;
  await page.waitForTimeout(300);
  await expect(kinds).toHaveText(['Lines', 'Punish']);
  await expect(page.getByTestId('drill-status'), 'Practice goes on').toHaveText('Your move');
});
