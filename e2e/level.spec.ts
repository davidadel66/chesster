import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { BandId } from '../src/openings';
import type { OpeningTree } from '../src/tree/types';
import { DEFAULT_USER, installFakeSupabase, presetSignedIn } from './fakes/account';
import type { FakeGame } from './fakes/account';

// Auto-level ticket 02: the study app opens at your level, and the label sets it ("{level} · Auto" while Auto
// picks). Your level comes from the account's games (the fake Supabase seeds them), else from your record.

const PROGRESS_KEY = 'chess-tree:progress';
const ITALIAN = JSON.parse(readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree;
const bandOf = (id: BandId) => ITALIAN.bands.find((b) => b.bandId === id)!;
const DAY = 86_400_000;

/** A stored game of yours: site, speed and your rating as White, `daysAgo` days back. */
function siteGame(platform: 'lichess' | 'chesscom', speed: string, rating: number, daysAgo: number, id = `${platform}-${daysAgo}`): FakeGame {
  return {
    id,
    platform,
    summary: {
      source: platform,
      playedAt: Date.now() - daysAgo * DAY,
      openingId: 'italian',
      side: 'white',
      bandId: '1000-1200',
      result: 'win',
      inBookPlies: 4,
      leftFirst: 'opponent',
      atKey: null,
      atPly: null,
      playedSan: null,
      taughtSan: null,
      nodeId: null,
      needed: [],
      speed,
      clock: '600+0',
      ratings: { white: rating, black: 1500 },
    },
  };
}

const chip = (page: Page) => page.getByTestId('band-menu');
const nodeIds = (page: Page) =>
  page.getByTestId('tree-node').evaluateAll((els) => els.map((e) => e.getAttribute('data-node-id') ?? '').sort());

/** The Italian's Explore shows `bandId`'s tree: its root and the root's children. */
async function expectTree(page: Page, bandId: BandId): Promise<void> {
  await expect.poll(() => nodeIds(page), { message: `the ${bandId} tree` }).toEqual(['root', ...bandOf(bandId).nodes.root.children].sort());
}

async function openItalian(page: Page, query = ''): Promise<void> {
  await page.goto('about:blank');
  await page.goto(`/#/learn/italian${query}`);
  await expect(page.getByTestId('mode-explore')).toBeVisible();
}

const storedLevel = (page: Page) =>
  page.evaluate((key) => JSON.parse((globalThis as unknown as { localStorage: { getItem(k: string): string | null } }).localStorage.getItem(key) ?? 'null')?.level ?? null, PROGRESS_KEY);

async function pick(page: Page, testId: string): Promise<void> {
  await chip(page).click();
  await page.getByTestId(testId).click();
  await expect(page.getByRole('menu')).toHaveCount(0);
}

test('Fixture: the three levels of the Italian have different root replies', () => {
  const roots = (['1000-1200', '1600-1800', '1800plus'] as BandId[]).map((b) => bandOf(b).nodes.root.children.join(' '));
  expect(new Set(roots).size).toBe(3);
});

for (const { name, games, level, label } of [
  { name: 'Lichess rapid 1650', games: [siteGame('lichess', 'rapid', 1650, 2)], level: '1600-1800' as BandId, label: '1600–1800' },
  { name: 'Chess.com rapid 1100 (about Lichess 1504)', games: [siteGame('chesscom', 'rapid', 1100, 2)], level: '1400-1600' as BandId, label: '1400–1600' },
  { name: 'Chess.com rapid 800 (about Lichess 1282)', games: [siteGame('chesscom', 'rapid', 800, 2)], level: '1200-1400' as BandId, label: '1200–1400' },
]) {
  test(`signed in with ${name}: the Italian opens at ${label} · Auto`, async ({ page }) => {
    const fake = await installFakeSupabase(page, { games });
    await presetSignedIn(page, fake);
    await openItalian(page);
    await expect(chip(page)).toHaveText(`${label} · Auto ▾`);
    await expect(chip(page)).toHaveAttribute('aria-label', `Your level: ${label}, Auto`);
    await expectTree(page, level);
    await expect.poll(() => storedLevel(page), { message: 'the Auto level is cached' }).toEqual({ set: null, setAt: null, auto: level });
  });
}

test('signed out: 1000–1200 · Auto; the menu has Auto first, checked, then the levels', async ({ page }) => {
  await installFakeSupabase(page);
  await openItalian(page);
  await expect(chip(page)).toHaveText('1000–1200 · Auto ▾');
  await expectTree(page, '1000-1200');
  await chip(page).click();
  const items = page.getByRole('menu', { name: 'Your level' }).getByRole('menuitemradio');
  await expect(items).toHaveText(['Auto · 1000–1200', 'Under 1000', '1000–1200', '1200–1400', '1400–1600', '1600–1800', '1800+']);
  await expect(page.getByTestId('level-auto')).toHaveAttribute('aria-checked', 'true');
  for (const b of ['u1000', '1000-1200', '1200-1400', '1400-1600', '1600-1800', '1800plus']) await expect(page.getByTestId(`band-${b}`)).toHaveAttribute('aria-checked', 'false');
});

test('setting 1800+ switches the page, sticks across a reload and is saved to the account; Auto goes back to the picked level', async ({ page }) => {
  const fake = await installFakeSupabase(page, { games: [siteGame('lichess', 'rapid', 1650, 2)] });
  await presetSignedIn(page, fake);
  await openItalian(page);
  await expect(chip(page)).toHaveText('1600–1800 · Auto ▾');

  await pick(page, 'band-1800plus');
  await expect(chip(page)).toHaveText('1800+ ▾');
  await expectTree(page, '1800plus');
  await expect.poll(() => storedLevel(page)).toMatchObject({ set: '1800plus' });
  await expect
    .poll(() => (fake.progress[DEFAULT_USER.id]?.record as { level?: { set: string | null } } | undefined)?.level?.set, { message: 'saved to the account', timeout: 10_000 })
    .toBe('1800plus');

  await openItalian(page);
  await expect(chip(page)).toHaveText('1800+ ▾');
  await expectTree(page, '1800plus');
  await chip(page).click();
  await expect(page.getByTestId('band-1800plus')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('level-auto')).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByTestId('level-auto')).toHaveText('Auto · 1600–1800');
  await page.getByTestId('level-auto').click();
  await expect(chip(page)).toHaveText('1600–1800 · Auto ▾');
  await expectTree(page, '1600-1800');
  await expect.poll(() => storedLevel(page)).toMatchObject({ set: null });
});

test('a link with band=1800plus opens 1800+ and leaves your level alone', async ({ page }) => {
  await installFakeSupabase(page);
  const node = bandOf('1800plus').nodes.root.children[0];
  await openItalian(page, `?node=${node}&band=1800plus`);
  await expect(chip(page)).toHaveText('1800+ ▾');
  await expect(page.locator(`[data-testid="tree-node"][data-node-id="${node}"]`)).toBeVisible();
  await chip(page).click();
  await expect(page.getByTestId('level-auto')).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  expect((await storedLevel(page))?.set ?? null).toBeNull();
  await openItalian(page);
  await expect(chip(page)).toHaveText('1000–1200 · Auto ▾');
});

test('signed in, the cached Auto level opens at once; when the games then give another level the open page stays', async ({ page }) => {
  const fake = await installFakeSupabase(page, { games: [siteGame('lichess', 'rapid', 1650, 2)] });
  let release = () => {};
  fake.gamesHold = new Promise<void>((r) => (release = r));
  await page.addInitScript(
    ({ key, value }) => (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem(key, value),
    { key: PROGRESS_KEY, value: JSON.stringify({ version: 1, moves: {}, index: {}, level: { set: null, setAt: null, auto: '1800plus' } }) },
  );
  await presetSignedIn(page, fake);
  await openItalian(page);
  await expect(chip(page)).toHaveText('1800+ · Auto ▾');
  await expectTree(page, '1800plus');
  release();
  fake.gamesHold = null;
  await expect.poll(() => storedLevel(page)).toMatchObject({ auto: '1600-1800' });
  await expect(chip(page), 'the page keeps its level; it is no longer the Auto one').toHaveText('1800+ ▾');
  await expectTree(page, '1800plus');
});

test('signed in, the games read fails and nothing is cached: it opens at the default, Auto', async ({ page }) => {
  const fake = await installFakeSupabase(page, { games: [siteGame('lichess', 'rapid', 1650, 2)] });
  fake.gamesDown = true;
  await presetSignedIn(page, fake);
  await openItalian(page);
  await expect(chip(page)).toHaveText('1000–1200 · Auto ▾');
  await expectTree(page, '1000-1200');
});

test('signed out with practice at 1600–1800: it opens there, Auto', async ({ page }) => {
  await installFakeSupabase(page);
  const key = 'some|e2e4';
  await page.addInitScript(
    ({ k, value }) => (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem(k, value),
    {
      k: PROGRESS_KEY,
      value: JSON.stringify({ version: 1, moves: { [key]: { state: 'learning', clean: 1, due: '2026-10-07', last: 1 } }, index: { italian: { '1600-1800': [key] } } }),
    },
  );
  await openItalian(page);
  await expect(chip(page)).toHaveText('1600–1800 · Auto ▾');
  await expectTree(page, '1600-1800');
});

// Auto-level ticket 03: your level everywhere. The gallery and the profile card show it and set it; the
// progress page lists your level first; a set level survives signing out and in again.

const stage = (page: Page) => page.getByTestId('gallery-stage');

async function openGallery(page: Page): Promise<void> {
  await page.goto('about:blank');
  await page.goto('/#/openings');
  await expect(stage(page)).toBeVisible();
}

const profileChip = (page: Page) => page.getByTestId('profile-signed-in').getByTestId('band-menu');

test('the gallery opens at your level (Lichess rapid 1650: 1600–1800 · Auto); its chip sets 1800+ for the gallery and the study app; Auto goes back', async ({ page }) => {
  const fake = await installFakeSupabase(page, { games: [siteGame('lichess', 'rapid', 1650, 2)] });
  await presetSignedIn(page, fake);
  await openGallery(page);
  await expect(chip(page)).toHaveText('1600–1800 · Auto ▾');
  await expect(stage(page)).toHaveAttribute('data-band', '1600-1800');

  await pick(page, 'band-1800plus');
  await expect(chip(page)).toHaveText('1800+ ▾');
  await expect(stage(page)).toHaveAttribute('data-band', '1800plus');
  await expect.poll(() => storedLevel(page)).toMatchObject({ set: '1800plus' });
  await openItalian(page);
  await expect(chip(page)).toHaveText('1800+ ▾');
  await expectTree(page, '1800plus');

  await openGallery(page);
  await expect(chip(page)).toHaveText('1800+ ▾');
  await pick(page, 'level-auto');
  await expect(chip(page)).toHaveText('1600–1800 · Auto ▾');
  await expect(stage(page)).toHaveAttribute('data-band', '1600-1800');
});

test('the profile card shows your level beside the ratings; setting 1800+ there changes the gallery and the study app', async ({ page }) => {
  const fake = await installFakeSupabase(page, { games: [siteGame('chesscom', 'rapid', 1100, 2)] });
  await presetSignedIn(page, fake);
  await page.goto('/#/profile');
  await expect(page.getByTestId('profile-rating-chesscom')).toBeVisible();
  await expect(profileChip(page)).toHaveText('1400–1600 · Auto ▾');
  await expect(profileChip(page)).toHaveAttribute('aria-label', 'Your level: 1400–1600, Auto');

  await profileChip(page).click();
  await expect(page.getByTestId('level-auto')).toHaveText('Auto · 1400–1600');
  await expect(page.getByTestId('band-1800plus')).toBeVisible();
  await page.getByTestId('band-1800plus').click();
  await expect(profileChip(page)).toHaveText('1800+ ▾');

  await openGallery(page);
  await expect(chip(page)).toHaveText('1800+ ▾');
  await expect(stage(page)).toHaveAttribute('data-band', '1800plus');
  await openItalian(page);
  await expect(chip(page)).toHaveText('1800+ ▾');
  await expectTree(page, '1800plus');
});

test('the progress page lists your level first among an opening’s started levels, and Practise opens at your level', async ({ page }) => {
  await installFakeSupabase(page);
  const keys = { low: 'low|e2e4', high: 'high|e2e4' };
  const learning = { state: 'learning', clean: 1, due: '2026-10-07', last: 1 };
  await page.addInitScript(
    ({ k, value }) => (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem(k, value),
    {
      k: PROGRESS_KEY,
      value: JSON.stringify({
        version: 1,
        moves: { [keys.low]: learning, [keys.high]: learning },
        index: { italian: { '1000-1200': [keys.low], '1800plus': [keys.high] } },
        level: { set: '1800plus', setAt: 1, auto: null },
      }),
    },
  );
  await page.goto('/#/progress');
  const italian = page.locator('[data-testid="progress-opening"][data-opening="italian"]');
  await expect(italian.getByTestId('progress-band'), 'only the started levels, yours first').toHaveText(['1800+', '1000–1200']);
  await expect(italian.getByTestId('progress-practice')).toHaveAttribute('href', '#/learn/italian?mode=practice');
  await italian.getByTestId('progress-practice').click();
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page)).toHaveText('1800+ ▾');
});

test('a level set on the profile survives signing out and in again: the merge keeps the later choice over the account’s older one', async ({ page }) => {
  const remote = { version: 1, moves: {}, index: {}, level: { set: '1000-1200', setAt: 1, auto: null } };
  const fake = await installFakeSupabase(page, { remote, games: [siteGame('lichess', 'rapid', 1650, 2)] });
  await page.goto('/#/profile');
  await page.getByTestId('signin-google').click();
  await expect(profileChip(page), 'the account’s set level came down').toHaveText('1000–1200 ▾');

  await profileChip(page).click();
  await page.getByTestId('band-1800plus').click();
  await expect(profileChip(page)).toHaveText('1800+ ▾');
  await page.getByTestId('signout').click();
  await expect(page.getByTestId('profile-signed-out')).toBeVisible();
  await expect.poll(() => storedLevel(page), { message: 'the browser keeps it' }).toMatchObject({ set: '1800plus' });

  // Meanwhile another device set an older choice on the account; this browser's later one wins the merge.
  fake.progress[DEFAULT_USER.id] = { record: remote, updated_at: '2026-10-05T10:00:00Z' };
  await page.getByTestId('signin-google').click();
  await expect(profileChip(page)).toHaveText('1800+ ▾');
  await expect
    .poll(() => (fake.progress[DEFAULT_USER.id]?.record as { level?: { set: string | null } } | undefined)?.level?.set, { message: 'saved to the account', timeout: 10_000 })
    .toBe('1800plus');
  await openGallery(page);
  await expect(chip(page)).toHaveText('1800+ ▾');
});

test('signed in with nothing cached, the gallery waits for the games and opens at your level, not the default first', async ({ page }) => {
  const fake = await installFakeSupabase(page, { games: [siteGame('lichess', 'rapid', 1650, 2)] });
  let release = () => {};
  fake.gamesHold = new Promise<void>((r) => (release = r));
  await presetSignedIn(page, fake);
  await page.goto('/#/openings');
  await expect(page.getByTestId('loading')).toBeVisible();
  await expect(stage(page)).toHaveCount(0);
  release();
  fake.gamesHold = null;
  await expect(stage(page)).toHaveAttribute('data-band', '1600-1800');
  await expect(chip(page)).toHaveText('1600–1800 · Auto ▾');
});
