import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { SCREENS } from './screens';

// ui-ux ticket 01 (chrome-walk R3): your side is a small king of your colour, not a bordered square that reads
// as an unchecked checkbox: in the study header's side chip, the bot game's header and Progress's side groups
// (the moves panel's material rows lost theirs in ticket 05).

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

// ui-ux 05: the material rows are "+2 ♞" with no side name or mark: the board faces you, the opponent's row is on
// top, and the captured pieces' colour says whose they are.
test("the moves panel's material rows carry no side mark", async ({ page }) => {
  await screen('explore').open(page);
  expect(await marks(page.getByTestId('material-black'))).toEqual([]);
  expect(await marks(page.getByTestId('material-white'))).toEqual([]);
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

// ui-ux 11: the bot game sits on Practice's shell; the bot's name above the board carries its king, and your side
// is the study header's chip.
test("the bot game: the bot's name carries its king, the header's side chip yours", async ({ page }) => {
  test.setTimeout(90_000);
  await screen('bot-game').open(page);
  expect(await marks(page.getByTestId('game-opponent'))).toEqual(['black']);
  expect(await marks(page.getByTestId('side-chip'))).toEqual(['white']);
  await noSwatch(page);
});
