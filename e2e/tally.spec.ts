import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { DEFAULT_USER, installFakeSupabase, presetSignedIn } from './fakes/account';
import type { FakeState } from './fakes/account';

// The day tally across page loads while signed in: each load merges the browser's record with the account's and
// saves the merge to both, so the merge must not add a day to itself (it once did: 11, 22, … 45056), and a
// record already inflated reads repaired. Supabase is the fake in e2e/fakes/account.ts.

const PROGRESS_KEY = 'chess-tree:progress';
const DAY0 = new Date(2026, 9, 6, 10, 0).getTime();
const TODAY = '2026-10-06';
const YESTERDAY = '2026-10-05';
const UNWRITTEN = 'unwritten';

type Days = Record<string, { reviews: number; goal: number; punishes?: number; games?: number }>;

/** 20 moves in Learning: 7 reviewed today (due tomorrow), 13 reviewed yesterday and due today. */
const moves = Object.fromEntries(
  Array.from({ length: 20 }, (_, i) => [
    `m|${i}`,
    i < 7 ? { state: 'learning', clean: 1, due: '2026-10-07', last: DAY0 - 3_600_000 } : { state: 'learning', clean: 1, due: TODAY, last: DAY0 - 86_400_000 },
  ]),
);
const record = (days: Days) => ({ version: 1, moves, openingIndex: { italian: { moves: Object.keys(moves), punishes: [] } }, days, goal: 20 });

async function storeLocal(page: Page, text: string): Promise<void> {
  await page.addInitScript(
    ({ key, value }) => {
      const g = globalThis as unknown as { localStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void } };
      if (g.localStorage.getItem(key) === null) g.localStorage.setItem(key, value);
    },
    { key: PROGRESS_KEY, value: text },
  );
}

const accountRow = (fake: FakeState) => fake.progress[DEFAULT_USER.id];
const accountDays = (fake: FakeState) => (accountRow(fake).record as { days: Days }).days;
const localDays = (page: Page) => page.evaluate((key) => (JSON.parse(localStorage.getItem(key) ?? '{}') as { days: Days }).days, PROGRESS_KEY);

/** Waits until this load's merge has been saved to the account (the row is written after the merge). */
async function merged(fake: FakeState): Promise<void> {
  await expect.poll(() => accountRow(fake).updated_at, 'the merge is saved to the account').not.toBe(UNWRITTEN);
}

async function signedInWith(page: Page, days: Days): Promise<FakeState> {
  const fake = await installFakeSupabase(page, { remote: record(days) });
  accountRow(fake).updated_at = UNWRITTEN;
  await presetSignedIn(page, fake);
  await storeLocal(page, JSON.stringify(record(days)));
  await page.clock.install({ time: DAY0 });
  return fake;
}

test('signed in, the same day in the browser and the account: the tally stays the same through three reloads', async ({ page }) => {
  const day = { reviews: 11, goal: 20, punishes: 2, games: 1 };
  const fake = await signedInWith(page, { [TODAY]: day });
  await page.goto('/#/progress');
  for (let load = 0; load <= 3; load++) {
    if (load > 0) {
      accountRow(fake).updated_at = UNWRITTEN;
      await page.reload();
    }
    await merged(fake);
    await expect(page.getByTestId('progress-tally'), `load ${load}`).toHaveText('11 of 20 reviews today');
    expect(accountDays(fake)[TODAY], `the account after load ${load}`).toEqual(day);
    expect((await localDays(page))[TODAY], `the browser after load ${load}`).toEqual(day);
  }
});

test('an inflated record reads repaired, in the browser and in the account: 45056 of 20 is 20 of 20, goal met, the streak kept', async ({ page }) => {
  const fake = await signedInWith(page, { [YESTERDAY]: { reviews: 3 * 2 ** 30, goal: 20 }, [TODAY]: { reviews: 45056, goal: 20 } });
  await page.goto('/#/progress');
  await merged(fake);
  await expect(page.getByTestId('progress-tally')).toHaveText('20 of 20 reviews today · goal met');
  await expect(page.getByTestId('progress-today')).toHaveAttribute('data-met', 'true');
  await expect(page.getByTestId('progress-streak')).toHaveText('2-day streak');
  await expect(page.getByTestId('progress-due-total')).toContainText('13');
  expect(accountDays(fake)).toEqual({ [YESTERDAY]: { reviews: 20, goal: 20 }, [TODAY]: { reviews: 20, goal: 20 } });
  expect(await localDays(page)).toEqual({ [YESTERDAY]: { reviews: 20, goal: 20 }, [TODAY]: { reviews: 20, goal: 20 } });
});
