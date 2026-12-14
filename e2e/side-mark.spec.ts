import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { SCREENS } from './screens';

// ui-ux ticket 01 (chrome-walk R3): your side is a small king of your colour, not a bordered square that reads
// as an unchecked checkbox: in the study header's side chip, the moves panel's material rows, the bot game's
// label rows and Progress's side groups.

const screen = (name: string) => SCREENS.find((s) => s.name === name)!;

/** The marks inside `scope`, as their sides in order; each is a hidden king picture. */
async function marks(scope: Locator): Promise<string[]> {
  const all = scope.locator('.side-mark');
  for (const mark of await all.all()) {
    await expect(mark).toHaveAttribute('aria-hidden', 'true');
    await expect(mark.locator('svg')).toHaveCount(1);
  }
  return all.evaluateAll((els) => els.map((el) => el.getAttribute('data-side') ?? ''));
}

const noSwatch = (page: Page) => expect(page.locator('.side-swatch'), 'the bordered square is gone').toHaveCount(0);

test('study header: "as White" with a white king, "as Black" with a black king', async ({ page }) => {
  await screen('explore').open(page);
  const chip = page.getByTestId('side-chip');
  await expect(chip).toHaveText('as White');
  expect(await marks(chip)).toEqual(['white']);
  await noSwatch(page);

  await page.goto('about:blank');
  await page.goto('/#/learn/sicilian');
  await expect(page.getByTestId('side-chip')).toHaveText('as Black');
  expect(await marks(page.getByTestId('side-chip'))).toEqual(['black']);
});

test("the moves panel's material rows carry each side's king", async ({ page }) => {
  await screen('explore').open(page);
  expect(await marks(page.getByTestId('material-black'))).toEqual(['black']);
  expect(await marks(page.getByTestId('material-white'))).toEqual(['white']);
  await noSwatch(page);
});

test("Progress: each side's group carries its king", async ({ page }) => {
  await screen('progress').open(page);
  const groups = page.getByTestId('progress-group');
  await expect(groups).toHaveCount(2);
  expect(await marks(groups.nth(0).locator('.progress-group-title'))).toEqual(['white']);
  expect(await marks(groups.nth(1).locator('.progress-group-title'))).toEqual(['black']);
  await noSwatch(page);
});

test("the bot game: the bot's row and yours carry each side's king", async ({ page }) => {
  test.setTimeout(90_000);
  await screen('bot-game').open(page);
  expect(await marks(page.locator('.practice-side'))).toEqual(['black', 'white']);
  await noSwatch(page);
});
