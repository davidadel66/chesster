import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { BandId } from '../src/openings';
import { resolveLegacy } from '../src/progress/migrate';
import { parseProgress } from '../src/progress/progress';
import { readiness } from '../src/progress/readiness';
import { yourMoveKeys } from '../src/tree/annotations';
import type { OpeningTree } from '../src/tree/types';
import { installFakeSupabase, presetSignedIn } from './fakes/account';
import type { FakeGame } from './fakes/account';

// Auto-level ticket 06 (spec "Phase 2", ADR 0007): a player with a phase-1 record opens the six-level app and
// loses nothing; old links that name a retired level open the mapped one.

const PROGRESS_KEY = 'chess-tree:progress';
const ITALIAN = JSON.parse(readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree;
const bandOf = (id: BandId) => ITALIAN.bands.find((b) => b.bandId === id)!;
const keysAt = (id: BandId) => yourMoveKeys(ITALIAN, bandOf(id));
const DAY = 86_400_000;
const KNOWN = { state: 'known', clean: 3, due: '2099-01-01', last: Date.now() - DAY };

/** Three of 1000–1200's moves Known, indexed (with a move no new tree teaches) at Under 1400; set level Under 1400. */
function phase1Record(extra: Record<string, unknown> = {}) {
  const known = keysAt('1000-1200').slice(0, 3);
  return {
    version: 1,
    moves: Object.fromEntries([...known, 'old|e2e4'].map((k) => [k, KNOWN])),
    index: { italian: { u1400: [...known, 'old|e2e4'] } },
    days: {},
    goal: 20,
    celebrated: { goalDay: null, mastered: { italian: ['u1400'] } },
    level: { set: 'u1400', setAt: Date.now() - DAY, auto: 'u1400' },
    ...extra,
  };
}

/** A bot game as phase 1 stored it: at Under 1400, 30 cp lost per move after book. */
const BOT_GAME = {
  source: 'bot',
  playedAt: Date.now() - DAY,
  openingId: 'italian',
  side: 'white',
  bandId: 'u1400',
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

async function storeLocal(page: Page, text: string): Promise<void> {
  await page.addInitScript(
    ({ key, value }) => {
      const g = globalThis as unknown as { localStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void } };
      if (g.localStorage.getItem(key) === null) g.localStorage.setItem(key, value);
    },
    { key: PROGRESS_KEY, value: text },
  );
}

const stored = (page: Page) =>
  page.evaluate((key) => JSON.parse((globalThis as unknown as { localStorage: { getItem(k: string): string | null } }).localStorage.getItem(key) ?? 'null'), PROGRESS_KEY);

const levelRow = (page: Page, band: BandId) => page.locator(`[data-testid="progress-level"][data-opening="italian"][data-band="${band}"]`);

test('a phase-1 record in this browser: the progress page shows the mapped level with its Known moves, and the record is rewritten', async ({ page }) => {
  await installFakeSupabase(page); // signed out: your Auto level is the default, 1000–1200
  await storeLocal(page, JSON.stringify(phase1Record()));
  await page.goto('/#/progress');
  await expect(levelRow(page, '1000-1200').getByTestId('progress-known')).toHaveText(`Known 3 of ${keysAt('1000-1200').length}`);
  await expect(page.locator('[data-testid="progress-level"][data-opening="italian"]')).toHaveCount(1);
  await expect
    .poll(async () => {
      const r = await stored(page);
      return { legacy: r.legacy ?? null, set: r.level.set, levels: Object.keys(r.index.italian) };
    })
    .toEqual({ legacy: null, set: '1000-1200', levels: ['1000-1200'] });
  // Reloading changes nothing: the pass ran once.
  await page.reload();
  await expect(levelRow(page, '1000-1200').getByTestId('progress-known')).toHaveText(`Known 3 of ${keysAt('1000-1200').length}`);
});

test("signed in with a phase-1 record and bot game on the account: the gallery's Ready counts them at the mapped level", async ({ page }) => {
  const remote = phase1Record({ games: { 'bot-1': BOT_GAME } });
  const row: FakeGame = { id: 'bot-1', platform: 'bot', summary: BOT_GAME };
  const fake = await installFakeSupabase(page, { remote, games: [row] });
  await presetSignedIn(page, fake);
  // What the record reads as at 1000–1200 (the default: no site game gives a rating), with the game and without.
  const expected = resolveLegacy(parseProgress(JSON.stringify(remote)), '1000-1200', { italian: ITALIAN });
  const ready = readiness(expected, 'italian', '1000-1200');
  const withoutGame = readiness({ ...expected, games: {} }, 'italian', '1000-1200');
  expect(ready, 'the bot game counts').not.toBe(withoutGame);
  expect(expected.games['bot-1'].bandId).toBe('1000-1200');

  await page.goto('/#/openings');
  await expect(page.getByTestId('gallery-title')).toHaveText('Italian Game');
  await expect(page.getByTestId('gallery-mastery')).toHaveText(`Ready ${ready}`);
  await expect.poll(async () => (await stored(page))?.games?.['bot-1']?.bandId ?? null).toBe('1000-1200');
});

/** A Lichess rapid game of yours at `rating`: your Auto level comes from it. */
const siteGame = (rating: number): FakeGame => ({
  id: 'lichess-1',
  platform: 'lichess',
  summary: { ...BOT_GAME, source: 'lichess', bandId: '1200-1400', oobLoss: undefined, speed: 'rapid', clock: '600+0', ratings: { white: rating, black: 1300 } },
});

const nodeIds = (page: Page) =>
  page.getByTestId('tree-node').evaluateAll((els) => els.map((e) => e.getAttribute('data-node-id') ?? '').sort());
const expectTree = (page: Page, band: BandId) =>
  expect.poll(() => nodeIds(page), { message: `the ${band} tree` }).toEqual(['root', ...bandOf(band).nodes.root.children].sort());

test('old links: band=u1400 opens your level when it lies under 1400, band=1400-1800 its fallback otherwise', async ({ page }) => {
  const fake = await installFakeSupabase(page, { games: [siteGame(1300)] }); // Lichess rapid 1300: 1200–1400
  await presetSignedIn(page, fake);
  await page.goto('/#/learn/italian?band=u1400');
  await expect(page.getByTestId('mode-explore')).toBeVisible();
  await expectTree(page, '1200-1400');
  await expect(page.getByTestId('band-menu')).toHaveText('1200–1400 · Auto ▾');
  await page.goto('about:blank');
  await page.goto('/#/learn/italian?band=1400-1800');
  await expect(page.getByTestId('mode-explore')).toBeVisible();
  await expectTree(page, '1400-1600');
  await expect(page.getByTestId('band-menu')).toHaveText('1400–1600 ▾');
});
