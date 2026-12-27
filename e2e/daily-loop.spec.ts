import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { chaptersOf } from '../src/practice/chapters';
import { localDate } from '../src/progress/progress';
import { bandLineKeys, yourMoveKeys } from '../src/tree/annotations';
import { oneTree } from '../src/tree/types';
import { installFakeSupabase } from './fakes/account';
import { storeProgress } from './fakes/storage';
import { status, treeOf } from './practice';

// ui-ux ticket 16, the daily loop (plan 4.2, 4.5): a stop's one action is the primary text button with ↵, and
// Enter presses it (a focused button keeps the key).
// The landing's and Progress's "Review · N due" (4.1) are in e2e/header.spec.ts.

const TREE = treeOf('italian');
const BAND = oneTree(TREE);
const WAIT = { timeout: 15_000 };
const DAY = 86_400_000;

const lineNo = (page: Page) => page.getByTestId('practice-line-no');
const chapterName = (page: Page) => page.getByTestId('chapter-name');

/** Nothing in focus, as after a click on the page: Enter is then the window's. */
const blur = (page: Page) =>
  page.evaluate(() => ((globalThis as unknown as { document: { activeElement: { blur?: () => void } | null } }).document.activeElement?.blur?.()));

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
  // Every planned line in Two Knights Defense (13 lines) skipped: the plan is done and New lines remain, so one action: Keep going.
  let skipped = 0;
  for (; skipped < 15; skipped++) {
    await expect(page.getByTestId('practice-skip').or(page.getByTestId('practice-keep-going'))).toBeVisible(WAIT);
    if (await page.getByTestId('practice-keep-going').isVisible()) break;
    await page.getByTestId('practice-skip').click();
  }
  expect(skipped, 'Two Knights Defense plans all 13 lines').toBe(13);
  await expect(status(page)).toHaveText(/^Session done/);
  await expect(page.locator('.practice-foot-actions button')).toHaveText(['Keep going ↵']);
  await expectPrimary(page, 'practice-keep-going');

  await blur(page);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('practice-keep-going')).toHaveCount(0);
  await expect(lineNo(page)).toHaveText(`Line ${skipped + 1}`);
  await expect(status(page)).toHaveText('Your move', WAIT);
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

test('"All caught up" (every move Known): Review anyway is the primary action with ↵, and Enter starts a review pass', async ({ page }) => {
  const now = new Date(2026, 9, 5, 10, 0).getTime();
  const known = { state: 'known', clean: 3, due: localDate(now + 20 * DAY), last: now - DAY };
  await page.clock.install({ time: now });
  await storeProgress(page, {
    version: 1,
    moves: Object.fromEntries(yourMoveKeys(TREE, BAND).map((k) => [k, known])),
    openingIndex: {},
    days: {},
    goal: 20,
  });
  await installFakeSupabase(page);
  await page.goto('/?seed=42#/learn/italian?mode=practice');
  await expect(status(page)).toHaveText('All caught up');
  await expectPrimary(page, 'practice-review-anyway');

  await blur(page);
  await page.keyboard.press('Enter');
  await expect(lineNo(page)).toHaveText('Line 1');
  await expect(status(page)).toHaveText('Your move', WAIT);
});
