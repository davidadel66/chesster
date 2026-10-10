import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { matchGame } from '../src/games/match';
import type { PlayedGame } from '../src/games/match';
import { sanToUci } from '../src/games/lichess';
import { lineMoves, moveLabel, sanLine } from '../src/tree/format';
import type { BandTree, OpeningTree } from '../src/tree/types';
import { DEFAULT_USER, installFakeSupabase, presetSignedIn } from './fakes/account';
import type { FakeConnection } from './fakes/account';

// Profiles spec, ticket 03: #/games over the account's games (synced by the server, faked here), the
// connection status with Refresh and the refresh on open, the signed-out prompt, and the progress page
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
const stale = (): FakeConnection => ({ ...fresh(), last_synced_at: new Date(Date.now() - 30 * 60_000).toISOString() });

const report = (page: Page) => page.getByTestId('games-report');

test('signed out: the prompt with Sign in; the progress page has no games section, the headers link to Games', async ({ page }) => {
  await installFakeSupabase(page);
  await page.goto('/#/progress');
  await expect(page.getByTestId('progress-games')).toHaveCount(0);
  await page.getByTestId('nav-games').click();
  await expect(page.getByTestId('games-signed-out')).toBeVisible();
  await expect(page.getByTestId('games-signin')).toHaveAttribute('href', '#/profile');
  await expect(report(page)).toHaveCount(0);
});

test('signed in: the status row, the report over the account’s games with filters, charts, the top opening, the list and the review popup; a stale connection refreshes on open and Refresh pulls the new game', async ({ page }) => {
  const sicBand = bandOf(SICILIAN, '1400-1800');
  const sicFirst = sicBand.nodes[sicBand.nodes.root.children[0]];
  const games = [
    stored(played('g1inbook', lineMoves(TREE, band, firstLeaf).map((m) => m.san), 'win', 'white', 1_700_000_001_000), TREE),
    stored(played('g2youa3', [...trunk, first.opponentMove!.san, 'a3', 'a6'], 'loss', 'white', 1_700_000_002_000), TREE),
    stored(played('g3offtr', [...trunk, 'a5', 'd4'], 'win', 'white', 1_700_000_003_000), TREE),
    stored(played('g4sicil', ['e4', 'c5', sicFirst.opponentMove!.san, 'a6'], 'loss', 'black', 1_700_000_004_000), SICILIAN),
  ];
  const pending = [stored(played('g5late', [...trunk, first.opponentMove!.san, 'h3', 'a6'], 'loss', 'white', 1_700_000_005_000), TREE)];
  const fake = await installFakeSupabase(page, { remote: { version: 1, moves: {}, index: {}, days: {}, goal: 20 }, connections: [stale()], games, pendingGames: [] });
  await presetSignedIn(page, fake);

  await page.goto('/#/games');
  // Stale: a refresh on open (one POST /api/sync), then the status reads synced just now.
  await expect.poll(() => fake.requests.filter((r) => r === 'POST /api/sync').length).toBe(1);
  await expect(page.getByTestId('status-lichess')).toContainText('DavidOnLichess');
  await expect(page.getByTestId('status-lichess')).toContainText('synced just now');
  await expect(page.getByTestId('games-notice')).toHaveText('No new games.');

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
  await expect(report(page).getByTestId('games-hotspot').first(), 'two games now: the Italian hotspot leads').toContainText(/you played (a3, h3|h3, a3) · 2 games/);
});

test('signed in with a fresh connection: no refresh on open; with no connection the status points to the profile and the report is empty', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: { version: 1, moves: {}, index: {}, days: {}, goal: 20 }, connections: [fresh()] });
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(page.getByTestId('status-lichess')).toContainText('synced just now');
  await expect(page.getByTestId('games-empty')).toBeVisible();
  await page.waitForTimeout(500);
  expect(fake.requests.filter((r) => r === 'POST /api/sync')).toEqual([]);

  fake.connections = [];
  await page.reload();
  await expect(page.getByTestId('games-connect')).toHaveAttribute('href', '#/profile');
  await expect(page.getByTestId('games-refresh')).toBeDisabled();
  expect(DEFAULT_USER.id).toBeTruthy();
});
