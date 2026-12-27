import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mulberry32 } from '../src/drill';
import { AVAILABLE } from '../src/openings';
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

/** The plan's lines: the session list's rows at desktop width, the header's dots where the side panels are not. */
const planned = (page: Page) => page.locator('[data-testid="session-line"], [data-testid="plan-dot"]');

/** The chapter of each planned line, by its leaf id (expanding any collapsed accordion branches on desktop). */
async function planChapters(page: Page, tree: OpeningTree): Promise<(string | null)[]> {
  const collapsed = page.locator('[data-testid="chapter-branch"] > .chapter-branch-row > .chapter-branch-toggle[aria-expanded="false"]');
  while ((await collapsed.count()) > 0) {
    await collapsed.first().click();
  }
  const leaves = await planned(page).evaluateAll((els) => els.map((el) => el.getAttribute('data-leaf') ?? ''));
  return leaves.map((leafId) => chapterOf(tree, leafId));
}

async function enterPractice(page: Page): Promise<void> {
  await page.getByTestId('mode-practice').click();
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'true');
  await expect(planned(page).first()).toBeVisible();
}

/** The text a sighted reader sees in `el` (the visually hidden parts left out), whitespace collapsed. */
const shownText = (page: Page, selector: string): Promise<string> =>
  page.locator(selector).evaluate((el) => {
    const copy = el.cloneNode(true) as typeof el;
    for (const hidden of copy.querySelectorAll('.visually-hidden')) hidden.remove();
    return (copy.textContent ?? '').replace(/\s+/g, ' ').trim();
  });

const stored = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as { localStorage: { getItem(k: string): string | null } }).localStorage.getItem('chess-tree:progress'));

test('chapters: a fresh Italian session plans all 13 lines from the most played chapter only, and the header names it with its progress', async ({ page }) => {
  await page.goto('/?seed=42#/italian');
  await enterPractice(page);
  const chapters = await planChapters(page, ITALIAN);
  expect(chapters).toHaveLength(13);
  expect(new Set(chapters)).toEqual(new Set(['g8f6']));
  await expect(page.getByTestId('chapter-name')).toHaveText('Two Knights Defense');
  await expect(page.getByTestId('chapter-progress')).toHaveText('0 of 13 lines learned');
  await expect(page.getByTestId('chapter-toggle')).toHaveAccessibleName(/^Chapter: Two Knights Defense\s*0 of 13 lines learned$/);
  await expect(page.getByTestId('practice-kind-punish')).toHaveCount(0);
  await expect(page.getByTestId('practice-kind-masters')).toHaveCount(0);
});

test('the Practice header at 1440 carries only the line: the longest line name in the data in full, nothing overflowing; the chapter picker heads the chapter tree; no dots', async ({ page }) => {
  const [openingId, leafId, name] = AVAILABLE.flatMap((id) => [...lineNames(read(id))].map(([leaf, n]) => [id, leaf, displayName(n)] as const)).reduce(
    (a, b) => (b[2].length > a[2].length ? b : a),
  );
  expect(name, 'data: the longest line name of every opening').toBe('Accelerated London System · 4.Nf3 · 5.Bxd6');
  await page.goto(`/#/learn/${openingId}?node=${leafId}&mode=practice`);
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('practice-line-name')).toHaveText(name);
  // The row holds the name and nothing else: no family (it would repeat the chapter), no picker, no dots.
  expect(await shownText(page, '.practice-head')).toBe(name);
  await expect(page.locator('.practice-head [data-testid="chapter-toggle"]')).toHaveCount(0);
  await expect(page.getByTestId('plan-dots')).toHaveCount(0);
  // In full: not cut, not overflowing the header, the header no wider than the board.
  const fits = await page.evaluate(() => {
    const d = (globalThis as unknown as { document: { querySelector(s: string): { scrollWidth: number; clientWidth: number; getBoundingClientRect(): { left: number; right: number } } } }).document;
    const [title, head, board] = ['[data-testid="practice-line-name"]', '.practice-head', '.practice-board'].map((s) => d.querySelector(s));
    const [t, h, b] = [title, head, board].map((el) => el.getBoundingClientRect());
    return { title: title.scrollWidth <= title.clientWidth, head: head.scrollWidth <= head.clientWidth, inside: t.left >= h.left && t.right <= h.right, width: h.right <= b.right + 1 && h.left >= b.left - 1 };
  });
  expect(fits).toEqual({ title: true, head: true, inside: true, width: true });
  // The chapter is the session's scope: its picker heads the chapter tree (no "Session" heading).
  const session = page.getByTestId('practice-session');
  await expect(session.getByTestId('chapter-toggle')).toBeVisible();
  await expect(session.locator('h3')).toHaveCount(0);
  const [toggle, tree] = [await session.getByTestId('chapter-toggle').boundingBox(), await session.getByTestId('chapter-tree').boundingBox()];
  expect(toggle!.y + toggle!.height, 'the picker is above the chapter tree').toBeLessThanOrEqual(tree!.y);
  if (process.env.HEADER_SHOTS) await page.screenshot({ path: `${process.env.HEADER_SHOTS}/longest-name-1440.png` });
});

test('the line\'s family is shown only when it is not the chapter: the Fritz Variation (Two Knights Defense) in the Two Knights chapter has none; the Polerio lines keep theirs', async ({ page }) => {
  const leafOf = (shown: string) => [...lineNames(ITALIAN)].find(([, n]) => displayName(n) === shown)![0];
  await page.goto(`/#/learn/italian?node=${leafOf('Fritz Variation')}&mode=practice`);
  await expect(page.getByTestId('practice-line-name')).toHaveText('Fritz Variation');
  await expect(page.getByTestId('chapter-name')).toHaveText('Two Knights Defense');
  await expect(page.getByTestId('practice-line-context')).toHaveCount(0);
  await page.goto(`/#/learn/italian?node=${leafOf('Bogoljubow Variation · 8…Bb7')}&mode=practice`);
  await expect(page.getByTestId('practice-line-name')).toHaveText('Bogoljubow Variation · 8…Bb7');
  await expect(page.getByTestId('practice-line-context')).toHaveText('Polerio Defense');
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
  // It opens in the session panel, on screen.
  const listBox = await page.getByTestId('chapter-list').boundingBox();
  expect(listBox!.x + listBox!.width, 'the list is on screen').toBeLessThanOrEqual(1440);
  await expect(page.getByTestId('practice-session').getByTestId('chapter-list')).toBeVisible();
  if (process.env.HEADER_SHOTS) await page.screenshot({ path: `${process.env.HEADER_SHOTS}/picker-open-1440.png` });
  // Escape closes it and gives focus back.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('chapter-list')).toHaveCount(0);
  await expect(page.getByTestId('chapter-toggle')).toBeFocused();

  await page.getByTestId('chapter-toggle').click();
  await options.nth(1).click();
  await expect(page.getByTestId('chapter-list')).toHaveCount(0);
  await expect(page.getByTestId('chapter-name')).toHaveText('Classical Variation');
  await expect(page.getByTestId('chapter-progress')).toHaveText('0 of 9 lines learned');
  await expect.poll(async () => new Set(await planChapters(page, ITALIAN))).toEqual(new Set(['f8c5']));
  await expect.poll(async () => JSON.parse((await stored(page)) ?? '{}').chapters?.italian?.id).toBe('f8c5');

  await page.reload();
  await enterPractice(page);
  await expect(page.getByTestId('chapter-name')).toHaveText('Classical Variation');
  expect(new Set(await planChapters(page, ITALIAN))).toEqual(new Set(['f8c5']));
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
  // The app's plan with ?seed=42 on that record: 3 due lines grouped by chapter + all 13 Two Knights lines = 16 lines.
  const planEntries = planLines(newSession(), ITALIAN, parseProgress(text), now, mulberry32(42));
  const plan = planEntries.map((e) => chapterOf(ITALIAN, e.leafId));
  expect(plan).toHaveLength(16);
  expect(plan.slice(0, 3).sort()).toEqual(['d7d6', 'f8c5', 'f8c5']);
  expect(plan[0] === plan[1] || plan[1] === plan[2]).toBe(true); // the two Classical lines together
  expect(plan.slice(3).every((c) => c === 'g8f6')).toBe(true);

  await page.clock.install({ time: now });
  await page.addInitScript((s) => {
    (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem('chess-tree:progress', s);
  }, text);
  await page.goto('/?seed=42#/italian');
  await enterPractice(page);
  await expect(page.getByTestId('chapter-name')).toHaveText('Two Knights Defense');
  await page.getByTestId('chapter-toggle').click();
  const dueOf = (keysOfChapter: string[]) => keysOfChapter.filter((k) => keys.has(k)).length;
  await expect(page.getByTestId('chapter-option').nth(1)).toHaveText(new RegExp(`2 of 9 lines · ${dueOf(classical.keys)} due$`));
  await expect(page.getByTestId('chapter-option').nth(3)).toHaveText(new RegExp(`1 of 5 lines · ${dueOf(paris.keys)} due$`));
  await expect(page.getByTestId('chapter-option').first()).toHaveText(/0 of 13 lines$/);
  await page.keyboard.press('Escape');

  // Verify the served sequence follows the plan: the 3 due lines grouped by chapter, then Two Knights.
  for (let i = 0; i < 4; i++) {
    const active = page.locator('[data-testid="session-line"][data-state="now"]');
    await expect(active).toHaveAttribute('data-leaf', planEntries[i].leafId);
    if (i < 3) await page.getByTestId('practice-skip').click();
  }
});

test('chapters as Black (the Sicilian): new lines from 2.Nf3, the most played of White’s replies', async ({ page }) => {
  await page.goto('/?seed=7#/learn/sicilian');
  await enterPractice(page);
  const [first] = chaptersOf(SICILIAN);
  expect(first.reply).toBe('2.Nf3');
  await expect(page.getByTestId('chapter-name')).toHaveText(first.name);
  await expect(page.getByTestId('chapter-progress')).toHaveText(`0 of ${first.leafIds.length} lines learned`);
  expect(new Set(await planChapters(page, SICILIAN))).toEqual(new Set(['g1f3']));
  await page.getByTestId('chapter-toggle').click();
  await expect(page.getByTestId('chapter-option')).toHaveCount(chaptersOf(SICILIAN).length);
  await expect(page.getByTestId('chapter-option').nth(1)).toContainText('2.Bc4');
});

test('chapters at 390 × 844 (ui-ux 19): under the line name only the dots; the name opens the sheet, whose list has every chapter and the chapter tree on screen, and a pick works; no sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?seed=42#/italian');
  await enterPractice(page);
  await expect(page.getByTestId('practice-session')).toHaveCount(0);
  await expect(page.getByTestId('chapter-toggle'), 'the chapter is in the sheet').toHaveCount(0);
  const [name, dots] = await Promise.all(['practice-line-name', 'plan-dots'].map((id) => page.getByTestId(id).boundingBox()));
  expect(dots!.y, 'the dots under the name').toBeGreaterThanOrEqual(name!.y + name!.height - 1);
  if (process.env.HEADER_SHOTS) await page.screenshot({ path: `${process.env.HEADER_SHOTS}/phone-390.png` });
  const within = async (testId: string) => {
    const box = await page.getByTestId(testId).boundingBox();
    if (box === null) throw new Error(`${testId} is not rendered`);
    expect(box.x, `${testId} left`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `${testId} right`).toBeLessThanOrEqual(390);
  };
  await page.getByTestId('practice-line-name').getByRole('button').click();
  for (const id of ['chapter-list', 'chapter-tree', 'chapter-map-open']) await within(id);
  await expect(page.getByTestId('chapter-option')).toHaveCount(chaptersOf(ITALIAN).length);
  if (process.env.HEADER_SHOTS) await page.screenshot({ path: `${process.env.HEADER_SHOTS}/phone-390-picker-open.png` });
  const sideways = () =>
    page.evaluate(() => {
      const g = globalThis as unknown as { innerWidth: number; document: { documentElement: { scrollWidth: number } } };
      return g.document.documentElement.scrollWidth > g.innerWidth;
    });
  expect(await sideways()).toBe(false);
  await page.getByTestId('chapter-option').nth(2).click();
  await expect(page.getByTestId('session-sheet')).toHaveCount(0);
  await expect.poll(async () => new Set(await planChapters(page, ITALIAN))).toEqual(new Set(['h7h6']));
  await page.getByTestId('practice-line-name').getByRole('button').click();
  await expect(page.getByTestId('chapter-option').nth(2)).toHaveAttribute('aria-current', 'true');
  await expect(page.getByTestId('chapter-option').nth(2)).toContainText('Anti-Fried Liver Defense');
  expect(await sideways()).toBe(false);
});
