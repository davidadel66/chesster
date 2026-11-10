import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { matchGame } from '../src/games/match';
import type { PlayedGame } from '../src/games/match';
import { sanToUci } from '../src/games/lichess';
import { lineMoves, moveLabel, sanLine } from '../src/tree/format';
import type { BandTree, OpeningTree } from '../src/tree/types';
import { DEFAULT_USER, installFakeSupabase, presetSignedIn, syncedAgo } from './fakes/account';
import type { FakeConnection } from './fakes/account';

// Profiles spec, ticket 03 (and the games-states slice: one state block at a time, paging, 390px): #/games over the account's games (synced by the server, faked here), the
// connection status with Refresh and the sync on visit (ADR 0004), the signed-out prompt, and the progress page
// trimmed to the openings. The report itself (gamification 08) is checked here with games the real
// matcher produced from fixture move lists, as the server would store them.

const TREE = JSON.parse(readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree;
const SICILIAN = JSON.parse(readFileSync(new URL('../src/data/sicilian.tree.json', import.meta.url), 'utf8')) as OpeningTree;
const bandOf = (tree: OpeningTree, id: string): BandTree => tree.bands.find((b) => b.bandId === id)!;
const band = bandOf(TREE, '1400-1800');
const trunk = sanLine(TREE.trunk);
const first = band.nodes[band.nodes.root.children[0]];
const firstLeaf = (() => {
  let id = band.nodes.root.children[0];
  while (band.nodes[id].children.length) id = band.nodes[id].children[0];
  return id;
})();

const played = (id: string, sans: string[], result: PlayedGame['result'], side: 'white' | 'black' = 'white', playedAt = 1_700_000_000_000): PlayedGame => ({
  id,
  playedAt,
  side,
  rating: 1550,
  moves: sanToUci(sans),
  result,
});
/** A game as the server stores it: the matcher's summary. */
const stored = (g: PlayedGame, tree: OpeningTree, platform: 'lichess' | 'chesscom' = 'lichess') => ({ id: g.id, platform, summary: matchGame(g, tree, platform) });

const fresh = (): FakeConnection => ({ platform: 'lichess', username: 'DavidOnLichess', verified: true, last_synced_at: new Date().toISOString(), last_error: null });
const stale = (): FakeConnection => ({ ...fresh(), last_synced_at: syncedAgo(30) });
const syncs = (fake: { requests: string[] }) => fake.requests.filter((r) => r === 'POST /api/sync').length;
/** A route change inside the page (no reload), as the header's links make. */
const goHash = (page: Page, hash: string) => page.evaluate((h) => ((globalThis as unknown as { location: { hash: string } }).location.hash = h), hash);

const report = (page: Page) => page.getByTestId('games-report');
/** The page's state blocks: exactly one shows at a time. */
const states = (page: Page) => page.locator('[data-games-state]');
/** How far an element's content runs past its box sideways (> 0: it scrolls or is cut). */
const overflowOf = (l: Locator) =>
  l.evaluate((e) => {
    const el = e as unknown as { scrollWidth: number; clientWidth: number };
    return el.scrollWidth - el.clientWidth;
  });
const pageOverflow = (page: Page) => overflowOf(page.locator('html'));
const EMPTY_RECORD = { version: 1, moves: {}, index: {}, days: {}, goal: 20 };

/** Four games as the server stores them: in book to the end, you left at move 6 (a3), the opponent left, a Sicilian. */
function fourGames() {
  const sicBand = bandOf(SICILIAN, '1400-1800');
  const sicFirst = sicBand.nodes[sicBand.nodes.root.children[0]];
  return [
    stored(played('g1inbook', lineMoves(TREE, band, firstLeaf).map((m) => m.san), 'win', 'white', 1_700_000_001_000), TREE),
    stored(played('g2youa3', [...trunk, first.opponentMove!.san, 'a3', 'a6'], 'loss', 'white', 1_700_000_002_000), TREE),
    stored(played('g3offtr', [...trunk, 'a5', 'd4'], 'win', 'white', 1_700_000_003_000), TREE),
    stored(played('g4sicil', ['e4', 'c5', sicFirst.opponentMove!.san, 'a6'], 'loss', 'black', 1_700_000_004_000), SICILIAN),
  ];
}

test('signed out: the prompt with Sign in; the progress page has no games section, the headers link to Games', async ({ page }) => {
  await installFakeSupabase(page);
  await page.goto('/#/progress');
  await expect(page.getByTestId('progress-games')).toHaveCount(0);
  await page.getByTestId('nav-games').click();
  await expect(page.getByTestId('games-signed-out')).toBeVisible();
  await expect(page.getByTestId('games-signin')).toHaveAttribute('href', '#/profile');
  await expect(report(page)).toHaveCount(0);
  await expect(states(page), 'one state block').toHaveCount(1);
  await expect(page.getByTestId('games-status')).toHaveCount(0);
});

test('signed in: the status row, the report over the account’s games with filters, charts, the top opening, the list and the review popup; a stale connection syncs on the visit and Refresh pulls the new game', async ({ page }) => {
  const games = fourGames();
  const pending = [stored(played('g5late', [...trunk, first.opponentMove!.san, 'h3', 'a6'], 'loss', 'white', 1_700_000_005_000), TREE)];
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [stale()], games, pendingGames: [] });
  await presetSignedIn(page, fake);

  await page.goto('/#/games');
  // Stale: the visit syncs (one POST /api/sync), quietly; then the status reads synced just now.
  await expect.poll(() => syncs(fake)).toBe(1);
  await expect(page.getByTestId('status-lichess')).toContainText('DavidOnLichess');
  await expect(page.getByTestId('status-lichess')).toContainText('synced just now');
  await expect(page.getByTestId('games-notice')).toHaveCount(0);

  // The report: 4 games, the shares on the filter chips, the chart, the split, the top opening, the list.
  await expect(report(page).getByTestId('games-count')).toHaveText('4');
  await expect(report(page).getByTestId('filter-opening-italian')).toContainText('75%');
  await expect(report(page).getByTestId('filter-opening-sicilian')).toContainText('25%');
  const bars = report(page).getByTestId('depth-bar');
  await expect(bars).toHaveCount(4);
  await expect(bars.nth(0)).toHaveAttribute('data-left', 'line-ended');
  await expect(bars.nth(1)).toHaveAttribute('data-left', 'you');
  await expect(bars.nth(2)).toHaveAttribute('data-left', 'opponent');
  await expect(report(page).getByTestId('split-stayed')).toContainText('100%');
  await expect(report(page).getByTestId('split-left')).toContainText('0%');
  await expect(report(page).getByTestId('games-top-opening')).toContainText('Italian Game');
  await expect(report(page).getByTestId('games-row')).toHaveCount(4);
  // Two hotspots with one game each: the Sicilian's (earlier ply) sorts first; take the Italian's by its text.
  await expect(report(page).getByTestId('games-hotspot')).toHaveCount(2);
  const hotspot = report(page).getByTestId('games-hotspot').filter({ hasText: 'Italian Game' });
  await expect(hotspot).toContainText(`instead of ${moveLabel(6, first.learnerMove!.san)} you played a3`);

  // Filter to the Sicilian, then clear.
  await report(page).getByTestId('filter-opening-sicilian').click();
  await expect(report(page).getByTestId('games-count')).toHaveText('1');
  await report(page).getByTestId('filter-clear').click();
  await expect(report(page).getByTestId('games-count')).toHaveText('4');

  // Show game on the hotspot: the popup with the game and the taught line.
  await hotspot.getByTestId('hotspot-review').click();
  const review = page.getByTestId('game-review');
  await expect(review.locator('#review-title')).toHaveText(`Instead of ${moveLabel(6, first.learnerMove!.san)} you played a3`);
  await expect(review.getByTestId('review-game-moves').locator('[data-role="played"]')).toHaveText('a3');
  await expect(review.getByTestId('review-line-moves').locator('[data-role="taught"]')).toHaveText(first.learnerMove!.san);
  await expect(review.getByTestId('review-game-link')).toHaveAttribute('href', 'https://lichess.org/g2youa3');
  await review.getByTestId('review-close').click();

  // Refresh: the server has a new game; it joins the report.
  fake.pendingGames = pending;
  await page.getByTestId('games-refresh').click();
  await expect(page.getByTestId('games-notice')).toHaveText('1 new game.');
  await expect(report(page).getByTestId('games-count')).toHaveText('5');
  const twoGames = report(page).getByTestId('games-hotspot').first();
  await expect(twoGames, 'two games now: the Italian hotspot leads').toContainText(/you played (a3, h3|h3, a3) · 2 games/);

  // The popup over the hotspot's two games: its title is the game shown (newest first), not both moves.
  await twoGames.getByTestId('hotspot-review').click();
  await expect(review.getByTestId('review-game-no')).toHaveText('Game 1 of 2');
  await expect(review.locator('#review-title')).toHaveText(`Instead of ${moveLabel(6, first.learnerMove!.san)} you played h3`);
  await review.getByRole('button', { name: 'Next game' }).click();
  await expect(review.locator('#review-title')).toHaveText(`Instead of ${moveLabel(6, first.learnerMove!.san)} you played a3`);
});

test('signed in, connected with no games yet: one message with when it synced and Refresh; no sync on the visit while fresh', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()] });
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  const empty = page.getByTestId('games-empty');
  await expect(empty).toBeVisible();
  await expect(empty.getByTestId('status-lichess')).toContainText('synced just now');
  await expect(empty.getByTestId('games-refresh')).toBeEnabled();
  await expect(states(page), 'one state block').toHaveCount(1);
  await expect(report(page)).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(fake.requests.filter((r) => r === 'POST /api/sync')).toEqual([]);

  // Refresh brings the first game: the empty message gives way to the status row and the report.
  fake.pendingGames = [stored(played('g1inbook', lineMoves(TREE, band, firstLeaf).map((m) => m.san), 'win'), TREE)];
  await empty.getByTestId('games-refresh').click();
  await expect(report(page).getByTestId('games-count')).toHaveText('1');
  await expect(page.getByTestId('games-empty')).toHaveCount(0);
  await expect(page.getByTestId('games-notice')).toHaveText('1 new game.');
});

test('sync on visit: a stale site syncs once in the background; the stored games show meanwhile and the page updates when it lands; moving between pages syncs no more', async ({ page }) => {
  const pending = [stored(played('g5late', [...trunk, first.opponentMove!.san, 'h3', 'a6'], 'loss', 'white', 1_700_000_005_000), TREE)];
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [{ ...fresh(), last_synced_at: syncedAgo(20) }], games: fourGames(), pendingGames: pending });
  let release = () => {};
  fake.syncHold = new Promise<void>((r) => (release = r));
  await presetSignedIn(page, fake);
  await page.goto('/#/progress');
  await expect.poll(() => syncs(fake), 'the visit syncs from any page').toBe(1);

  // On Games while it runs: the stored games, the old synced text, and Syncing… where Refresh is.
  await goHash(page, '#/games');
  await expect(report(page).getByTestId('games-count')).toHaveText('4');
  await expect(page.getByTestId('status-lichess')).toContainText('synced 20 min ago');
  await expect(page.getByTestId('games-refresh')).toHaveText('Syncing…');
  await expect(page.getByTestId('games-refresh')).toBeDisabled();

  release();
  await expect(report(page).getByTestId('games-count')).toHaveText('5');
  await expect(page.getByTestId('status-lichess')).toContainText('synced just now');
  await expect(page.getByTestId('games-refresh')).toHaveText('Refresh');
  await expect(page.getByTestId('games-notice')).toHaveCount(0);

  // Route changes are the same visit: no further sync.
  await goHash(page, '#/profile');
  await expect(page.getByTestId('connection-lichess-status')).toHaveText('synced just now');
  await goHash(page, '#/games');
  await expect(report(page).getByTestId('games-count')).toHaveText('5');
  await page.waitForTimeout(500);
  expect(syncs(fake)).toBe(1);
});

test('sync on visit: a site synced 5 minutes ago triggers none, on any page', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [{ ...fresh(), last_synced_at: syncedAgo(5) }], games: fourGames() });
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(page.getByTestId('status-lichess')).toContainText('synced 5 min ago');
  await expect(page.getByTestId('games-refresh')).toHaveText('Refresh');
  await goHash(page, '#/profile');
  await expect(page.getByTestId('connection-lichess-status')).toHaveText('synced 5 min ago');
  await goHash(page, '#/progress');
  await page.waitForTimeout(500);
  expect(syncs(fake)).toBe(0);
});

/** Lets a test hide and show the tab: `document.visibilityState` follows `setVisible`, which fires `visibilitychange`. */
const stubVisibility = (page: Page) =>
  page.addInitScript(() => {
    const doc = (globalThis as unknown as { document: { dispatchEvent: (e: unknown) => boolean } }).document;
    let state = 'visible';
    Object.defineProperty(doc, 'visibilityState', { configurable: true, get: () => state });
    Object.defineProperty(doc, 'hidden', { configurable: true, get: () => state === 'hidden' });
    (globalThis as unknown as { __setVisible: (v: boolean) => void }).__setVisible = (v) => {
      state = v ? 'visible' : 'hidden';
      doc.dispatchEvent(new Event('visibilitychange'));
    };
  });
const setVisible = (page: Page, visible: boolean) => page.evaluate((v) => (globalThis as unknown as { __setVisible: (v: boolean) => void }).__setVisible(v), visible);
const siteReads = (fake: { requests: string[] }) => fake.requests.filter((r) => r.startsWith('GET /rest/v1/connections')).length;

test('sync on return: a tab shown again after 15 minutes syncs once and the page updates; shown again within 15 minutes, nothing, not even a read', async ({ page }) => {
  const pending = [stored(played('g5late', [...trunk, first.opponentMove!.san, 'h3', 'a6'], 'loss', 'white', 1_700_000_005_000), TREE)];
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [{ ...fresh(), last_synced_at: syncedAgo(5) }], games: fourGames(), pendingGames: pending });
  await stubVisibility(page);
  await page.clock.install();
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(page.getByTestId('status-lichess')).toContainText('synced 5 min ago');
  await expect(report(page).getByTestId('games-count')).toHaveText('4');

  // Hidden, then shown 5 minutes later: the site is 10 minutes old, so the tab does nothing, without asking the server.
  const reads = siteReads(fake);
  await setVisible(page, false);
  await page.clock.fastForward('05:00');
  await setVisible(page, true);
  await page.waitForTimeout(500);
  expect(syncs(fake)).toBe(0);
  expect(siteReads(fake)).toBe(reads);

  // Hidden past the 15 minutes: showing it syncs once in the background, and the page reads again.
  await setVisible(page, false);
  await page.clock.fastForward('15:00');
  await setVisible(page, true);
  await expect.poll(() => syncs(fake)).toBe(1);
  await expect(report(page).getByTestId('games-count')).toHaveText('5');
  await expect(page.getByTestId('games-refresh')).toHaveText('Refresh');

  // Hidden and shown again within 15 minutes of that sync: nothing.
  await setVisible(page, false);
  await page.clock.fastForward('10:00');
  await setVisible(page, true);
  await page.waitForTimeout(500);
  expect(syncs(fake)).toBe(1);
});

test('sync on return: showing the tab while the visit sync still runs starts no second one', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [{ ...fresh(), last_synced_at: syncedAgo(20) }], games: fourGames() });
  let release = () => {};
  fake.syncHold = new Promise<void>((r) => (release = r));
  await stubVisibility(page);
  await page.clock.install();
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect.poll(() => syncs(fake)).toBe(1);
  await expect(page.getByTestId('games-refresh')).toHaveText('Syncing…');
  await setVisible(page, false);
  await page.clock.fastForward('20:00');
  await setVisible(page, true);
  await page.waitForTimeout(500);
  expect(syncs(fake), 'none while one runs').toBe(1);
  release();
  await expect(page.getByTestId('games-refresh')).toHaveText('Refresh');
  await page.waitForTimeout(300);
  expect(syncs(fake)).toBe(1);
});

test('sync on return: showing the tab while a Refresh still runs starts no second sync', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [{ ...fresh(), last_synced_at: syncedAgo(5) }], games: fourGames() });
  await stubVisibility(page);
  await page.clock.install();
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(page.getByTestId('status-lichess')).toContainText('synced 5 min ago');
  let release = () => {};
  fake.syncHold = new Promise<void>((r) => (release = r));
  await page.getByTestId('games-refresh').click();
  await expect.poll(() => syncs(fake)).toBe(1);
  await setVisible(page, false);
  await page.clock.fastForward('20:00');
  await setVisible(page, true);
  await page.waitForTimeout(500);
  expect(syncs(fake), 'none beside the Refresh').toBe(1);
  release();
  await expect(page.getByTestId('games-refresh')).toHaveText('Refresh');
});

test('sync on visit: a throttled answer reads as already fresh, with no error', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [{ ...fresh(), last_synced_at: syncedAgo(20) }], games: fourGames() });
  fake.syncThrottleMs = 60 * 60_000; // the server says it synced recently, whatever the page last read
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect.poll(() => syncs(fake)).toBe(1);
  await expect(page.getByTestId('games-refresh')).toHaveText('Refresh');
  await expect(page.getByTestId('games-notice')).toHaveCount(0);
  await expect(page.getByTestId('status-lichess')).toContainText('synced 20 min ago');
  await expect(page.getByTestId('status-lichess')).toHaveAttribute('data-error', 'false');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('dialog[open]')).toHaveCount(0);
});

test('sync on visit: a failed sync says so beside Refresh, no modal, and Refresh still works', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [stale()], games: fourGames() });
  fake.syncDown = true;
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(page.getByTestId('games-notice')).toHaveText('The sync failed: the sync is down');
  await expect(report(page).getByTestId('games-count')).toHaveText('4');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  fake.syncDown = false;
  await page.getByTestId('games-refresh').click();
  await expect(page.getByTestId('games-notice')).toHaveText('No new games.');
  await expect(page.getByTestId('status-lichess')).toContainText('synced just now');
  // The Refresh spent the failure: Profile's row shows its synced text, not the old failure.
  await goHash(page, '#/profile');
  await expect(page.getByTestId('connection-lichess-status')).toHaveText('synced just now');
  await expect(page.getByTestId('connection-lichess-status')).toHaveAttribute('data-error', 'false');
});

test('a failed read of the connections: the error state with Retry, never “No site connected”; Retry brings the page', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fourGames() });
  fake.connectionsDown = true;
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  const error = page.getByTestId('games-error');
  await expect(error).toBeVisible();
  await expect(error).toContainText('the database is unavailable');
  await expect(page.getByTestId('games-no-site')).toHaveCount(0);
  await expect(states(page), 'one state block').toHaveCount(1);
  fake.connectionsDown = false;
  await error.getByTestId('games-retry').click();
  await expect(page.getByTestId('games-status')).toBeVisible();
  await expect(page.getByTestId('status-lichess')).toContainText('synced just now');
  await expect(page.getByTestId('games-error')).toHaveCount(0);
});

test('signed in with no site connected: one message pointing to the profile, no Refresh, no empty report', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [] });
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  const block = page.getByTestId('games-no-site');
  await expect(block).toBeVisible();
  await expect(block.getByTestId('games-connect')).toHaveAttribute('href', '#/profile');
  await expect(states(page), 'one state block').toHaveCount(1);
  await expect(page.getByTestId('games-refresh')).toHaveCount(0);
  await expect(page.getByTestId('games-empty')).toHaveCount(0);
  expect(DEFAULT_USER.id).toBeTruthy();
});

test('loading: a loading state until the games arrive, never a flash of “No games yet”', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fourGames() });
  let release = () => {};
  fake.gamesHold = new Promise<void>((r) => (release = r));
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(page.getByTestId('games-loading')).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page.getByTestId('games-empty')).toHaveCount(0);
  await expect(report(page)).toHaveCount(0);
  await expect(states(page)).toHaveCount(1);
  release();
  await expect(report(page).getByTestId('games-count')).toHaveText('4');
  await expect(page.getByTestId('games-loading')).toHaveCount(0);
  await expect(page.getByTestId('games-status')).toBeVisible();
});

test('a failed load: the message with Retry, and Retry brings the games', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fourGames() });
  fake.gamesDown = true;
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  const error = page.getByTestId('games-error');
  await expect(error).toBeVisible();
  await expect(error).toContainText('Your games didn’t load');
  await expect(page.getByTestId('games-empty')).toHaveCount(0);
  await expect(report(page)).toHaveCount(0);
  fake.gamesDown = false;
  await error.getByTestId('games-retry').click();
  await expect(report(page).getByTestId('games-count')).toHaveText('4');
  await expect(page.getByTestId('games-error')).toHaveCount(0);
});

test('a reload that fails after a Refresh keeps the games on screen and says so', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fourGames() });
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(report(page).getByTestId('games-count')).toHaveText('4');
  fake.gamesDown = true;
  await page.getByTestId('games-refresh').click();
  await expect(page.getByTestId('games-notice')).toContainText('Your games didn’t reload');
  await expect(report(page).getByTestId('games-count')).toHaveText('4');
  await expect(page.getByTestId('games-error')).toHaveCount(0);
});

test('more games than one page: every game is read', async ({ page }) => {
  const g = fourGames()[0];
  const many = Array.from({ length: 1001 }, (_, i) => ({ ...g, id: `g${String(i).padStart(4, '0')}` }));
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: many });
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(report(page).getByTestId('games-count')).toHaveText('1001');
  const reads = fake.requests.filter((r) => r.startsWith('GET /rest/v1/games'));
  expect(reads.some((r) => r.includes('offset=1000')), 'a second page after the first thousand').toBe(true);
});

test('signing out on another tab clears the games from this one', async ({ page, context }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fourGames() });
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(report(page).getByTestId('games-count')).toHaveText('4');

  const other = await context.newPage();
  await installFakeSupabase(other, { remote: EMPTY_RECORD, connections: [fresh()] }).then((s) => (s.signedIn = true));
  await other.goto('/#/profile');
  await other.getByTestId('signout').click();

  await expect(page.getByTestId('games-signed-out')).toBeVisible();
  await expect(report(page)).toHaveCount(0);
  await expect(page.getByTestId('games-status')).toHaveCount(0);
});

test('the depth chart’s tooltip opens on keyboard focus and on a tap, not only on hover', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fourGames() });
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  const bars = report(page).getByTestId('depth-bar');
  const tip = report(page).getByTestId('depth-tooltip');
  await expect(bars).toHaveCount(4);
  // One tab stop for the chart; ←/→ step along the bars.
  expect(await bars.evaluateAll((els) => els.map((e) => (e as unknown as { tabIndex: number }).tabIndex))).toEqual([0, -1, -1, -1]);
  await bars.nth(0).focus();
  await expect(tip).toContainText('stayed in book');
  await page.keyboard.press('ArrowRight');
  await expect(bars.nth(1)).toBeFocused();
  await expect(tip).toContainText('you left');
  await bars.nth(1).blur();
  await expect(tip).toContainText('Hover, tap or tab to a bar');
  // A tap (a click without hovering first) shows the bar's game.
  await bars.nth(2).dispatchEvent('click');
  await expect(tip).toContainText('the opponent left');
});

test('390px wide: the populated page and the review popup fit the screen; rows read in full; the popup’s board fills the width with the moves below', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fourGames() });
  await presetSignedIn(page, fake);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/games');
  await expect(report(page).getByTestId('games-count')).toHaveText('4');
  expect(await pageOverflow(page), 'populated: sideways overflow').toBeLessThanOrEqual(0);
  // Each row: the opening's name is not cut, and its depth line is one line or two, not a word per line.
  for (const row of await report(page).getByTestId('games-row').all()) {
    const name = row.locator('.games-row-opening');
    expect(await overflowOf(name), 'the opening’s name is not cut').toBeLessThanOrEqual(0);
    const depth = await row.locator('.games-row-depth').boundingBox();
    expect(depth!.height, 'the depth reads in at most two lines').toBeLessThan(40);
  }
  await page.getByTestId('games-list').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/games-390-populated.png', fullPage: true });

  await report(page).getByTestId('row-review').first().click();
  const review = page.getByTestId('game-review');
  await expect(review.getByTestId('review-game-moves')).toBeVisible();
  const dialog = (await review.boundingBox())!;
  expect(dialog.x, 'popup: full width').toBeLessThanOrEqual(1);
  expect(dialog.width, 'popup: full width').toBeGreaterThanOrEqual(388);
  const board = (await review.locator('.mini-board').first().boundingBox())!;
  expect(board.width, 'the board is sized to the screen').toBeGreaterThanOrEqual(320);
  expect(board.x + board.width).toBeLessThanOrEqual(390);
  const moves = (await review.getByTestId('review-game-moves').boundingBox())!;
  expect(moves.y, 'the moves sit below the board').toBeGreaterThanOrEqual(board.y + board.height - 1);
  expect(moves.width, 'the moves read across the width').toBeGreaterThanOrEqual(300);
  expect(await overflowOf(review), 'popup: sideways overflow').toBeLessThanOrEqual(0);
  expect(await pageOverflow(page), 'with the popup: sideways overflow').toBeLessThanOrEqual(0);
  await page.screenshot({ path: 'test-results/games-390-review.png' });
});

test('390px wide: no state of the page scrolls sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const longError: FakeConnection = { ...fresh(), last_error: 'Lichess answered 429 Too Many Requests; the next sync tries again on your next visit' };
  const cases: { name: string; ready: string; setup: () => Promise<void> }[] = [
    { name: 'signed out', ready: 'games-signed-out', setup: async () => void (await installFakeSupabase(page)) },
    {
      name: 'no site',
      ready: 'games-no-site',
      setup: async () => presetSignedIn(page, await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [] })),
    },
    {
      name: 'loading',
      ready: 'games-loading',
      setup: async () => {
        const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()] });
        fake.gamesHold = new Promise<void>(() => {});
        await presetSignedIn(page, fake);
      },
    },
    {
      name: 'error',
      ready: 'games-error',
      setup: async () => {
        const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()] });
        fake.gamesDown = true;
        await presetSignedIn(page, fake);
      },
    },
    {
      name: 'empty with a long sync error',
      ready: 'games-empty',
      setup: async () => presetSignedIn(page, await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [longError] })),
    },
  ];
  for (const c of cases) {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await c.setup();
    await page.goto('/#/games');
    await page.reload();
    await expect(page.getByTestId(c.ready), c.name).toBeVisible();
    expect(await pageOverflow(page), `${c.name}: sideways overflow`).toBeLessThanOrEqual(0);
  }
});
