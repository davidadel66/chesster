import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { yourMoveKeys } from '../src/tree/annotations';
import type { OpeningTree } from '../src/tree/types';
import { DEFAULT_USER, installFakeSupabase } from './fakes/account';

// One-tree ticket 01 (spec "Ticket 01: the revert, keeping three pieces"; ADR 0008): a record saved by the
// reverted six-level app (phase 2 of auto-level: six-level ids, a `legacy` hold, a `level` field, bot games at
// six-level ids) loads in the three-level app with every Known move, in this browser and merged with the
// account's copy on sign-in.

const PROGRESS_KEY = 'chess-tree:progress';
const ITALIAN = JSON.parse(readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree;
const K = yourMoveKeys(ITALIAN, ITALIAN.bands.find((b) => b.bandId === 'u1400')!);
const DAY = 86_400_000;
const KNOWN = { state: 'known', clean: 3, due: '2099-01-01', last: Date.now() - DAY };
const LEARNING = { state: 'learning', clean: 1, due: '2099-01-01', last: Date.now() - DAY };

const BOT_GAME = {
  source: 'bot',
  playedAt: Date.now() - DAY,
  openingId: 'italian',
  side: 'white',
  bandId: 'u1000',
  result: 'win',
  inBookPlies: 6,
  leftFirst: 'opponent',
  atKey: null,
  atPly: null,
  playedSan: null,
  taughtSan: null,
  nodeId: null,
  needed: [],
  oobLoss: 30,
  oobBlunders: 0,
};

/** This browser's phase-2 record: Under 1400's moves spread over three six-level ids and the hold. */
const localRecord = () => ({
  version: 1,
  moves: { [K[0]]: KNOWN, [K[1]]: KNOWN, [K[2]]: KNOWN, [K[3]]: KNOWN, [K[4]]: KNOWN, [K[5]]: LEARNING },
  index: { italian: { '1000-1200': [K[0], K[1]], '1200-1400': [K[1], K[2]], '1600-1800': [K[4], K[5]] } },
  punishIndex: {},
  days: {},
  goal: 20,
  celebrated: { goalDay: null, mastered: { italian: ['1000-1200'] }, fullDay: null },
  lichess: null,
  chesscom: null,
  games: { 'bot-1': BOT_GAME },
  level: { set: '1200-1400', setAt: Date.now() - DAY, auto: '1000-1200' },
  legacy: { index: { italian: { u1400: [K[3]] } }, punishIndex: {}, set: 'u1400' },
});

/** The account's phase-2 record: two more Known moves, at Under 1000 and 1800+. */
const remoteRecord = () => ({
  ...localRecord(),
  moves: { [K[6]]: KNOWN, [K[7]]: KNOWN },
  index: { italian: { u1000: [K[6]], '1800plus': [K[7]] } },
  games: { 'bot-2': { ...BOT_GAME, playedAt: Date.now() - 2 * DAY, bandId: '1400-1600' } },
  level: { set: null, setAt: null, auto: '1800plus' },
  legacy: { index: {}, punishIndex: {}, set: null },
});

async function storeLocal(page: Page, text: string): Promise<void> {
  await page.addInitScript(
    ({ key, value }) => {
      const g = globalThis as unknown as { localStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void } };
      if (g.localStorage.getItem(key) === null) g.localStorage.setItem(key, value);
    },
    { key: PROGRESS_KEY, value: text },
  );
}

const known = (page: Page, band: string) =>
  page.locator(`[data-testid="progress-level"][data-opening="italian"][data-band="${band}"]`).getByTestId('progress-known');

test('a phase-2 record in this browser: Known moves at the old levels, through a reload', async ({ page }) => {
  await installFakeSupabase(page);
  await storeLocal(page, JSON.stringify(localRecord()));
  await page.goto('/#/progress');
  await expect(page.getByTestId('progress-opening')).toHaveCount(1);
  await expect(known(page, 'u1400')).toHaveText('Known 4 of 4');
  await expect(known(page, '1400-1800')).toHaveText('Known 1 of 2');
  await expect(known(page, '1800plus')).toHaveText('Not started');
  await page.reload();
  await expect(known(page, 'u1400')).toHaveText('Known 4 of 4');
  await expect(known(page, '1400-1800')).toHaveText('Known 1 of 2');
});

test('signed in, a phase-2 record here and on the account: merged at the old levels, saved, and Known after a reload', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: remoteRecord() });
  await storeLocal(page, JSON.stringify(localRecord()));
  await page.goto('/#/profile');
  await page.getByTestId('signin-google').click();
  await expect(page.getByTestId('profile-signed-in')).toBeVisible();
  const saved = () => fake.progress[DEFAULT_USER.id]?.record as Record<string, any> | undefined;
  await expect.poll(() => Object.keys(saved()?.moves ?? {}).length).toBe(8);
  const record = saved()!;
  expect(Object.keys(record.index.italian).sort()).toEqual(['1400-1800', '1800plus', 'u1400']);
  expect([...record.index.italian.u1400].sort()).toEqual([K[0], K[1], K[2], K[3], K[6]].sort());
  expect(Object.fromEntries(Object.entries(record.games).map(([id, g]) => [id, (g as { bandId: string }).bandId]))).toEqual({
    'bot-1': 'u1400',
    'bot-2': '1400-1800',
  });

  await page.goto('/#/progress');
  await expect(known(page, 'u1400')).toHaveText('Known 5 of 5');
  await expect(known(page, '1400-1800')).toHaveText('Known 1 of 2');
  await expect(known(page, '1800plus')).toHaveText('Known 1 of 1');
  await page.reload();
  await expect(known(page, 'u1400')).toHaveText('Known 5 of 5');
  await expect(known(page, '1800plus')).toHaveText('Known 1 of 1');
});
