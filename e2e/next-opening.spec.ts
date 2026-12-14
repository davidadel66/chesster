import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { chaptersOf } from '../src/practice/chapters';
import { localDate } from '../src/progress/progress';
import { bandLineKeys, punishKeys, yourMoveKeys } from '../src/tree/annotations';
import { bandLine } from '../src/tree/format';
import { oneTree } from '../src/tree/types';
import type { OpeningTree } from '../src/tree/types';
import { installFakeSupabase } from './fakes/account';

// ui-ux ticket 23, review across openings (plan 8.1, decisions #10): a session runs inside one opening; when it
// stops with nothing left due here (Learn {goal} more, Next chapter, Review anyway) and another opening has moves due,
// the stop's one action is "Next: {opening} · N due", a link to Practice there that Enter follows. The stop's own
// actions stay beside it as plain text buttons. Keep going (more due here) and Punish are as before.

const treeOf = (id: string) => JSON.parse(readFileSync(new URL(`../src/data/${id}.tree.json`, import.meta.url), 'utf8')) as OpeningTree;
const ITALIAN = treeOf('italian');
const BAND = oneTree(ITALIAN);
const RUY = treeOf('ruy-lopez');
const WAIT = { timeout: 15_000 };
const DAY = 86_400_000;

const status = (page: Page) => page.getByTestId('drill-status');
const nextOpening = (page: Page) => page.getByTestId('practice-next-opening');

interface Record {
  version: 1;
  moves: { [key: string]: unknown };
  openingIndex: { [id: string]: { moves: string[]; punishes: string[] } };
  [field: string]: unknown;
}

/** Stores `record` as the progress record before the app first loads. */
async function storeProgress(page: Page, record: Record): Promise<void> {
  await page.addInitScript((value) => {
    const g = globalThis as unknown as { localStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void } };
    if (g.localStorage.getItem('chess-tree:progress') === null) g.localStorage.setItem('chess-tree:progress', value);
  }, JSON.stringify(record));
}

/**
 * `record` with the Ruy Lopez practised: its moves indexed, three of them (none of them the Italian's too) last
 * reviewed two days before `now` and due on `dueOn`: today by default, so the Ruy Lopez has 3 due.
 */
function withRuyLopez(record: Record, now: number, dueOn = now): Record {
  const italian = new Set(yourMoveKeys(ITALIAN, BAND));
  const keys = yourMoveKeys(RUY, oneTree(RUY));
  for (const k of keys.filter((k) => !italian.has(k)).slice(0, 3)) record.moves[k] = { state: 'learning', clean: 1, due: localDate(dueOn), last: now - 2 * DAY };
  record.openingIndex['ruy-lopez'] = { moves: keys, punishes: [] };
  return record;
}

const fresh = (): Record => ({ version: 1, moves: {}, openingIndex: {}, days: {}, goal: 20 });
const known = (now: number) => ({ state: 'known', clean: 3, due: localDate(now + 20 * DAY), last: now - DAY });

/** The Italian's Paris Defense chapter picked, with it and the band line all Known: "All caught up in Paris Defense". */
function parisLearned(now: number): Record {
  const paris = chaptersOf(ITALIAN).find((c) => c.name === 'Paris Defense');
  if (!paris) throw new Error('data: the Italian needs its Paris Defense chapter');
  return {
    ...fresh(),
    moves: Object.fromEntries([...bandLineKeys(ITALIAN, BAND), ...paris.keys].map((k) => [k, known(now)])),
    chapters: { italian: { id: paris.id, at: now - DAY } },
  };
}

/** Every move of the Italian Known and nothing due there (its mastery already celebrated): "All caught up". */
function italianKnown(now: number): Record {
  return {
    ...fresh(),
    moves: Object.fromEntries(yourMoveKeys(ITALIAN, BAND).map((k) => [k, known(now)])),
    celebrated: { goalDay: null, openings: ['italian'], fullDay: null },
  };
}

/** Nothing in focus, as after a click on the page: Enter is then the window's. */
const blur = (page: Page) =>
  page.evaluate(() => ((globalThis as unknown as { document: { activeElement: { blur?: () => void } | null } }).document.activeElement?.blur?.()));

/** The UCI moves played so far, read back from drill-line's SAN `data-line`. */
async function movesPlayed(page: Page): Promise<string[]> {
  const chess = new Chess();
  const text = (await page.getByTestId('drill-line').getAttribute('data-line')) ?? '';
  for (const token of text.split(' ').filter(Boolean)) chess.move(token.replace(/^\d+(\.|…)/, ''));
  return chess.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''));
}

/** Your move after `moves` in the Italian: the band line's, then the learner move of the node reached. */
function yourMoveAfter(moves: string[]): string {
  const line = bandLine(ITALIAN, BAND);
  if (moves.length < line.length) return line[moves.length];
  const prefix = moves.slice(line.length).join('.');
  const node = Object.values(BAND.nodes).find((n) => n.learnerMove && n.id === `${prefix}.${n.learnerMove.uci}`);
  if (!node) throw new Error(`no move of yours after ${prefix}`);
  return node.learnerMove!.uci;
}

/** Plays the line in hand cleanly to its end by clicks. */
async function playLine(page: Page): Promise<void> {
  for (let k = 0; k < 40; k++) {
    await expect(status(page)).toHaveText(/^(Your move|Line complete!|Session done.*)$/, WAIT);
    if ((await status(page).textContent()) !== 'Your move') return;
    const moves = await movesPlayed(page);
    const uci = yourMoveAfter(moves);
    await page.locator(`[data-square="${uci.slice(0, 2)}"]`).click();
    await page.locator(`[data-square="${uci.slice(2, 4)}"]`).click();
    await expect.poll(async () => (await movesPlayed(page)).length).toBeGreaterThan(moves.length);
  }
  throw new Error('the line never completed');
}

/** "Next: Ruy Lopez · 3 due" is the stop's one primary action, with ↵; the stop's own actions are plain. */
async function expectNextRuyLopez(page: Page, plain: string[]): Promise<void> {
  await expect(nextOpening(page)).toHaveText('Next: Ruy Lopez · 3 due ↵');
  await expect(nextOpening(page)).toHaveAccessibleName('Next: Ruy Lopez · 3 due');
  await expect(nextOpening(page)).toHaveAttribute('href', '#/learn/ruy-lopez?mode=practice');
  await expect(nextOpening(page)).toHaveAttribute('data-primary');
  await expect(page.locator('.practice-foot-actions [data-primary]'), 'one primary action').toHaveCount(1);
  await expect(page.locator('.practice-foot-actions kbd'), 'one ↵ in the foot').toHaveCount(1);
  for (const id of plain) {
    await expect(page.getByTestId(id), `${id} is still there`).toBeVisible();
    await expect(page.getByTestId(id), `${id}: plain`).not.toHaveAttribute('data-primary');
  }
}

/** Practice on the Ruy Lopez, from the next opening's link. */
async function expectRuyLopezPractice(page: Page): Promise<void> {
  await expect(page).toHaveURL(/#\/learn\/ruy-lopez\?mode=practice$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ruy Lopez');
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'true');
  await expect(status(page)).toHaveText(/^(Your move|Replaying…|Black replies…)$/, WAIT);
}

test('the New allowance used up with the Ruy Lopez due (a goal of 10, so within one plan): "Next: Ruy Lopez · 3 due" is the one action, Learn 10 more beside it plain, and Enter opens Practice there', async ({ page }) => {
  test.setTimeout(90_000);
  await storeProgress(page, withRuyLopez({ ...fresh(), goal: 10 }, Date.now()));
  await installFakeSupabase(page);
  await page.goto('/?seed=42#/learn/italian?mode=practice');
  for (let played = 0; played < 8; played++) {
    await playLine(page);
    if (await page.getByTestId('practice-learn-more').isVisible()) break;
    await page.getByTestId('practice-next').click();
  }
  await expect(status(page)).toHaveText(/^Session done/);
  await expect(page.getByTestId('practice-outcome'), 'the session text is as before').toHaveText(/^Session done · \d+ of \d+ clean$/);
  await expectNextRuyLopez(page, ['practice-learn-more', 'practice-review', 'practice-play-on']);
  await expect(page.getByTestId('practice-learn-more')).toHaveText('Learn 10 more');

  await blur(page);
  await page.keyboard.press('Enter');
  await expectRuyLopezPractice(page);
});

test('"All caught up in {chapter}" with the Ruy Lopez due: "Next: Ruy Lopez · 3 due" is the one action, Next chapter and Review anyway plain; a click opens Practice there', async ({ page }) => {
  const now = new Date(2026, 9, 5, 10, 0).getTime();
  await page.clock.install({ time: now });
  await storeProgress(page, withRuyLopez(parisLearned(now), now));
  await installFakeSupabase(page);
  await page.goto('/?seed=42#/learn/italian?mode=practice');
  await expect(status(page)).toHaveText('All caught up in Paris Defense');
  await expect(page.getByTestId('practice-stop')).toHaveText('All caught up in Paris Defense');
  await expectNextRuyLopez(page, ['practice-next-chapter', 'practice-review-anyway']);
  await expect(page.locator('.practice-foot-actions').getByRole('button')).toHaveText(['Review anyway', 'Next chapter']);

  await nextOpening(page).click();
  await expectRuyLopezPractice(page);
});

test('"All caught up" with the Ruy Lopez due: "Next: Ruy Lopez · 3 due" is the one action and Enter follows it; Review anyway beside it plain', async ({ page }) => {
  const now = new Date(2026, 9, 5, 10, 0).getTime();
  await page.clock.install({ time: now });
  await storeProgress(page, withRuyLopez(italianKnown(now), now));
  await installFakeSupabase(page);
  await page.goto('/?seed=42#/learn/italian?mode=practice');
  await expect(status(page)).toHaveText('All caught up');
  await expectNextRuyLopez(page, ['practice-review-anyway']);

  await blur(page);
  await page.keyboard.press('Enter');
  await expectRuyLopezPractice(page);
});

test('Enter on a focused button is that button\'s: Next chapter in focus goes to the next chapter, not to the Ruy Lopez', async ({ page }) => {
  const now = new Date(2026, 9, 5, 10, 0).getTime();
  await page.clock.install({ time: now });
  await storeProgress(page, withRuyLopez(parisLearned(now), now));
  await installFakeSupabase(page);
  await page.goto('/?seed=42#/learn/italian?mode=practice');
  await expect(nextOpening(page)).toBeVisible();
  await page.getByTestId('practice-next-chapter').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('practice-line-no')).toHaveText('Line 1');
  await expect(page.getByTestId('chapter-name')).not.toHaveText('Paris Defense');
  await expect(page).toHaveURL(/#\/learn\/italian\?mode=practice$/);
});

test('no other opening due (the Ruy Lopez due only next week): the stop is as before, Next chapter the one action', async ({ page }) => {
  const now = new Date(2026, 9, 5, 10, 0).getTime();
  await page.clock.install({ time: now });
  await storeProgress(page, withRuyLopez(parisLearned(now), now, now + 7 * DAY));
  await installFakeSupabase(page);
  await page.goto('/?seed=42#/learn/italian?mode=practice');
  await expect(status(page)).toHaveText('All caught up in Paris Defense');
  await expect(nextOpening(page)).toHaveCount(0);
  await expect(page.getByTestId('practice-next-chapter')).toHaveAttribute('data-primary');
  await expect(page.getByTestId('practice-next-chapter')).toHaveText('Next chapter ↵');
  await expect(page.locator('.practice-foot-actions kbd')).toHaveCount(1);
});

test('more due here: Keep going stays the one action, though the Ruy Lopez is due', async ({ page }) => {
  await storeProgress(page, withRuyLopez(fresh(), Date.now()));
  await installFakeSupabase(page);
  await page.goto('/?seed=42#/learn/italian?mode=practice');
  for (let skipped = 0; skipped < 10; skipped++) {
    await expect(page.getByTestId('practice-skip').or(page.getByTestId('practice-keep-going'))).toBeVisible(WAIT);
    if (await page.getByTestId('practice-keep-going').isVisible()) break;
    await page.getByTestId('practice-skip').click();
  }
  await expect(page.getByTestId('practice-keep-going')).toHaveAttribute('data-primary');
  await expect(nextOpening(page)).toHaveCount(0);
});

test('Punish is unchanged: caught up with the Ruy Lopez due, Review anyway is the one action and no "Next:"', async ({ page }) => {
  const now = Date.now();
  const record = fresh();
  for (const k of punishKeys(BAND)) record.moves[k] = { state: 'known', clean: 3, due: '2999-01-01', last: 0 };
  await storeProgress(page, withRuyLopez(record, now));
  await installFakeSupabase(page);
  await page.goto('/#/learn/italian?mode=practice');
  await page.getByTestId('practice-kind-punish').click();
  await expect(status(page)).toHaveText('All caught up');
  await expect(nextOpening(page)).toHaveCount(0);
  await expect(page.getByTestId('practice-review-anyway')).toHaveAttribute('data-primary');
  await expect(page.getByTestId('practice-review-anyway')).toHaveText('Review anyway ↵');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true });

  test('390 × 664, the allowance used up with the Ruy Lopez due and Why open: the bar wraps whole labels to a second row, the next opening on its own, and the note stays above the bar', async ({ page }) => {
    test.setTimeout(120_000);
    await storeProgress(page, withRuyLopez({ ...fresh(), goal: 10 }, Date.now()));
    await installFakeSupabase(page);
    await page.goto('/?seed=42#/learn/italian?mode=practice');
    for (let played = 0; played < 8; played++) {
      await playLine(page);
      if (await page.getByTestId('practice-learn-more').isVisible()) break;
      await page.getByTestId('practice-next').click();
    }
    await expect(nextOpening(page)).toBeVisible();
    const bar = page.locator('.practice-foot-actions');
    const actions = await bar.locator(':scope > :is(button, a)').all();
    expect(actions.length, 'Why, Review, Play on, Analyse, Learn 10 more and the next opening').toBeGreaterThanOrEqual(5);
    // Each label whole on one line: every action one 44px row tall.
    for (const action of actions) expect((await action.boundingBox())!.height, `${await action.textContent()}: one line`).toBeLessThanOrEqual(44.5);
    const next = (await nextOpening(page).boundingBox())!;
    const others = await Promise.all(actions.slice(0, -1).map(async (a) => (await a.boundingBox())!));
    for (const o of others) expect(next.y, 'the next opening on a row of its own, under the others').toBeGreaterThanOrEqual(o.y + o.height - 0.5);

    await page.getByTestId('practice-why').click();
    const note = page.getByTestId('practice-note');
    await expect(note).toBeVisible();
    await page.screenshot({ path: 'test-results/phone-bar-stop.png' });
    const top = (await bar.boundingBox())!.y;
    const box = (await note.boundingBox())!;
    expect(box.y + box.height, 'the note whole above the bar').toBeLessThanOrEqual(top + 0.5);
    const board = (await page.locator('.practice-board').boundingBox())!;
    expect(board.y + board.height, 'the board above the bar').toBeLessThanOrEqual(top + 0.5);
    expect(await page.evaluate(() => (globalThis as unknown as { scrollY: number }).scrollY), 'the page itself never scrolls').toBe(0);
  });
});
