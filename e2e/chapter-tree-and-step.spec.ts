import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { displayName, lineNames } from '../src/practice/names';
import { oneTree } from '../src/tree/types';
import { installFakeSupabase } from './fakes/account';
import { clickMove, movesPlayed, openPractice, status, treeOf, yourMoveAfter } from './practice';

// Coverage for full-chapter Practice sessions, interactive ChapterTree, 2D ChapterMapDialog,
// and Practice history step-back / step-forward controls & timer pausing.

const TREE = treeOf('italian');
const BAND = oneTree(TREE);
const NAMES = lineNames(TREE);
const WAIT = { timeout: 15_000 };

/** White's book moves unique to Two Knights Defense that must NEVER be spoiled in ChapterTree / ChapterMapDialog. */
const LEARNER_SPOILERS = ['Ng5', 'Nxf7', 'Qf3', 'Bb5+', 'exd5'];

const blur = (page: Page) =>
  page.evaluate(() => ((globalThis as unknown as { document: { activeElement: { blur?: () => void } | null } }).document.activeElement?.blur?.()));

test('full-chapter Two Knights session: accordion ChapterTree expands active subline, all 13 lines reachable with zero learner-move spoilers, and no Punish/Masters tabs', async ({ page }) => {
  await openPractice(page);

  await expect(page.getByTestId('chapter-name')).toHaveText('Two Knights Defense');
  await expect(page.getByTestId('chapter-progress')).toHaveText('0 of 13 lines learned');
  await expect(page.getByTestId('practice-kind-lines')).toHaveCount(0);
  await expect(page.getByTestId('practice-kind-punish')).toHaveCount(0);
  await expect(page.getByTestId('practice-kind-masters')).toHaveCount(0);
  await expect(page.getByTestId('practice-learn-more')).toHaveCount(0);

  const tree = page.getByTestId('chapter-tree');
  await expect(tree).toBeVisible();
  await expect(tree.getByTestId('chapter-breadcrumb')).toBeVisible();

  // Smart accordion: active subline group (Fried Liver Attack) starts expanded while inactive sibling (Polerio Defense) starts collapsed.
  const branches = tree.getByTestId('chapter-branch');
  await expect(branches).toHaveCount(2);
  await expect(branches.nth(0).locator(':scope > .chapter-branch-row > .chapter-branch-toggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(branches.nth(1).locator(':scope > .chapter-branch-row > .chapter-branch-toggle')).toHaveAttribute('aria-expanded', 'false');
  await expect(tree.getByTestId('session-line')).toHaveCount(6); // 4 Fried Liver + Fritz + Traxler

  // Expanding the sibling subline group reveals all 13 lines of Two Knights Defense (1 now, 12 next).
  await branches.nth(1).locator(':scope > .chapter-branch-row > .chapter-branch-toggle').click();
  await expect(branches.nth(1).locator(':scope > .chapter-branch-row > .chapter-branch-toggle')).toHaveAttribute('aria-expanded', 'true');
  const leaves = tree.getByTestId('session-line');
  await expect(leaves).toHaveCount(13);
  await expect(tree.locator('[data-testid="session-line"][data-state="now"]')).toHaveCount(1);
  await expect(tree.locator('[data-testid="session-line"][data-state="next"]')).toHaveCount(12);

  // Every visible move label in ChapterTree is an opponent move (Black's "N…") — zero White learner moves spoiled.
  const moveLabels = await tree.locator('.chapter-node-moves').allTextContents();
  expect(moveLabels.length).toBeGreaterThan(0);
  for (const label of moveLabels) {
    for (const part of label.split(' · ')) {
      expect(part, `opponent move only: ${label}`).toMatch(/^\d+…/);
    }
  }
  const treeDump = await tree.evaluate((el) => {
    const texts: string[] = [el.textContent ?? ''];
    for (const node of el.querySelectorAll('[title], [aria-label]')) {
      texts.push(node.getAttribute('title') ?? '', node.getAttribute('aria-label') ?? '');
    }
    return texts.join('\n');
  });
  for (const spoiler of LEARNER_SPOILERS) {
    expect(treeDump, `ChapterTree never spoils ${spoiler}`).not.toContain(spoiler);
  }
});

test('ChapterTree interactions: accordion collapse/expand, breadcrumb updates on leaf jump, quiet Focus pill, and scoping/clearing a branch subtree', async ({ page }) => {
  await openPractice(page);

  const tree = page.getByTestId('chapter-tree');
  const branches = tree.getByTestId('chapter-branch');
  await expect(branches).toHaveCount(2);

  // Active subline starts expanded, inactive sibling starts collapsed.
  const activeBranch = branches.nth(0);
  const siblingBranch = branches.nth(1);
  const activeToggle = activeBranch.locator(':scope > .chapter-branch-row > .chapter-branch-toggle');
  const siblingToggle = siblingBranch.locator(':scope > .chapter-branch-row > .chapter-branch-toggle');
  await expect(activeToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(siblingToggle).toHaveAttribute('aria-expanded', 'false');

  // Quiet Focus pill is hidden at rest (opacity: 0) on desktop and appears cleanly on hover.
  const scopeBtn = activeBranch.locator(':scope > .chapter-branch-row > [data-testid="chapter-branch-scope"]');
  await expect(scopeBtn).toHaveText('Focus');
  const restOpacity = await scopeBtn.evaluate((el) => (globalThis as unknown as { getComputedStyle(n: unknown): { opacity: string } }).getComputedStyle(el).opacity);
  expect(Number(restOpacity), 'Focus pill hidden at rest').toBe(0);
  await activeBranch.locator(':scope > .chapter-branch-row').hover();
  await expect
    .poll(async () => Number(await scopeBtn.evaluate((el) => (globalThis as unknown as { getComputedStyle(n: unknown): { opacity: string } }).getComputedStyle(el).opacity)))
    .toBe(1);

  // Manual toggle expands and collapses sibling branch cleanly without disturbing active line.
  await siblingToggle.click();
  await expect(siblingToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(tree.getByTestId('session-line')).toHaveCount(13);
  await siblingToggle.click();
  await expect(siblingToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(tree.getByTestId('session-line')).toHaveCount(6);

  // Re-expand Polerio Defense and click 8…Bb7: active line jumps, breadcrumb updates, and Fried Liver auto-collapses.
  const initialLeafId = await tree.locator('[data-testid="session-line"][data-state="now"]').getAttribute('data-leaf');
  await siblingToggle.click();
  await expect(siblingToggle).toHaveAttribute('aria-expanded', 'true');
  const bb7LeafId = 'g8f6.f3g5.d7d5.e4d5.c6a5.c4b5.c7c6.d5c6.b7c6.d1f3.c8b7.b5a4';
  const targetLeaf = tree.locator(`[data-testid="session-line"][data-leaf="${bb7LeafId}"]`);
  expect(bb7LeafId).not.toBe(initialLeafId);

  await targetLeaf.getByRole('button').click();
  await expect(targetLeaf).toHaveAttribute('data-state', 'now');
  await expect(targetLeaf.getByRole('button')).toHaveAttribute('aria-current', 'step');
  await expect(page.getByTestId('practice-line-name')).toHaveText(displayName(NAMES.get(bb7LeafId)!));
  const segs = await tree.getByTestId('chapter-breadcrumb').locator('.chapter-breadcrumb-seg').allTextContents();
  expect(segs.join(' › ')).toBe('Polerio Defense › 6…c6 › 7…bxc6');
  await expect(activeToggle, 'old subline auto-collapses when switching sublines').toHaveAttribute('aria-expanded', 'false');
  await expect(siblingToggle, 'new active subline stays expanded').toHaveAttribute('aria-expanded', 'true');

  // Manual toggle on the now-active Polerio Defense collapses and re-expands cleanly.
  await siblingToggle.click();
  await expect(siblingToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(tree.getByTestId('session-line')).toHaveCount(2); // Fritz + Traxler
  await siblingToggle.click();
  await expect(siblingToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(tree.getByTestId('session-line')).toHaveCount(9); // 7 Polerio + Fritz + Traxler

  // Branch scoping: click Focus on Fried Liver Attack -> auto-expands & scopes Fried Liver, dims other sublines, then clears.
  const scopedBranchId = (await activeBranch.getAttribute('data-node-id'))!;
  await activeBranch.locator(':scope > .chapter-branch-row').hover();
  await scopeBtn.click();
  await expect(tree.getByTestId('chapter-scope')).toBeVisible();
  await expect(activeBranch).toHaveAttribute('data-scoped', 'true');
  await expect(activeToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(scopeBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(scopeBtn).toHaveText('Focused');
  await expect(siblingBranch).toHaveAttribute('data-dim', 'true');
  const scopedLeaves = await activeBranch.getByTestId('session-line').evaluateAll((els) => els.map((el) => el.getAttribute('data-leaf')!));
  expect(scopedLeaves).toHaveLength(4);
  const activeInScope = await tree.locator('[data-testid="session-line"][data-state="now"]').getAttribute('data-leaf');
  expect(scopedLeaves, 'active line is inside the scoped branch').toContain(activeInScope);

  // Clear scope returns to all chapter lines with nothing dimmed.
  await tree.getByTestId('chapter-scope-clear').click();
  await expect(tree.getByTestId('chapter-scope')).toHaveCount(0);
  await expect(tree.locator('[data-dim="true"]')).toHaveCount(0);
  await expect(tree.locator(`[data-testid="chapter-branch"][data-node-id="${scopedBranchId}"]`)).not.toHaveAttribute('data-scoped');
});

test('ChapterMapDialog: opens 2D tree map with branches/leaves and zero spoilers, clicking a leaf jumps and closes, Esc closes and restores focus', async ({ page }) => {
  await openPractice(page);

  const openBtn = page.getByTestId('chapter-map-open');
  await openBtn.click();
  const dialog = page.getByTestId('chapter-map-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('chapter-map-root')).toBeVisible();
  expect(await dialog.getByTestId('chapter-map-branch').count()).toBeGreaterThan(0);
  await expect(dialog.getByTestId('chapter-map-leaf')).toHaveCount(13);
  expect(await dialog.locator('.chapter-map-edge').count()).toBeGreaterThanOrEqual(13);

  // Zero learner-move spoilers inside the 2D map dialog.
  const mapDump = await dialog.evaluate((el) => {
    const texts: string[] = [el.textContent ?? ''];
    for (const node of el.querySelectorAll('[title], [aria-label]')) {
      texts.push(node.getAttribute('title') ?? '', node.getAttribute('aria-label') ?? '');
    }
    return texts.join('\n');
  });
  for (const spoiler of LEARNER_SPOILERS) {
    expect(mapDump, `ChapterMapDialog never spoils ${spoiler}`).not.toContain(spoiler);
  }

  // Escape closes and returns focus to the Map trigger button.
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(openBtn).toBeFocused();

  // Reopen and click a non-active leaf: jumps directly to that line and closes the dialog.
  await openBtn.click();
  await expect(dialog).toBeVisible();
  const otherLeaf = dialog.locator('[data-testid="chapter-map-leaf"][data-state="next"]').last();
  const targetLeafId = (await otherLeaf.getAttribute('data-leaf'))!;
  await otherLeaf.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(`[data-testid="session-line"][data-leaf="${targetLeafId}"]`)).toHaveAttribute('data-state', 'now');
  await expect(page.getByTestId('practice-line-name')).toHaveText(displayName(NAMES.get(targetLeafId)!));

  // Reopen, click a branch to scope, then clear via dialog's All lines button.
  await openBtn.click();
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('chapter-map-branch').first().click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('chapter-scope')).toBeVisible();

  await openBtn.click();
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('chapter-map-clear-scope').click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('chapter-scope')).toHaveCount(0);
});

test('step-back and step-forward controls: buttons and ← / → / Home / End / Esc navigate played moves, disable hints/dragging while reviewing, and Back to live resumes', async ({ page }) => {
  await openPractice(page);

  const backBtn = page.getByTestId('practice-step-back');
  const fwdBtn = page.getByTestId('practice-step-forward');
  const reviewing = page.getByTestId('practice-reviewing');

  // At ply 0 both step buttons are disabled.
  await expect(backBtn).toBeDisabled();
  await expect(fwdBtn).toBeDisabled();

  // Play two moves by hand (4 plies total: 1.e4 e5 2.Nf3 Nc6).
  for (let i = 0; i < 2; i++) {
    const moves = await movesPlayed(page);
    await clickMove(page, yourMoveAfter(TREE, BAND, moves));
    await expect.poll(async () => (await movesPlayed(page)).length, WAIT).toBe(moves.length + 2);
    await expect(status(page)).toHaveText('Your move', WAIT);
  }
  await expect(backBtn).toBeEnabled();
  await expect(fwdBtn).toBeDisabled();
  // At ply 4 Black's knight is on c6.
  await expect(page.locator('.practice-board [data-square="c6"] [data-piece="bN"]')).toHaveCount(1);

  // Click Step back: ply 3 (2.Nf3), board shows Black's knight back on b8, Hint disabled, dragging disabled.
  await backBtn.click();
  await expect(reviewing).toContainText('2.Nf3 · Move 3 of 4');
  await expect(page.locator('.practice-board')).toHaveAttribute('data-reviewing', 'true');
  await expect(page.locator('.practice-board [data-square="b8"] [data-piece="bN"]')).toHaveCount(1);
  await expect(page.locator('.practice-board [data-square="c6"] [data-piece="bN"]')).toHaveCount(0);
  await expect(page.getByTestId('practice-hint')).toBeDisabled();
  await expect(fwdBtn).toBeEnabled();
  await expect(page.locator('[data-testid="practice-this-line"] [data-testid="drill-move"]').nth(2)).toHaveAttribute('aria-current', 'step');
  await expect(page.locator('[data-testid="practice-this-line"] [data-testid="drill-move"]').nth(3)).toHaveAttribute('data-ahead', 'true');
  // Pieces cannot be dragged while reviewing history.
  const canDrag = await page.locator('.practice-board [aria-roledescription="draggable"]').first().getAttribute('aria-disabled');
  expect(canDrag).toBe('true');

  // Click Step forward: returns to live ply 4.
  await fwdBtn.click();
  await expect(reviewing).toHaveCount(0);
  await expect(fwdBtn).toBeDisabled();
  await expect(page.getByTestId('practice-hint')).toBeEnabled();
  await expect(page.locator('.practice-board [data-square="c6"] [data-piece="bN"]')).toHaveCount(1);

  // Keyboard navigation: ArrowLeft, Home, ArrowRight, End, and Escape.
  await blur(page);
  await page.keyboard.press('ArrowLeft');
  await expect(reviewing).toContainText('2.Nf3 · Move 3 of 4');
  await page.keyboard.press('Home');
  await expect(reviewing).toContainText('Start position · 0 of 4');
  await expect(backBtn).toBeDisabled();
  await page.keyboard.press('ArrowRight');
  await expect(reviewing).toContainText('1.e4 · Move 1 of 4');
  await page.keyboard.press('End');
  await expect(reviewing).toHaveCount(0);

  await page.keyboard.press('ArrowLeft');
  await expect(reviewing).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(reviewing).toHaveCount(0);

  // Back to live button also exits history review and allows playing the next move cleanly.
  await page.keyboard.press('ArrowLeft');
  await expect(reviewing).toBeVisible();
  await page.getByTestId('practice-back-live').click();
  await expect(reviewing).toHaveCount(0);
  const moves = await movesPlayed(page);
  await clickMove(page, yourMoveAfter(TREE, BAND, moves));
  await expect.poll(async () => (await movesPlayed(page)).length, WAIT).toBeGreaterThan(moves.length);
});

test('step-back pauses auto-advance at line end and fast replay on the next line; Back to live resumes both', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 9, 5, 10, 0).getTime() });
  await installFakeSupabase(page);
  await page.goto('/?seed=42#/learn/italian?mode=practice');
  await expect(status(page)).toHaveText('Your move', WAIT);

  // Play Line 1 to completion (advancing virtual clock for opponent replies).
  for (let k = 0; k < 20; k++) {
    const s = (await status(page).textContent())?.trim();
    if (s === 'Line complete!') break;
    if (s === 'Your move') {
      const moves = await movesPlayed(page);
      await clickMove(page, yourMoveAfter(TREE, BAND, moves));
    }
    await page.clock.runFor(600);
  }
  await expect(status(page)).toHaveText('Line complete!');
  await expect(page.getByTestId('practice-line-no')).toHaveText('Line 1');

  // Step back while auto-advance is armed: timer pauses indefinitely while reviewing.
  await blur(page);
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('practice-reviewing')).toBeVisible();
  await page.clock.runFor(5_000);
  await expect(page.getByTestId('practice-line-no'), 'auto-advance paused while reviewing').toHaveText('Line 1');

  // Back to live resumes auto-advance → Line 2 begins replaying.
  await page.getByTestId('practice-back-live').click();
  await expect(page.getByTestId('practice-reviewing')).toHaveCount(0);
  await page.clock.runFor(2_300);
  await expect(page.getByTestId('practice-line-no')).toHaveText('Line 2');
  await expect(status(page)).toHaveText('Replaying…');

  // Let 2 plies replay, then step back: replay pauses cleanly while reviewing.
  await page.clock.runFor(800);
  const pliesBeforePause = (await movesPlayed(page)).length;
  expect(pliesBeforePause, 'replay played at least 1 ply').toBeGreaterThanOrEqual(1);
  await blur(page);
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('practice-reviewing')).toBeVisible();
  await page.clock.runFor(5_000);
  expect((await movesPlayed(page)).length, 'replay paused while reviewing').toBe(pliesBeforePause);

  // Back to live resumes replay until Your move.
  await page.getByTestId('practice-back-live').click();
  await expect(page.getByTestId('practice-reviewing')).toHaveCount(0);
  for (let i = 0; i < 20; i++) {
    if ((await status(page).textContent())?.trim() === 'Your move') break;
    await page.clock.runFor(400);
  }
  await expect(status(page)).toHaveText('Your move');
});
