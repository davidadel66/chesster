import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { linesOf } from '../src/practice/lines';
import { localDate } from '../src/progress/progress';
import { bandLine } from '../src/tree/format';
import { oneTree } from '../src/tree/types';
import type { OpeningTree } from '../src/tree/types';
import { installFakeSupabase } from './fakes/account';
import { FAKE_ENGINE_URL, installFakeEngine } from './fakes/engine';

// ui-ux ticket 02 (ADR 0015): the line's result sits in Practice's foot, not on the board, in one of three tones;
// it survives a bot game; "not quite" never says "also"; the foot and its note stay in view on short windows; the
// toast sits under the header; moves never break across lines; the chapter list in the session panel is a plain
// list; This line is empty until the first move.

const TREE = JSON.parse(readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree;
const BAND = oneTree(TREE);
const WAIT = { timeout: 15_000 };
const PROGRESS_KEY = 'chess-tree:progress';

const status = (page: Page) => page.getByTestId('drill-status');
const outcome = (page: Page) => page.getByTestId('practice-outcome');
const live = (page: Page) => page.getByTestId('practice-live');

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

/** Practice on the Italian, seed 42, fresh unless a record was stored first; waits for the first "Your move". */
async function openPractice(page: Page, query = ''): Promise<void> {
  await installFakeSupabase(page);
  await page.goto(`/?seed=42${query}#/learn/italian?mode=practice`);
  await expect(status(page)).toHaveText('Your move', WAIT);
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

/**
 * Plays the line in hand to its end by clicks; at the moves of yours `hinted` picks (0 = your first move by hand),
 * Hint first, which makes it a slip. Returns how many moves you played by hand.
 */
async function playLine(page: Page, hinted: (k: number) => boolean = () => false): Promise<number> {
  for (let k = 0; k < 40; k++) {
    await expect(status(page)).toHaveText(/^(Your move|Line complete!|Session done.*)$/, WAIT);
    if ((await status(page).textContent()) !== 'Your move') return k;
    const moves = await movesPlayed(page);
    if (hinted(k)) await page.getByTestId('practice-hint').click();
    await clickMove(page, yourMoveAfter(moves));
    await expect.poll(async () => (await movesPlayed(page)).length).toBeGreaterThan(moves.length);
  }
  throw new Error('the line never completed');
}

/**
 * What the board's wrapper holds besides react-chessboard's own (the board, dnd-kit's hidden text and live region)
 * and the fork overlay: nothing else may draw over the board.
 */
const overBoard = (page: Page) =>
  page
    .locator('.practice-board .board-wrapper')
    .evaluate((wrapper) =>
      [...wrapper.children]
        .filter((c) => c.id !== 'practice-board' && !c.id.startsWith('dnd-') && !c.id.startsWith('DndLiveRegion') && !c.classList.contains('fork-overlay'))
        .map((c) => c.className || c.tagName),
    );

const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox();
  expect(box, 'it has a box').not.toBeNull();
  return box!;
};

test('a clean line ends with "n of n clean" in the foot in the success tone, nothing over the board; the live region says "Line complete! n of n clean"', async ({ page }) => {
  await openPractice(page);
  const byHand = await playLine(page);
  await expect(outcome(page)).toHaveText(`${byHand} of ${byHand} clean`);
  await expect(outcome(page)).toHaveAttribute('data-tone', 'success');
  expect(await overBoard(page), 'nothing is drawn over the board').toEqual([]);
  await expect(page.getByTestId('practice-done-chip')).toHaveCount(0);
  const board = await boxOf(page.locator('.practice-board'));
  expect((await boxOf(outcome(page))).y, 'the result is under the board').toBeGreaterThanOrEqual(board.y + board.height);
  await expect(live(page)).toHaveText(`Line complete! ${byHand} of ${byHand} clean`);
});

test('a line with one slip reads neutral; an open Why note takes the result’s place and closing it brings it back', async ({ page }) => {
  await openPractice(page);
  const byHand = await playLine(page, (k) => k === 0);
  await expect(outcome(page)).toHaveText(`${byHand - 1} of ${byHand} clean`);
  await expect(outcome(page)).toHaveAttribute('data-tone', 'neutral');
  await expect(outcome(page), 'no alarm').not.toContainText('!');

  await page.getByTestId('practice-why').click();
  await expect(page.getByTestId('practice-note')).toBeVisible();
  await expect(outcome(page)).toHaveCount(0);
  await page.getByTestId('practice-why').click();
  await expect(page.getByTestId('practice-note')).toHaveCount(0);
  await expect(outcome(page)).toHaveText(`${byHand - 1} of ${byHand} clean`);
});

test('a line with no clean move reads in the danger tone', async ({ page }) => {
  await openPractice(page);
  const byHand = await playLine(page, () => true);
  await expect(outcome(page)).toHaveText(`0 of ${byHand} clean`);
  await expect(outcome(page)).toHaveAttribute('data-tone', 'danger');
});

test('at 1366 × 768 a line’s result shares one row with Review · Play on · Analyse · Next', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await openPractice(page);
  await playLine(page);
  const result = await boxOf(outcome(page));
  const next = await boxOf(page.getByTestId('practice-next'));
  expect(Math.abs(result.y + result.height / 2 - (next.y + next.height / 2)), 'the result and Next on one row').toBeLessThan(8);
});

// With Analyse (ui-ux 24) the five actions and the result don't fit a 406px foot: the foot wraps, as it does when
// its row is too narrow (a phone, a long "Session done"), the actions flush right under the result, all in view.
test('at 1366 × 650 a line’s result has its row and the actions the next, flush right, both under the board and in view', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  await openPractice(page);
  await playLine(page);
  const board = await boxOf(page.locator('.practice-board'));
  const result = await boxOf(outcome(page));
  const next = await boxOf(page.getByTestId('practice-next'));
  expect(result.y, 'the result under the board').toBeGreaterThanOrEqual(board.y + board.height);
  expect(next.y, 'the actions under the result').toBeGreaterThanOrEqual(result.y + result.height - 1);
  expect(Math.abs(next.x + next.width - (board.x + board.width)), 'Next flush with the board’s right edge').toBeLessThan(12);
  expect(next.y + next.height, 'in view').toBeLessThanOrEqual(650);
});

test('below 1100px (1000 × 800) the result takes the place of the line strip at a line’s end', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 800 });
  await openPractice(page);
  await clickMove(page, yourMoveAfter([]));
  await expect(page.getByTestId('line-strip'), 'the line so far while no cue shows').toBeVisible();
  const byHand = 1 + (await playLine(page));
  await expect(outcome(page)).toHaveText(`${byHand} of ${byHand} clean`);
  await expect(page.getByTestId('line-strip')).toHaveCount(0);
  const board = await boxOf(page.locator('.practice-board'));
  expect((await boxOf(outcome(page))).y, 'the result is under the board').toBeGreaterThanOrEqual(board.y + board.height);
});

test('the result survives a bot game: after a line with a slip, Play on, then Leave game, the foot, This line (slip mark, cues, nothing newly muted or accented) and Why are as they were', async ({ page }) => {
  await installFakeEngine(page, []);
  await openPractice(page, `&engine=${FAKE_ENGINE_URL}`);
  const byHand = await playLine(page, (k) => k === 1);
  const result = `${byHand - 1} of ${byHand} clean`;
  await expect(outcome(page)).toHaveText(result);
  const cues = await page.getByTestId('line-cue').count();
  expect(cues, 'This line has cues').toBeGreaterThan(0);
  const replayed = await page.locator('[data-testid="practice-this-line"] [data-replayed]').count();
  const accented = await page.locator('[data-testid="practice-this-line"] [data-accent]').count();

  await page.getByTestId('practice-play-on').click();
  await expect(page.getByTestId('game-exit')).toBeVisible();
  await page.getByTestId('game-exit').click();
  // Read at once: the remounted panel starts the 2.2 s auto-advance again.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const d = (globalThis as unknown as { document: { querySelector(s: string): { textContent: string | null; getAttribute(a: string): string | null } | null; querySelectorAll(s: string): { length: number } } }).document;
        const at = (id: string) => d.querySelector(`[data-testid="${id}"]`);
        return {
          outcome: at('practice-outcome')?.textContent ?? null,
          tone: at('practice-outcome')?.getAttribute('data-tone') ?? null,
          slips: d.querySelectorAll('[data-testid="practice-this-line"] [data-slip]').length,
          cues: d.querySelectorAll('[data-testid="line-cue"]').length,
          replayed: d.querySelectorAll('[data-testid="practice-this-line"] [data-replayed]').length,
          accented: d.querySelectorAll('[data-testid="practice-this-line"] [data-accent]').length,
          why: at('practice-why') !== null,
          live: at('practice-live')?.textContent ?? '',
        };
      }),
    )
    .toEqual({ outcome: result, tone: 'neutral', slips: 1, cues, replayed, accented, why: true, live: `Line complete! ${result}` });
});

test('a worse but playable try (1.a3, 26 cp) reads "a3 not quite" and "a3 is a little worse.", never "also playable"', async ({ page }) => {
  await openPractice(page);
  await clickMove(page, 'a2a3');
  await expect(status(page)).toHaveText('Not quite');
  await expect(page.locator('.practice-slip-head')).toHaveText('a3 not quite');
  await expect(page.getByTestId('slip-consequence')).toHaveText('a3 is a little worse.');
  await expect(page.getByTestId('slip-consequence')).toHaveAttribute('data-kind', 'playable');
  await expect(page.getByTestId('practice-slip')).not.toContainText('also');
});

for (const size of [
  { width: 1366, height: 650 },
  { width: 1280, height: 600 },
]) {
  test(`at ${size.width} × ${size.height} 1.e4’s Why note is in view, its last line too`, async ({ page }) => {
    await page.setViewportSize(size);
    await openPractice(page);
    await clickMove(page, 'e2e4');
    await page.getByTestId('practice-why').click();
    const note = await boxOf(page.getByTestId('practice-note'));
    expect(note.y + note.height, 'the note’s bottom').toBeLessThanOrEqual(size.height);
    for (const id of ['practice-why', 'practice-skip']) {
      const box = await boxOf(page.getByTestId(id));
      expect(box.y + box.height, `${id}’s bottom`).toBeLessThanOrEqual(size.height);
    }
  });
}

test('at 1440 × 900 the board stays 680px', async ({ page }) => {
  await openPractice(page);
  const board = await boxOf(page.locator('.practice-board .board-wrapper'));
  expect(Math.abs(board.width - 680), `board ${board.width}px`).toBeLessThanOrEqual(2);
});

test('the goal toast shows under the header and clear of the foot at 1366 × 650', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  await storeProgress(page, { version: 1, moves: {}, index: {}, days: { [localDate(Date.now())]: { reviews: 19, goal: 20 } }, goal: 20 });
  await openPractice(page);
  await clickMove(page, 'e2e4');
  const toast = page.getByTestId('toast');
  await expect(toast).toHaveText(/Daily goal reached/);
  const box = await boxOf(toast);
  const header = await boxOf(page.locator('.app-header'));
  const foot = await boxOf(page.locator('.practice-foot'));
  expect(box.y, 'below the header').toBeGreaterThanOrEqual(header.y + header.height);
  expect(box.y + box.height <= foot.y || box.y >= foot.y + foot.height, 'clear of the foot').toBe(true);
});

/** Every `.move-token` under `scope` on one line (an inline box broken across lines has two rects); how many. */
const unbroken = (scope: Locator) =>
  scope.evaluate((el) => {
    const tokens = [...el.querySelectorAll('.move-token')];
    return { count: tokens.length, broken: tokens.filter((t) => t.getClientRects().length !== 1).map((t) => t.textContent) };
  });

test('at 1440 no session row or chapter row breaks inside a move', async ({ page }) => {
  // Every move of yours due today: the plan has eight lines, named with the replies that set them apart.
  const keys = [...new Set(linesOf(TREE).flatMap((l) => l.keys))];
  const today = localDate(Date.now());
  await storeProgress(page, { version: 1, moves: Object.fromEntries(keys.map((k) => [k, { state: 'known', clean: 3, due: today, last: Date.now() - 86_400_000 }])), index: {} });
  await openPractice(page);
  const session = page.getByTestId('practice-session');
  const rows = await unbroken(session.locator('.session-lines'));
  expect(rows.count, 'the session rows name moves').toBeGreaterThan(0);
  expect(rows.broken).toEqual([]);
  await page.getByTestId('chapter-toggle').click();
  const chapters = await unbroken(page.getByTestId('chapter-list'));
  expect(chapters.count, 'the chapter rows name moves').toBeGreaterThan(0);
  expect(chapters.broken).toEqual([]);
});

test('at 1440 the chapter list in the session panel is a plain list (no border, shadow or fill), the current chapter marked by a rule', async ({ page }) => {
  await openPractice(page);
  await page.getByTestId('chapter-toggle').click();
  const list = page.getByTestId('chapter-list');
  await expect(list).toBeVisible();
  await expect(list).toHaveCSS('box-shadow', 'none');
  await expect(list).toHaveCSS('border-top-width', '0px');
  await expect(list).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  const current = list.locator('button[aria-current="true"]');
  await expect(current).toHaveCSS('border-left-width', '2px');
  await expect(current).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
});

test('at 1440 This line shows nothing before the first move, keeping its column, and the move after it', async ({ page }) => {
  await openPractice(page);
  const panel = page.getByTestId('practice-this-line');
  await expect(panel).toHaveText('');
  const board = await boxOf(page.locator('.practice-board'));
  expect(Math.abs(board.x + board.width / 2 - 720), 'the board stays centred').toBeLessThanOrEqual(2);
  await clickMove(page, 'e2e4');
  await expect(panel).toContainText('This line');
  await expect(panel.getByTestId('drill-move').first()).toHaveText('e4');
});

for (const size of [
  { width: 1000, height: 800 },
  { width: 1024, height: 768 },
  { width: 900, height: 700 },
  { width: 800, height: 900 },
]) {
  test(`${size.width} × ${size.height}, between 761 and 1099px: the board leaves the header’s rows room, so a slip’s line and the actions are in view and nothing scrolls; Masters too`, async ({ page }) => {
    await page.setViewportSize(size);
    await openPractice(page);
    await clickMove(page, 'a2a3');
    await expect(page.getByTestId('practice-slip')).toBeVisible();
    const shell = page.getByTestId('drill-line');
    const scrolls = (testId: string) =>
      page.getByTestId(testId).evaluate((el) => (el as unknown as { scrollHeight: number }).scrollHeight > (el as unknown as { clientHeight: number }).clientHeight);
    const head = await boxOf(page.locator('.practice-head'));
    const board = await boxOf(page.locator('.practice-board'));
    expect(board.y, 'the board under the header').toBeGreaterThanOrEqual(head.y + head.height);
    for (const id of ['practice-slip', 'practice-skip']) {
      const box = await boxOf(page.getByTestId(id));
      expect(box.y + box.height, `${id} in view`).toBeLessThanOrEqual(size.height);
    }
    expect(await scrolls('drill-line'), 'Practice’s shell has nothing to scroll').toBe(false);
    expect(await shell.evaluate((el) => (el as unknown as { scrollTop: number }).scrollTop)).toBe(0);

    await page.getByTestId('practice-kind-masters').click();
    await expect(page.getByTestId('guess-status')).toHaveText(/Your move|replies/, WAIT);
    const skip = await boxOf(page.getByTestId('guess-skip'));
    expect(skip.y + skip.height, 'Masters’ Skip in view').toBeLessThanOrEqual(size.height);
    expect(await scrolls('guess-line'), 'Masters’ shell has nothing to scroll').toBe(false);
  });
}
