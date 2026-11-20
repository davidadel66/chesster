import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mulberry32 } from '../src/drill';
import { chapterOf, chaptersOf } from '../src/practice/chapters';
import { displayName, lineNames } from '../src/practice/names';
import { planLines } from '../src/practice/plan';
import { linesOf, newSession } from '../src/practice/session';
import { parseProgress } from '../src/progress/progress';
import type { OpeningTree } from '../src/tree/types';

// Practice chapters (.scratch/practice-chapters/decisions.md): new lines from one chapter at a time (the
// opponent's first replies after the trunk, most played first), due lines grouped by chapter, the chapter
// and its progress in the header, and a picker that switches and persists.

const read = (id: string): OpeningTree =>
  JSON.parse(readFileSync(new URL(`../src/data/${id}.tree.json`, import.meta.url), 'utf8')) as OpeningTree;
const ITALIAN = read('italian');
const SICILIAN = read('sicilian');

/** The leaf id of each line name, so a dot's title tells which line (and so which chapter) it is. */
const leafByName = (tree: OpeningTree): Map<string, string> =>
  new Map([...lineNames(tree)].map(([leafId, name]) => [displayName(name), leafId]));

const dots = (page: Page) => page.getByTestId('plan-dot');
const dotTitles = (page: Page): Promise<string[]> => dots(page).evaluateAll((els) => els.map((el) => el.getAttribute('title') ?? ''));

/** The chapter of each planned line shown in the header's dots. */
async function dotChapters(page: Page, tree: OpeningTree): Promise<(string | null)[]> {
  const byName = leafByName(tree);
  return (await dotTitles(page)).map((title) => {
    const leafId = byName.get(title);
    if (leafId === undefined) throw new Error(`no line is named ${title}`);
    return chapterOf(tree, leafId);
  });
}

async function enterPractice(page: Page): Promise<void> {
  await page.getByTestId('mode-practice').click();
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'true');
  await expect(dots(page).first()).toBeVisible();
}

const stored = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as { localStorage: { getItem(k: string): string | null } }).localStorage.getItem('chess-tree:progress'));

test('chapters: a fresh Italian session plans new lines from the most played chapter only, and the header names it with its progress', async ({ page }) => {
  await page.goto('/?seed=42#/italian');
  await enterPractice(page);
  const chapters = await dotChapters(page, ITALIAN);
  expect(chapters.length).toBeGreaterThan(0);
  expect(new Set(chapters)).toEqual(new Set(['g8f6']));
  await expect(page.getByTestId('chapter-name')).toHaveText('Two Knights Defense');
  await expect(page.getByTestId('chapter-progress')).toHaveText('0 of 13 lines learned');
  await expect(page.getByTestId('chapter-toggle')).toHaveAccessibleName(/^Chapter: Two Knights Defense\s*0 of 13 lines learned$/);
  // Punish has no chapters.
  await page.getByTestId('practice-kind-punish').click();
  await expect(page.getByTestId('chapter-toggle')).toHaveCount(0);
});

test('chapters: the picker lists the four chapters most played first; picking 3…Bc5 plans its lines at once, and the pick survives a reload', async ({ page }) => {
  await page.goto('/?seed=42#/italian');
  await enterPractice(page);
  await page.getByTestId('chapter-toggle').click();
  const options = page.getByTestId('chapter-option');
  await expect(options).toHaveText([
    /^Two Knights Defense 3…Nf6\s*0 of 13 lines$/,
    /^Classical Variation 3…Bc5\s*0 of 9 lines$/,
    /^Anti-Fried Liver Defense 3…h6\s*0 of 10 lines$/,
    /^Paris Defense 3…d6\s*0 of 5 lines$/,
  ]);
  await expect(options.first()).toHaveAttribute('aria-current', 'true');
  // Escape closes it and gives focus back.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('chapter-list')).toHaveCount(0);
  await expect(page.getByTestId('chapter-toggle')).toBeFocused();

  await page.getByTestId('chapter-toggle').click();
  await options.nth(1).click();
  await expect(page.getByTestId('chapter-list')).toHaveCount(0);
  await expect(page.getByTestId('chapter-name')).toHaveText('Classical Variation');
  await expect(page.getByTestId('chapter-progress')).toHaveText('0 of 9 lines learned');
  await expect.poll(async () => new Set(await dotChapters(page, ITALIAN))).toEqual(new Set(['f8c5']));
  await expect.poll(async () => JSON.parse((await stored(page)) ?? '{}').chapters?.italian?.id).toBe('f8c5');

  await page.reload();
  await enterPractice(page);
  await expect(page.getByTestId('chapter-name')).toHaveText('Classical Variation');
  expect(new Set(await dotChapters(page, ITALIAN))).toEqual(new Set(['f8c5']));
});

test('chapters: due lines in two chapters come first, grouped by chapter, then new lines from the current chapter; the picker shows the due counts', async ({ page }) => {
  const now = new Date(2026, 9, 5, 10, 0).getTime();
  // Two Classical lines and one Paris line played before, every move of them due today; the rest New.
  const [, classical, , paris] = chaptersOf(ITALIAN);
  const leaves = [classical.leafIds[0], paris.leafIds[0], classical.leafIds[1]];
  const keys = new Set(linesOf(ITALIAN).filter((l) => leaves.includes(l.leafId)).flatMap((l) => l.keys));
  const record = {
    version: 1,
    moves: Object.fromEntries([...keys].map((k) => [k, { state: 'learning', clean: 1, due: '2026-10-05', last: now - 86_400_000 }])),
  };
  const text = JSON.stringify(record);
  // The app's plan with ?seed=42 on that record: the fold of the step rule.
  const plan = planLines(newSession(), ITALIAN, parseProgress(text), now, mulberry32(42)).map((e) => chapterOf(ITALIAN, e.leafId));
  expect(plan.slice(0, 3).sort()).toEqual(['d7d6', 'f8c5', 'f8c5']);
  expect(plan[0] === plan[1] || plan[1] === plan[2]).toBe(true); // the two Classical lines together
  expect(plan.slice(3).every((c) => c === 'g8f6')).toBe(true);

  await page.clock.install({ time: now });
  await page.addInitScript((s) => {
    (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem('chess-tree:progress', s);
  }, text);
  await page.goto('/?seed=42#/italian');
  await enterPractice(page);
  expect(await dotChapters(page, ITALIAN)).toEqual(plan);
  await expect(page.getByTestId('chapter-name')).toHaveText('Two Knights Defense');
  await page.getByTestId('chapter-toggle').click();
  const dueOf = (keysOfChapter: string[]) => keysOfChapter.filter((k) => keys.has(k)).length;
  await expect(page.getByTestId('chapter-option').nth(1)).toHaveText(new RegExp(`2 of 9 lines · ${dueOf(classical.keys)} due$`));
  await expect(page.getByTestId('chapter-option').nth(3)).toHaveText(new RegExp(`1 of 5 lines · ${dueOf(paris.keys)} due$`));
  await expect(page.getByTestId('chapter-option').first()).toHaveText(/0 of 13 lines$/);
});

test('chapters as Black (the Sicilian): new lines from 2.Nf3, the most played of White’s replies', async ({ page }) => {
  await page.goto('/?seed=7#/learn/sicilian');
  await enterPractice(page);
  const [first] = chaptersOf(SICILIAN);
  expect(first.reply).toBe('2.Nf3');
  await expect(page.getByTestId('chapter-name')).toHaveText(first.name);
  await expect(page.getByTestId('chapter-progress')).toHaveText(`0 of ${first.leafIds.length} lines learned`);
  expect(new Set(await dotChapters(page, SICILIAN))).toEqual(new Set(['g1f3']));
  await page.getByTestId('chapter-toggle').click();
  await expect(page.getByTestId('chapter-option')).toHaveCount(chaptersOf(SICILIAN).length);
  await expect(page.getByTestId('chapter-option').nth(1)).toContainText('2.Bc4');
});

test('chapters at 390 × 844: the chapter has a row of its own in the header, the list opens on screen, and a pick works; no sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?seed=42#/italian');
  await enterPractice(page);
  const within = async (testId: string) => {
    const box = await page.getByTestId(testId).boundingBox();
    if (box === null) throw new Error(`${testId} is not rendered`);
    expect(box.x, `${testId} left`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `${testId} right`).toBeLessThanOrEqual(390);
  };
  for (const id of ['chapter-toggle', 'practice-kind-lines', 'practice-kind-punish']) await within(id);
  await page.getByTestId('chapter-toggle').click();
  await within('chapter-list');
  const sideways = () =>
    page.evaluate(() => {
      const g = globalThis as unknown as { innerWidth: number; document: { documentElement: { scrollWidth: number } } };
      return g.document.documentElement.scrollWidth > g.innerWidth;
    });
  expect(await sideways()).toBe(false);
  await page.getByTestId('chapter-option').nth(2).click();
  await expect(page.getByTestId('chapter-name')).toHaveText('Anti-Fried Liver Defense');
  await expect.poll(async () => new Set(await dotChapters(page, ITALIAN))).toEqual(new Set(['h7h6']));
  expect(await sideways()).toBe(false);
});
