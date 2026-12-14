import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { chaptersOf } from '../src/practice/chapters';
import { localDate } from '../src/progress/progress';
import { bandLineKeys, punishKey, punishKeys } from '../src/tree/annotations';
import { bandLine } from '../src/tree/format';
import { oneTree } from '../src/tree/types';
import type { OpeningTree } from '../src/tree/types';
import { installFakeSupabase } from './fakes/account';

// ui-ux ticket 16, the daily loop (plan 4.2, 4.5): a stop's one action is the primary text button with ↵, and
// Enter presses it (a focused button keeps the key); a punish says "Punish it" in the foot until your first try.
// The landing's and Progress's "Review · N due" (4.1) are in e2e/header.spec.ts.

const TREE = JSON.parse(readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree;
const BAND = oneTree(TREE);
const WAIT = { timeout: 15_000 };
const DAY = 86_400_000;

const status = (page: Page) => page.getByTestId('drill-status');
const lineNo = (page: Page) => page.getByTestId('practice-line-no');
const chapterName = (page: Page) => page.getByTestId('chapter-name');

/** Stores `record` as the progress record before the app first loads. */
async function storeProgress(page: Page, record: unknown): Promise<void> {
  await page.addInitScript((value) => {
    const g = globalThis as unknown as { localStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void } };
    if (g.localStorage.getItem('chess-tree:progress') === null) g.localStorage.setItem('chess-tree:progress', value);
  }, JSON.stringify(record));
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

/** Plays the line in hand cleanly to its end by clicks. */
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

/** A stop's actions: the primary one carries ↵, the others none. */
async function expectPrimary(page: Page, primary: string, others: string[] = []): Promise<void> {
  const button = page.getByTestId(primary);
  await expect(button).toHaveAttribute('data-primary');
  await expect(button.locator('kbd')).toHaveText('↵');
  await expect(button.locator('kbd')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('.practice-foot-actions kbd'), 'one ↵ in the foot').toHaveCount(1);
  for (const id of others) await expect(page.getByTestId(id).locator('kbd'), `${id}: no ↵`).toHaveCount(0);
}

/** The Italian's Paris Defense chapter picked, with it and the band line all Known and nothing due: "All caught up in Paris Defense". */
function parisLearned(now: number) {
  const paris = chaptersOf(TREE).find((c) => c.name === 'Paris Defense');
  if (!paris) throw new Error('data: the Italian needs its Paris Defense chapter');
  const known = { state: 'known', clean: 3, due: localDate(now + 20 * DAY), last: now - DAY };
  return {
    version: 1,
    moves: Object.fromEntries([...bandLineKeys(TREE, BAND), ...paris.keys].map((k) => [k, known])),
    openingIndex: {},
    chapters: { italian: { id: paris.id, at: now - DAY } },
    days: {},
    goal: 20,
  };
}

test('a "Session done" stop with more to come: Keep going is the primary action with ↵, and Enter starts the next plan', async ({ page }) => {
  await installFakeSupabase(page);
  await page.goto('/?seed=42#/learn/italian?mode=practice');
  // Every planned line skipped: the plan is done and New lines remain, so one action: Keep going.
  let skipped = 0;
  for (; skipped < 10; skipped++) {
    await expect(page.getByTestId('practice-skip').or(page.getByTestId('practice-keep-going'))).toBeVisible(WAIT);
    if (await page.getByTestId('practice-keep-going').isVisible()) break;
    await page.getByTestId('practice-skip').click();
  }
  await expect(status(page)).toHaveText(/^Session done/);
  await expect(page.locator('.practice-foot-actions button')).toHaveText(['Keep going ↵']);
  await expectPrimary(page, 'practice-keep-going');

  await blur(page);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('practice-keep-going')).toHaveCount(0);
  await expect(lineNo(page)).toHaveText(`Line ${skipped + 1}`);
  await expect(status(page)).toHaveText('Your move', WAIT);
});

test('the New allowance used up (a goal of 10, so within one plan): "Learn 10 more" is the primary action with ↵, and Enter presses it', async ({ page }) => {
  test.setTimeout(90_000);
  await storeProgress(page, { version: 1, moves: {}, openingIndex: {}, days: {}, goal: 10 });
  await installFakeSupabase(page);
  await page.goto('/?seed=42#/learn/italian?mode=practice');
  let played = 0;
  for (; played < 8; played++) {
    await playLine(page);
    if (await page.getByTestId('practice-learn-more').isVisible()) break;
    await page.getByTestId('practice-next').click();
  }
  await expect(page.getByTestId('practice-learn-more')).toHaveText('Learn 10 more ↵');
  await expectPrimary(page, 'practice-learn-more', ['practice-review', 'practice-play-on']);

  await blur(page);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('practice-learn-more')).toHaveCount(0);
  await expect(lineNo(page)).toHaveText(`Line ${played + 2}`);
});

test('"All caught up in {chapter}": Next chapter is the primary action with ↵ (Review anyway beside it has none), and Enter goes to the next chapter', async ({ page }) => {
  const now = new Date(2026, 9, 5, 10, 0).getTime();
  await page.clock.install({ time: now });
  await storeProgress(page, parisLearned(now));
  await installFakeSupabase(page);
  await page.goto('/?seed=42#/learn/italian?mode=practice');
  await expect(status(page)).toHaveText('All caught up in Paris Defense');
  await expect(chapterName(page)).toHaveText('Paris Defense');
  await expectPrimary(page, 'practice-next-chapter', ['practice-review-anyway']);

  await blur(page);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('practice-next-chapter')).toHaveCount(0);
  await expect(chapterName(page)).not.toHaveText('Paris Defense');
  await expect(lineNo(page)).toHaveText('Line 1');
});

test('Enter on a focused button is that button\'s: Review anyway in focus at "All caught up in {chapter}" reviews this chapter, not the next', async ({ page }) => {
  const now = new Date(2026, 9, 5, 10, 0).getTime();
  await page.clock.install({ time: now });
  await storeProgress(page, parisLearned(now));
  await installFakeSupabase(page);
  await page.goto('/?seed=42#/learn/italian?mode=practice');
  await expect(status(page)).toHaveText('All caught up in Paris Defense');

  await page.getByTestId('practice-review-anyway').focus();
  await page.keyboard.press('Enter');
  await expect(lineNo(page)).toHaveText('Line 1');
  await expect(chapterName(page), 'still this chapter').toHaveText('Paris Defense');
  await expect(page.getByTestId('practice-next-chapter')).toHaveCount(0);
});

test('caught up in Punish: Review anyway is the primary action with ↵, and Enter starts a punish', async ({ page }) => {
  const keys = punishKeys(BAND);
  await storeProgress(page, { version: 1, moves: Object.fromEntries(keys.map((k) => [k, { state: 'known', clean: 3, due: '2999-01-01', last: 0 }])), openingIndex: {}, days: {}, goal: 20 });
  await installFakeSupabase(page);
  await page.goto('/#/learn/italian?mode=practice');
  await page.getByTestId('practice-kind-punish').click();
  await expect(status(page)).toHaveText('All caught up');
  await expectPrimary(page, 'practice-review-anyway');

  await blur(page);
  await page.keyboard.press('Enter');
  await expect(lineNo(page)).toHaveText('Punish 1');
  await expect(status(page)).toHaveText('Punish it', WAIT);
});

/** The Fried Liver punish (8…Nb4 → 9.Qf7#) due, so Punish opens on it. */
const FRIED_LIVER = (() => {
  const node = Object.values(BAND.nodes).find((n) => n.children.length === 0 && (n.mistakes ?? []).some((m) => m.san === 'Nb4' && m.punish.san === 'Qf7#'));
  if (!node) throw new Error('data: the Italian needs the Fried Liver leaf with 8…Nb4 → 9.Qf7#');
  const mistake = node.mistakes!.find((m) => m.san === 'Nb4')!;
  const record = { version: 1, moves: { [punishKey(node, mistake)]: { state: 'learning', clean: 1, due: '2020-01-01', last: 0 } }, openingIndex: {}, days: {}, goal: 20 };
  return { record, punish: mistake.punish.uci };
})();

test('1440 wide, a punish starts: the foot says "Punish it" until your first try, then the wrong-move line takes its place', async ({ page }) => {
  await storeProgress(page, FRIED_LIVER.record);
  await installFakeSupabase(page);
  await page.goto('/#/learn/italian?mode=practice');
  await page.getByTestId('practice-kind-punish').click();
  await expect(status(page)).toHaveText('Punish it', WAIT);
  const punishIt = page.locator('.practice-foot-left').getByTestId('practice-punish-it');
  await expect(punishIt).toHaveText('Punish it');
  await expect(punishIt).toHaveClass(/practice-cue/);
  await expect(page.getByTestId('practice-cue'), 'Punish has no idea cues').toHaveCount(0);

  // A wrong try: a3, legal and not the punish.
  await clickMove(page, 'a2a3');
  await expect(status(page)).toHaveText(/^(Not quite|Also good)$/);
  await expect(punishIt).toHaveCount(0);
  await expect(page.getByTestId('practice-slip')).toBeVisible();
});

test('1440 wide, a punish played right at once: "Punish it" gives way to the result', async ({ page }) => {
  await storeProgress(page, FRIED_LIVER.record);
  await installFakeSupabase(page);
  await page.goto('/#/learn/italian?mode=practice');
  await page.getByTestId('practice-kind-punish').click();
  await expect(page.getByTestId('practice-punish-it')).toHaveText('Punish it', WAIT);
  await clickMove(page, FRIED_LIVER.punish);
  await expect(status(page)).toHaveText('Punished!');
  await expect(page.getByTestId('practice-punish-it')).toHaveCount(0);
  await expect(page.getByTestId('practice-outcome')).toHaveText('1 of 1 clean');
});

test('1000 wide, a punish starts: the line so far shows under the board, as before, and no "Punish it"', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 800 });
  await storeProgress(page, FRIED_LIVER.record);
  await installFakeSupabase(page);
  await page.goto('/#/learn/italian?mode=practice');
  await page.getByTestId('practice-kind-punish').click();
  await expect(status(page)).toHaveText('Punish it', WAIT);
  await expect(page.locator('.practice-foot-left').getByTestId('line-strip')).toBeVisible();
  await expect(page.getByTestId('practice-punish-it')).toHaveCount(0);
});
