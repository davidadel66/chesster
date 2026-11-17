import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { yourMoveKeys } from '../src/tree/annotations';
import { oneTree } from '../src/tree/types';
import type { OpeningTree } from '../src/tree/types';
import { DEFAULT_USER, installFakeSupabase } from './fakes/account';

// One-tree spec "Progress carried over" (ticket 03; ADR 0008): a record saved by the reverted six-level app
// (six-level ids, a `legacy` hold, a `level` field, bot games at six-level ids) loads with every Known move, in
// this browser and merged with the account's copy on sign-in; each opening it names is started at once, its
// mastery counted on the one tree; no screen shows a level; the saved record keeps the old fields empty.

const PROGRESS_KEY = 'chess-tree:progress';
const ITALIAN = JSON.parse(readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree;
const SCOTCH = JSON.parse(readFileSync(new URL('../src/data/scotch.tree.json', import.meta.url), 'utf8')) as OpeningTree;
/** Your moves in the Italian's one tree, and in the Scotch's. */
const K = yourMoveKeys(ITALIAN, oneTree(ITALIAN));
const S = yourMoveKeys(SCOTCH, oneTree(SCOTCH));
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

/** This browser's phase-2 record: Italian moves spread over three six-level ids; the hold names the Scotch. */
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
  legacy: { index: { scotch: { u1400: [K[3]] } }, punishIndex: {}, set: 'u1400' },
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

const known = (page: Page, opening: string) =>
  page.locator(`[data-testid="progress-opening"][data-opening="${opening}"]`).getByTestId('progress-known');
/** How many of `keys` the record's moves hold as Known. */
const knownOf = (moves: Record<string, { state: string }>, keys: string[]) => keys.filter((k) => moves[k]?.state === 'known').length;
const LOCAL_MOVES = localRecord().moves as Record<string, { state: string }>;
const ALL_MOVES = { ...LOCAL_MOVES, ...(remoteRecord().moves as Record<string, { state: string }>) };

test('a six-level record in this browser: its openings started at once, mastery on the one tree, no level shown, through a reload', async ({ page }) => {
  await installFakeSupabase(page);
  await storeLocal(page, JSON.stringify(localRecord()));
  await page.goto('/#/progress');
  await expect(page.getByTestId('progress-opening')).toHaveCount(2);
  await expect(known(page, 'italian')).toHaveText(`Known ${knownOf(LOCAL_MOVES, K)} of ${K.length}`);
  await expect(known(page, 'scotch')).toHaveText(`Known ${knownOf(LOCAL_MOVES, S)} of ${S.length}`);
  expect(knownOf(LOCAL_MOVES, K), 'fixture: five Known Italian moves').toBe(5);
  await expect(page.getByTestId('progress-page').getByText(/1400|1800|1000|level/i)).toHaveCount(0);
  // The pass rebuilt and saved: the stored record names no opening to rebuild, and keeps the old fields empty.
  const stored = await page.evaluate((key) => JSON.parse((globalThis as unknown as { localStorage: { getItem(k: string): string } }).localStorage.getItem(key)), PROGRESS_KEY);
  expect(stored.rebuild).toBeUndefined();
  expect([...stored.openingIndex.italian.moves].sort()).toEqual([...K].sort());
  expect(stored.index).toEqual({});
  expect(stored.punishIndex).toEqual({});
  expect(stored.celebrated.mastered).toEqual({});
  expect(stored.games['bot-1'].bandId).toBe('all');
  expect(stored.level).toBeUndefined();
  expect(stored.legacy).toBeUndefined();
  await page.reload();
  await expect(known(page, 'italian')).toHaveText(`Known 5 of ${K.length}`);
  await expect(known(page, 'scotch')).toHaveText(`Known ${knownOf(LOCAL_MOVES, S)} of ${S.length}`);
});

test('signed in, a six-level record here and on the account: merged, then rebuilt on the one tree, saved to the account, and Known after a reload', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: remoteRecord() });
  await storeLocal(page, JSON.stringify(localRecord()));
  await page.goto('/#/profile');
  await page.getByTestId('signin-google').click();
  await expect(page.getByTestId('profile-signed-in')).toBeVisible();
  const saved = () => fake.progress[DEFAULT_USER.id]?.record as Record<string, any> | undefined;
  // The merge is saved at once (still naming the account's openings to rebuild); the pass's save follows, debounced.
  await expect.poll(() => saved() !== undefined && saved()!.rebuild === undefined && saved()!.openingIndex?.italian?.moves?.length, { timeout: 10_000 }).toBe(K.length);
  const record = saved()!;
  expect(Object.keys(record.moves)).toHaveLength(8);
  expect(record.index).toEqual({});
  expect(Object.fromEntries(Object.entries(record.games).map(([id, g]) => [id, (g as { bandId: string }).bandId]))).toEqual({ 'bot-1': 'all', 'bot-2': 'all' });

  await page.goto('/#/progress');
  await expect(known(page, 'italian')).toHaveText(`Known ${knownOf(ALL_MOVES, K)} of ${K.length}`);
  expect(knownOf(ALL_MOVES, K), 'fixture: seven Known Italian moves').toBe(7);
  await page.reload();
  await expect(known(page, 'italian')).toHaveText(`Known 7 of ${K.length}`);
});
