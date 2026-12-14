import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { ANALYSIS_VERSION, fensAlong } from '../src/analysis/derive';
import { positionKey } from '../src/analysis/positionCache';
import { finishedEval } from '../src/game/finished';
import { ANALYSIS_ENGINE, analysisRow } from '../src/analysis/queue';
import { matchGame } from '../src/games/match';
import type { PlayedGame } from '../src/games/match';
import { sanToUci } from '../src/games/lichess';
import type { GameSummary } from '../src/progress/progress';
import { lineMoves, sanLine } from '../src/tree/format';
import { oneTree } from '../src/tree/types';
import type { OpeningTree } from '../src/tree/types';
import { DEFAULT_FILTERS, RESULT_LABEL, SPEED_LABEL, analysedGames, filterGames, formatPercent, headline, stageMeta, stageRows, stageValue } from '../src/analysis/aggregate';
import type { AnalysedGame, GamesFilters, StageRow } from '../src/analysis/aggregate';
import { GRADE_LABEL, SITE_LABEL, gameDate, gameDrill, gameRow, moveNumberAt, moveSentence, openPly } from '../src/analysis/oneGame';
import { SIDE_LABEL, openingById } from '../src/openings';
import { GAMES_EXEMPT, boxesIn } from './cardless';
import { DEFAULT_USER, FAKE_URL, installFakeSupabase, presetSignedIn, syncedAgo } from './fakes/account';
import { FIXTURES, analysedFixtures } from './fakes/analysis';
import type { FakeConnection } from './fakes/account';
import { FAKE_ENGINE_URL, fakeEvals, installFakeEngine, mostAtOnce } from './fakes/engine';

// Profiles spec, ticket 03 (and the games-states slice: one state block at a time, paging, 390px): #/games over the account's games (synced by the server, faked here), the
// connection status with Refresh and the sync on visit (ADR 0004), the signed-out prompt, and the progress page
// trimmed to the openings. The games are the real matcher's summaries of fixture move lists, as the server would
// store them, each with an analysis row (game-analysis 04's page counts analysed games); the stage-first page
// itself is checked at the end over e2e/fakes/analysis.ts.

const TREE = JSON.parse(readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree;
const SICILIAN = JSON.parse(readFileSync(new URL('../src/data/sicilian.tree.json', import.meta.url), 'utf8')) as OpeningTree;
const band = oneTree(TREE);
const trunk = sanLine(TREE.trunk);
const first = band.nodes[band.nodes.root.children[0]];
const firstLeaf = (() => {
  let id = band.nodes.root.children[0];
  while (band.nodes[id].children.length) id = band.nodes[id].children[0];
  return id;
})();

/** A day ago, give or take: inside the page's default 3 months. */
const RECENT = Date.now() - 86_400_000;
const played = (id: string, sans: string[], result: PlayedGame['result'], side: 'white' | 'black' = 'white', playedAt = RECENT): PlayedGame => ({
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

/** The page's analysis (the headline over the analysed games) and its game count. */
const report = (page: Page) => page.getByTestId('games-headline');
const gameCount = (page: Page) => page.getByTestId('headline-games');
const movesOfGame = (g: { summary: unknown }) => (g.summary as GameSummary).moves!;
/** Each game's analysis row, as the queue would write it with the fake engine's evals. */
const rowsFor = (games: { id: string; summary: unknown }[]) =>
  games.map((g) => analysisRow(g.id, g.summary as GameSummary, fakeEvals(movesOfGame(g)), [...movesOfGame(g), null], Date.now()));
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
  const sicBand = oneTree(SICILIAN);
  const sicFirst = sicBand.nodes[sicBand.nodes.root.children[0]];
  return [
    stored(played('g1inbook', lineMoves(TREE, band, firstLeaf).map((m) => m.san), 'win', 'white', RECENT + 1_000), TREE),
    stored(played('g2youa3', [...trunk, first.opponentMove!.san, 'a3', 'a6'], 'loss', 'white', RECENT + 2_000), TREE),
    stored(played('g3offtr', [...trunk, 'a5', 'd4'], 'win', 'white', RECENT + 3_000), TREE),
    stored(played('g4sicil', ['e4', 'c5', sicFirst.opponentMove!.san, 'a6'], 'loss', 'black', RECENT + 4_000), SICILIAN),
  ];
}

/** The four games' rows and the late game's (g5late, which a sync adds in some tests): every game analysed. */
const allRows = () => rowsFor([...fourGames(), stored(played('g5late', [...trunk, first.opponentMove!.san, 'h3', 'a6'], 'loss', 'white', RECENT + 5_000), TREE)]);

test('signed out: the prompt with Sign in; the progress page has no games section, the headers link to My Games', async ({ page }) => {
  await installFakeSupabase(page);
  await page.goto('/#/progress');
  await expect(page.getByTestId('progress-games')).toHaveCount(0);
  await expect(page.getByTestId('nav-games')).toHaveText('My Games');
  await page.getByTestId('nav-games').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('My Games');
  await expect(page.getByTestId('games-signed-out')).toBeVisible();
  await expect(page.getByTestId('games-signin')).toHaveAttribute('href', '#/profile');
  await expect(report(page)).toHaveCount(0);
  await expect(states(page), 'one state block').toHaveCount(1);
  await expect(page.getByTestId('games-status')).toHaveCount(0);
});

test('signed in: the status row and the analysis over the account’s games; a stale connection syncs on the visit and Refresh pulls the new game', async ({ page }) => {
  const games = fourGames();
  const pending = [stored(played('g5late', [...trunk, first.opponentMove!.san, 'h3', 'a6'], 'loss', 'white', RECENT + 5_000), TREE)];
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [stale()], games, pendingGames: [], analysis: rowsFor([...games, ...pending]) });
  await presetSignedIn(page, fake);

  await page.goto('/#/games');
  // Stale: the visit syncs (one POST /api/sync), quietly; then the status reads synced just now.
  await expect.poll(() => syncs(fake)).toBe(1);
  await expect(page.getByTestId('status-lichess')).toContainText('DavidOnLichess');
  await expect(page.getByTestId('status-lichess')).toContainText('synced just now');
  await expect(page.getByTestId('games-notice')).toHaveCount(0);
  await expect(gameCount(page)).toHaveText('4');
  await expect(page.getByTestId('games-analysis'), 'every game analysed: no count').toHaveCount(0);

  // Refresh: the server has a new game; it joins the page.
  fake.pendingGames = pending;
  await page.getByTestId('games-refresh').click();
  await expect(page.getByTestId('games-notice')).toHaveText('1 new game.');
  await expect(gameCount(page)).toHaveText('5');
});

test('signed in, connected with no games yet: one message with when it synced and Refresh; no sync on the visit while fresh', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], analysis: allRows() });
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

  // Refresh brings the first game: the empty message gives way to the status row and the analysis.
  fake.pendingGames = [stored(played('g1inbook', lineMoves(TREE, band, firstLeaf).map((m) => m.san), 'win'), TREE)];
  await empty.getByTestId('games-refresh').click();
  await expect(gameCount(page)).toHaveText('1');
  await expect(page.getByTestId('games-empty')).toHaveCount(0);
  await expect(page.getByTestId('games-notice')).toHaveText('1 new game.');
});

test('sync on visit: a stale site syncs once in the background; the stored games show meanwhile and the page updates when it lands; moving between pages syncs no more', async ({ page }) => {
  const pending = [stored(played('g5late', [...trunk, first.opponentMove!.san, 'h3', 'a6'], 'loss', 'white', RECENT + 5_000), TREE)];
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [{ ...fresh(), last_synced_at: syncedAgo(20) }], games: fourGames(), pendingGames: pending, analysis: allRows() });
  let release = () => {};
  fake.syncHold = new Promise<void>((r) => (release = r));
  await presetSignedIn(page, fake);
  await page.goto('/#/progress');
  await expect.poll(() => syncs(fake), 'the visit syncs from any page').toBe(1);

  // On Games while it runs: the stored games, the old synced text, and Syncing… where Refresh is.
  await goHash(page, '#/games');
  await expect(gameCount(page)).toHaveText('4');
  await expect(page.getByTestId('status-lichess')).toContainText('synced 20 min ago');
  await expect(page.getByTestId('games-refresh')).toHaveText('Syncing…');
  await expect(page.getByTestId('games-refresh')).toBeDisabled();

  release();
  await expect(gameCount(page)).toHaveText('5');
  await expect(page.getByTestId('status-lichess')).toContainText('synced just now');
  await expect(page.getByTestId('games-refresh')).toHaveText('Refresh');
  await expect(page.getByTestId('games-notice')).toHaveCount(0);

  // Route changes are the same visit: no further sync.
  await goHash(page, '#/profile');
  await expect(page.getByTestId('connection-lichess-status')).toHaveText('synced just now');
  await goHash(page, '#/games');
  await expect(gameCount(page)).toHaveText('5');
  await page.waitForTimeout(500);
  expect(syncs(fake)).toBe(1);
});

test('sync on visit: a site synced a minute ago triggers none, on any page', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [{ ...fresh(), last_synced_at: syncedAgo(1) }], games: fourGames(), analysis: allRows() });
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(page.getByTestId('status-lichess')).toContainText('synced 1 min ago');
  await expect(page.getByTestId('games-refresh')).toHaveText('Refresh');
  await goHash(page, '#/profile');
  await expect(page.getByTestId('connection-lichess-status')).toHaveText('synced 1 min ago');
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

test('sync on return: a tab shown again 3 minutes after its sync syncs once and the page updates; shown again after 1 minute, nothing, not even a read', async ({ page }) => {
  const pending = [stored(played('g5late', [...trunk, first.opponentMove!.san, 'h3', 'a6'], 'loss', 'white', RECENT + 5_000), TREE)];
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fourGames(), pendingGames: pending, analysis: allRows() });
  fake.syncThrottle = 'on';
  await stubVisibility(page);
  await page.clock.install();
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(page.getByTestId('status-lichess')).toContainText('synced just now');
  await expect(gameCount(page)).toHaveText('4');

  // Hidden, then shown 1 minute after its sync: the tab does nothing, without asking the server.
  const reads = siteReads(fake);
  await setVisible(page, false);
  await page.clock.fastForward('01:00');
  await setVisible(page, true);
  await page.waitForTimeout(500);
  expect(syncs(fake)).toBe(0);
  expect(siteReads(fake)).toBe(reads);

  // Hidden until 3 minutes after its sync: showing it syncs once in the background, and the page updates.
  await setVisible(page, false);
  await page.clock.fastForward('02:00');
  fake.aheadMs = 3 * 60_000; // the server's clock moves with the page's
  await setVisible(page, true);
  await expect.poll(() => syncs(fake)).toBe(1);
  await expect(gameCount(page)).toHaveText('5');
  await expect(page.getByTestId('games-refresh')).toHaveText('Refresh');
  expect(siteReads(fake), 'the sync is posted from what the tab knows, with no read of the connections').toBe(reads);

  // Hidden and shown again a minute after that sync: nothing.
  await setVisible(page, false);
  await page.clock.fastForward('01:00');
  fake.aheadMs = 4 * 60_000;
  await setVisible(page, true);
  await page.waitForTimeout(500);
  expect(syncs(fake)).toBe(1);

  // And 3 minutes after it: once more.
  await setVisible(page, false);
  await page.clock.fastForward('02:00');
  fake.aheadMs = 6 * 60_000;
  await setVisible(page, true);
  await expect.poll(() => syncs(fake)).toBe(2);
  expect(fake.siteSyncs, 'each was worked by the server: the throttle held neither').toEqual(['lichess', 'lichess']);
});

test('sync on return: showing the tab while the visit sync still runs starts no second one', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [{ ...fresh(), last_synced_at: syncedAgo(20) }], games: fourGames(), analysis: allRows() });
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
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [{ ...fresh(), last_synced_at: syncedAgo(1) }], games: fourGames(), analysis: allRows() });
  await stubVisibility(page);
  await page.clock.install();
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(page.getByTestId('status-lichess')).toContainText('synced 1 min ago');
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

// ---- One account store (fast-sync 02): the connections, the games and the analysis rows are read once, by Root.

/** GETs of a table through the Data API (the Disconnect dialog's count is a HEAD, the queue's writes are POSTs). */
const gets = (fake: { requests: string[] }, table: 'connections' | 'games' | 'game_analysis') => fake.requests.filter((r) => r.startsWith(`GET /rest/v1/${table}?`)).length;
const storeReads = (fake: { requests: string[] }) => ({ connections: gets(fake, 'connections'), games: gets(fake, 'games'), analysis: gets(fake, 'game_analysis') });
/** The store's one read of each: the analysis queue works from the store and reads nothing itself (fast-sync 03). */
const readOnce = () => ({ connections: 1, games: 1, analysis: 1 });

test('one store: a visit with a fresh site reads the connections, the games and the analysis rows once each, and syncs nothing', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fourGames(), analysis: allRows() });
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(gameCount(page)).toHaveText('4');
  await expect.poll(() => storeReads(fake), 'one read each from Root, the queue’s included').toEqual(readOnce());
  await page.waitForTimeout(500);
  expect(storeReads(fake), 'and no more').toEqual(readOnce());
  expect(syncs(fake)).toBe(0);
});

test('one store: a stale site with nothing new costs one sync and no read after it; the status line comes from the answer', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [stale()], games: fourGames(), analysis: allRows() });
  let release = () => {};
  fake.syncHold = new Promise<void>((r) => (release = r));
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  // While the sync is held: the store has read each once.
  await expect(gameCount(page)).toHaveText('4');
  await expect(page.getByTestId('status-lichess')).toContainText('synced 30 min ago');
  await expect.poll(() => syncs(fake)).toBe(1);
  expect(storeReads(fake)).toEqual(readOnce());

  release();
  await expect(page.getByTestId('status-lichess')).toContainText('synced just now');
  await expect(page.getByTestId('games-refresh')).toHaveText('Refresh');
  await page.waitForTimeout(500);
  expect(storeReads(fake), 'nothing is read again for a sync that changed nothing').toEqual(readOnce());
  expect(syncs(fake)).toBe(1);
});

test('one store: Games → Profile → Games reads nothing again', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fourGames(), analysis: allRows() });
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(gameCount(page)).toHaveText('4');
  await expect.poll(() => storeReads(fake)).toEqual(readOnce());

  await goHash(page, '#/profile');
  await expect(page.getByTestId('connection-lichess-status')).toHaveText('synced just now');
  await expect(page.getByTestId('connection-lichess-count')).toContainText('4');
  await goHash(page, '#/games');
  await expect(gameCount(page)).toHaveText('4');
  await expect(page.getByTestId('games-loading'), 'no loading state on the way back').toHaveCount(0);
  await page.waitForTimeout(500);
  expect(storeReads(fake)).toEqual(readOnce());
});

test('one store: the games show while the analysis rows are still being read, with no analysed count; the rows fill in when they land', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fourGames(), analysis: allRows() });
  let release = () => {};
  fake.analysisHold = new Promise<void>((r) => (release = r));
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  // The status and the games themselves: no Loading…, no count of analysed games, no numbers yet.
  await expect(page.getByTestId('games-status')).toBeVisible();
  const list = page.getByTestId('games-list');
  await expect(list.getByTestId('game-row')).toHaveCount(4);
  await expect(list.getByTestId('game-row').first()).toContainText('Sicilian');
  await expect(list.getByTestId('game-row').first()).toBeDisabled();
  await expect(list.getByTestId('game-row-accuracy').first()).toHaveText('–');
  await expect(page.getByTestId('games-loading')).toHaveCount(0);
  await expect(page.getByTestId('games-analysis'), 'no “Analysing 0 of 4” before the rows are read').toHaveCount(0);
  await expect(page.getByTestId('analysis-progress')).toHaveCount(0);
  await expect(report(page)).toHaveCount(0);

  release();
  await expect(gameCount(page)).toHaveText('4');
  await expect(list.getByTestId('game-row').first()).toBeEnabled();
  await expect(list.getByTestId('game-row-accuracy').first()).not.toHaveText('–');
  await expect(page.getByTestId('games-analysis'), 'every game analysed: still no count').toHaveCount(0);
});

test('one store: “synced just now” reads “synced 2 min ago” two minutes later, on My Games and on the Profile tile, with no request made', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fourGames(), analysis: allRows() });
  await page.clock.install();
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(page.getByTestId('status-lichess')).toContainText('synced just now');
  await expect.poll(() => storeReads(fake)).toEqual(readOnce());
  const made = fake.requests.length;
  await page.clock.fastForward('02:00');
  await expect(page.getByTestId('status-lichess')).toContainText('synced 2 min ago');

  await goHash(page, '#/profile');
  await expect(page.getByTestId('connection-lichess-status')).toHaveText('synced 2 min ago');
  await page.clock.fastForward('01:00');
  await expect(page.getByTestId('connection-lichess-status')).toHaveText('synced 3 min ago');
  // The debounced save of the progress record may land meanwhile: not the status lines' doing.
  const since = fake.requests.slice(made).filter((r) => !r.startsWith('POST /rest/v1/progress'));
  expect(since, 'the lines tick on the page’s own clock').toEqual([]);
});

// ---- A first sync in small calls (fast-sync 08): the months land one a call, newest first, with one line of progress.

test('a first sync in small calls: the first month’s games are on the page, and being analysed, while the second call is held; the button names the month; the end counts every game and nothing is read again', async ({ page }) => {
  const [g1, g2, g3, g4] = fourGames().map((g) => ({ ...g, platform: 'chesscom' as const, summary: { ...(g.summary as GameSummary), source: 'chesscom' as const } }));
  // Never synced, its one attempt failed a moment ago: the visit leaves it alone, so Refresh starts the first sync.
  const site: FakeConnection = { platform: 'chesscom', username: 'davidb', verified: false, last_synced_at: null, last_attempt_at: new Date().toISOString(), last_error: 'Chess.com did not answer' };
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [site] });
  fake.syncChunks = [
    { platform: 'chesscom', month: '2026/11', games: [g4, g3] },
    { platform: 'chesscom', month: '2026/10', games: [g2] },
    { platform: 'chesscom', month: '2026/09', games: [g1] },
  ];
  let release = () => {};
  fake.syncCallHolds = [null, new Promise<void>((r) => (release = r))];
  await installFakeEngine(page, [g1, g2, g3, g4].map(movesOf), { delayMs: 20, cores: 2 });
  await presetSignedIn(page, fake);
  await page.goto(`/?engine=${FAKE_ENGINE_URL}#/games`);
  await expect(page.getByTestId('games-empty')).toBeVisible();
  await page.waitForTimeout(300);
  expect(syncs(fake), 'no sync on the visit').toBe(0);

  await page.getByTestId('games-refresh').click();
  // The first call's games are there while the second call (October) is held.
  await expect(gameCount(page)).toHaveText('2');
  await expect(page.getByTestId('games-refresh')).toHaveText('Syncing · Oct 2026');
  await expect(page.getByTestId('games-refresh')).toBeDisabled();
  await expect(page.getByTestId('status-chesscom')).toContainText('not synced yet');
  await expect.poll(() => [...fake.analysisPosts].sort(), 'the newest month is analysed while the older ones are still coming').toEqual(['g3offtr', 'g4sicil']);
  expect(syncs(fake)).toBe(2);
  expect(fake.games).toHaveLength(2);

  release();
  await expect(page.getByTestId('status-chesscom')).toContainText('synced just now');
  await expect(page.getByTestId('games-refresh')).toHaveText('Refresh');
  await expect(page.getByTestId('games-notice')).toHaveText('4 new games.');
  await expect(gameCount(page)).toHaveText('4');
  await expect.poll(() => fake.analysis.length, 'the later months’ games join the queue').toBe(4);
  expect(syncs(fake), 'one call a month').toBe(3);
  expect(storeReads(fake), 'no GET of the games after the first').toEqual(readOnce());
});

// ---- The answer carries the games (fast-sync 07): the rows a sync wrote are merged into the store, not read.

test('the answer carries the games: a sync that adds a game shows it on My Games and on the Profile with nothing read again', async ({ page }) => {
  const pending = [stored(played('g5late', [...trunk, first.opponentMove!.san, 'h3', 'a6'], 'loss', 'white', RECENT + 5_000), TREE)];
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fourGames(), analysis: allRows() });
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(gameCount(page)).toHaveText('4');
  await expect(page.getByTestId('games-list').getByTestId('game-row')).toHaveCount(4);
  await expect.poll(() => storeReads(fake)).toEqual(readOnce());

  fake.pendingGames = pending;
  await page.getByTestId('games-refresh').click();
  await expect(page.getByTestId('games-notice')).toHaveText('1 new game.');
  await expect(gameCount(page)).toHaveText('5');
  // The new game heads the list (newest first), with its analysis row from the store.
  const rows = page.getByTestId('games-list').getByTestId('game-row');
  await expect(rows).toHaveCount(5);
  await expect(rows.first()).toHaveAttribute('data-id', 'g5late');
  // The Profile's figures follow from the same store.
  await goHash(page, '#/profile');
  await expect(page.getByTestId('connection-lichess-count')).toHaveText('5games');
  await page.waitForTimeout(500);
  expect(storeReads(fake), 'no GET after the visit’s: the answer’s row was merged').toEqual(readOnce());
});

test('the answer carries the games: past what an answer carries it says `reload`, and the games are read once more', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fourGames(), analysis: allRows() });
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(gameCount(page)).toHaveText('4');
  fake.pendingGames = [stored(played('g5late', [...trunk, first.opponentMove!.san, 'h3', 'a6'], 'loss', 'white', RECENT + 5_000), TREE)];
  fake.syncCarries = 'reload';
  await page.getByTestId('games-refresh').click();
  await expect(gameCount(page)).toHaveText('5');
  await page.waitForTimeout(300);
  expect(storeReads(fake)).toEqual({ connections: 1, games: 2, analysis: 1 });
});

test('the answer carries the games: a server from before the rows still works, the games read again when it added some', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fourGames(), analysis: allRows() });
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(gameCount(page)).toHaveText('4');
  fake.syncCarries = 'nothing';
  await page.getByTestId('games-refresh').click();
  await expect(page.getByTestId('games-notice')).toHaveText('No new games.');
  await page.waitForTimeout(300);
  expect(storeReads(fake), 'nothing added: nothing read').toEqual(readOnce());
  fake.pendingGames = [stored(played('g5late', [...trunk, first.opponentMove!.san, 'h3', 'a6'], 'loss', 'white', RECENT + 5_000), TREE)];
  await page.getByTestId('games-refresh').click();
  await expect(gameCount(page)).toHaveText('5');
  await page.waitForTimeout(300);
  expect(storeReads(fake)).toEqual({ connections: 1, games: 2, analysis: 1 });
});

test('the answer carries the games: a visit’s sync that began before the games were read still merges its row once they are', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [stale()], games: fourGames(), pendingGames: [lateGame()], analysis: allRows() });
  let release = () => {};
  fake.syncHold = new Promise<void>((r) => (release = r));
  let releaseGames = () => {};
  fake.gamesHold = new Promise<void>((r) => (releaseGames = r));
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect.poll(() => syncs(fake), 'the sync is posted while the games are still being read').toBe(1);
  releaseGames();
  // The list's rows (the headline counts analysed games, and the late game's seeded row went when the games landed without it).
  const rows = page.getByTestId('games-list').getByTestId('game-row');
  await expect(rows).toHaveCount(4);
  release();
  await expect(rows).toHaveCount(5);
  await expect(rows.first()).toHaveAttribute('data-id', 'g5late');
  await page.waitForTimeout(300);
  expect(storeReads(fake)).toEqual(readOnce());
});

test('the answer carries the games: an answer landing while the games are still being read is not merged; they are read again', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [stale()], games: fourGames(), pendingGames: [lateGame()], analysis: allRows() });
  let releaseGames = () => {};
  fake.gamesHold = new Promise<void>((r) => (releaseGames = r));
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  // The read on its way may be from before the sync wrote: a second one replaces it.
  await expect.poll(() => storeReads(fake).games).toBe(2);
  releaseGames();
  await expect(gameCount(page)).toHaveText('5');
  await page.waitForTimeout(300);
  expect(storeReads(fake)).toEqual({ connections: 1, games: 2, analysis: 1 });
});

// fast-sync 06: the server re-matched a stored game (a summary-version bump; the sites aren't asked, which
// api/sync.test.ts asserts). The answer's row is merged and the queue derives the game's analysis row again.
test('a re-matched game: a sync answering `changed: 1` moves the game’s book depth on the page, with no read, no engine and no reload', async ({ page }) => {
  const games = fourGames();
  const before = games[1]; // g2youa3
  const was = before.summary as GameSummary;
  expect(was.inBookPlies).toBeGreaterThan(2);
  const now: GameSummary = { ...was, inBookPlies: was.inBookPlies - 2 };
  const moves = movesOfGame(before);
  const rowWith = (summary: GameSummary) => analysisRow(before.id, summary, fakeEvals(moves), [...moves, null], Date.now());
  const bookShare = (summary: GameSummary) => gameRow({ id: before.id, game: summary, row: rowWith(summary) }).stages.find((s) => s.stage === 'book')!.share;
  expect(bookShare(now)).toBeLessThan(bookShare(was));

  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games, analysis: rowsFor(games) });
  await presetSignedIn(page, fake);
  await page.goto('/#/games'); // the real engine is a 404: deriving a row again never needs it
  const book = page.locator('[data-testid="game-row"][data-id="g2youa3"]').getByTestId('game-row-stages').locator('[data-stage="book"]');
  const shown = () => book.evaluate((e) => Number((e as unknown as { style: { flexGrow: string } }).style.flexGrow));
  await expect.poll(shown).toBeCloseTo(bookShare(was), 5);
  await page.evaluate(() => ((globalThis as unknown as { stayed?: boolean }).stayed = true)); // gone if the page loads again

  fake.pendingRewrites = [{ ...before, summary: now }];
  await page.getByTestId('games-refresh').click();
  await expect(page.getByTestId('games-notice')).toHaveText('No new games.');
  await expect.poll(shown, 'the stage bar follows the new book depth').toBeCloseTo(bookShare(now), 5);
  await expect(gameCount(page)).toHaveText('4');
  await expect.poll(() => (fake.analysis.find((r) => r.id === 'g2youa3')!.stages as { book: number }).book).toBe(now.inBookPlies);
  expect(fake.analysis.find((r) => r.id === 'g2youa3')!.evals, 'the same evals: derived again, not analysed').toEqual(fakeEvals(moves));
  await page.waitForTimeout(300);
  expect(fake.analysisPosts, 'only the re-matched game’s row is written').toEqual(['g2youa3']);
  expect(storeReads(fake), 'nothing read again').toEqual(readOnce());
  expect(await page.evaluate(() => (globalThis as unknown as { stayed?: boolean }).stayed), 'no page load').toBe(true);
});

test('sync on return: a tab shown again long after its visit, but soon after a Refresh, syncs nothing', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [{ ...fresh(), last_synced_at: syncedAgo(1) }], games: fourGames(), analysis: allRows() });
  await stubVisibility(page);
  await page.clock.install();
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(page.getByTestId('status-lichess')).toContainText('synced 1 min ago');
  // A Refresh: the store's connections now say the site just synced; what the visit's check learned still says a minute ago.
  await page.getByTestId('games-refresh').click();
  await expect(page.getByTestId('games-notice')).toHaveText('No new games.');
  expect(syncs(fake)).toBe(1);
  // Shown again 90 seconds later: 2½ minutes since the sync the tab first knew of, 1½ since the Refresh.
  await setVisible(page, false);
  await page.clock.fastForward('01:30');
  await setVisible(page, true);
  await page.waitForTimeout(500);
  expect(syncs(fake), 'what the tab first learned is stale, but the store knows of the Refresh').toBe(1);
});

test('sync on visit: a throttled answer reads as already fresh, with no error', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [{ ...fresh(), last_synced_at: syncedAgo(20) }], games: fourGames(), analysis: allRows() });
  fake.syncThrottle = 'skip'; // the server says it synced recently, whatever the page last read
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
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [stale()], games: fourGames(), analysis: allRows() });
  fake.syncDown = true;
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(page.getByTestId('games-notice')).toHaveText('The sync failed: the sync is down');
  await expect(gameCount(page)).toHaveText('4');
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
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fourGames(), analysis: allRows() });
  fake.connectionsDown = true;
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  const error = page.getByTestId('games-error');
  await expect(error).toBeVisible();
  await expect(error).toContainText('Your games didn’t load');
  await expect(error, 'never the raw error').not.toContainText('the database is unavailable');
  await expect(page.getByTestId('games-no-site')).toHaveCount(0);
  await expect(states(page), 'one state block').toHaveCount(1);
  fake.connectionsDown = false;
  await error.getByTestId('games-retry').click();
  await expect(page.getByTestId('games-status')).toBeVisible();
  await expect(page.getByTestId('status-lichess')).toContainText('synced just now');
  await expect(page.getByTestId('games-error')).toHaveCount(0);
});

test('a failed load says it in short text, never the raw error: a database error is the title alone; no answer at all says accounts are offline', async ({ page }) => {
  test.setTimeout(60_000);
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fourGames(), analysis: allRows() });
  fake.gamesDown = true;
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  const error = page.getByTestId('games-error');
  await expect(error).toBeVisible();
  await expect(error.getByTestId('games-error-detail')).toHaveCount(0);
  await expect(error).not.toContainText('the database is unavailable');
  // No answer (a paused project's host doesn't resolve): the read's TypeError becomes one line. supabase-js
  // retries a failed GET three times (1 + 2 + 4 s) before it gives up.
  fake.gamesDown = false;
  await page.route(`${FAKE_URL}/rest/v1/games**`, (route) => route.abort('failed'));
  await page.reload();
  await expect(error.getByTestId('games-error-detail')).toHaveText('Accounts are offline right now', { timeout: 20_000 });
  await expect(error).not.toContainText('Failed to fetch');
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
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fourGames(), analysis: allRows() });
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
  await expect(gameCount(page)).toHaveText('4');
  await expect(page.getByTestId('games-loading')).toHaveCount(0);
  await expect(page.getByTestId('games-status')).toBeVisible();
});

test('a failed load: the message with Retry, and Retry brings the games', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fourGames(), analysis: allRows() });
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
  await expect(gameCount(page)).toHaveText('4');
  await expect(page.getByTestId('games-error')).toHaveCount(0);
});

test('a reload that fails after a Refresh keeps the games on screen and says so', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fourGames(), analysis: allRows() });
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(gameCount(page)).toHaveText('4');
  // The sync adds more games than its answer carries (`reload`), so the games are read again: that read fails.
  fake.pendingGames = [stored(played('g5late', [...trunk, first.opponentMove!.san, 'h3', 'a6'], 'loss', 'white', RECENT + 5_000), TREE)];
  fake.syncCarries = 'reload';
  fake.gamesDown = true;
  await page.getByTestId('games-refresh').click();
  await expect(page.getByTestId('games-notice')).toHaveText('Your games didn’t reload', { useInnerText: true });
  await expect(page.getByTestId('games-notice'), 'never the raw error').not.toContainText('the database is unavailable');
  await expect(gameCount(page)).toHaveText('4');
  await expect(page.getByTestId('games-error')).toHaveCount(0);
  // The next Refresh adds nothing, but the games on show are behind: they are read again, and the note goes.
  fake.gamesDown = false;
  fake.syncCarries = 'games';
  await page.getByTestId('games-refresh').click();
  await expect(gameCount(page)).toHaveText('5');
  await expect(page.getByTestId('games-notice')).toHaveText('No new games.');
});

test('more games than one page: every game is read', async ({ page }) => {
  const g = fourGames()[0];
  const many = Array.from({ length: 1001 }, (_, i) => ({ ...g, id: `g${String(i).padStart(4, '0')}` }));
  const row = rowsFor([g])[0]; // one derivation, copied: the games are copies too
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: many, analysis: many.map((m) => ({ ...row, id: m.id })) });
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(gameCount(page)).toHaveText('1001');
  const reads = fake.requests.filter((r) => r.startsWith('GET /rest/v1/games'));
  expect(reads.some((r) => r.includes('offset=1000')), 'a second page after the first thousand').toBe(true);
});

test('signing out on another tab clears the games from this one', async ({ page, context }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fourGames(), analysis: allRows() });
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(gameCount(page)).toHaveText('4');

  const other = await context.newPage();
  await installFakeSupabase(other, { remote: EMPTY_RECORD, connections: [fresh()] }).then((s) => (s.signedIn = true));
  await other.goto('/#/profile');
  await other.getByTestId('signout').click();

  await expect(page.getByTestId('games-signed-out')).toBeVisible();
  await expect(report(page)).toHaveCount(0);
  await expect(page.getByTestId('games-status')).toHaveCount(0);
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

test('each state on the page with no box: a title, at most one line and one button (ui-ux 09)', async ({ page }) => {
  const cases: { name: string; ready: string; setup: () => Promise<void> }[] = [
    { name: 'signed out', ready: 'games-signed-out', setup: async () => void (await installFakeSupabase(page)) },
    { name: 'no site', ready: 'games-no-site', setup: async () => presetSignedIn(page, await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [] })) },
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
    { name: 'empty', ready: 'games-empty', setup: async () => presetSignedIn(page, await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()] })) },
  ];
  for (const c of cases) {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await c.setup();
    await page.goto('/#/games');
    await page.reload();
    const state = page.getByTestId(c.ready);
    await expect(state, c.name).toBeVisible();
    expect(await boxesIn(state, { fills: '.btn-primary' }), `${c.name}: no box`).toEqual([]);
    expect(await state.locator('p:not(.games-state-title)').count(), `${c.name}: at most one line`).toBeLessThanOrEqual(1);
    expect(await state.locator('a, button').count(), `${c.name}: at most one action`).toBeLessThanOrEqual(1);
  }
});

// ---- The analysis queue (game-analysis 03): the fake engine worker (e2e/fakes/engine.ts) through `?engine=`.

const movesOf = (g: { summary: unknown }) => (g.summary as GameSummary).moves!;
const analysisWrites = (fake: { requests: string[] }) => fake.requests.filter((r) => r.startsWith('POST /rest/v1/game_analysis')).length;
const analysisReads = (fake: { requests: string[] }) => fake.requests.filter((r) => r.startsWith('GET /rest/v1/game_analysis')).length;
/** Hides or shows the tab, as the browser would: `visibilityState` and the `visibilitychange` event. */
const setHidden = (page: Page, hidden: boolean) =>
  page.evaluate((h) => {
    const doc = (globalThis as unknown as { document: { dispatchEvent(e: unknown): void } }).document;
    Object.defineProperty(doc, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
    doc.dispatchEvent(new (globalThis as unknown as { Event: new (t: string) => unknown }).Event('visibilitychange'));
  }, hidden);

test('analysis queue: one worker (two cores) analyses every game, newest first, at 100,000 nodes a position; one row each; the bar moves, the time left shows after three games, then the bar goes; a reload analyses nothing again', async ({ page }) => {
  const games = fourGames();
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games });
  const engine = await installFakeEngine(page, games.map(movesOf), { delayMs: 100, cores: 2 });
  await presetSignedIn(page, fake);
  await page.goto(`/?engine=${FAKE_ENGINE_URL}#/games`);
  const count = page.getByTestId('games-analysis');
  await expect(count).toHaveText(/^Analysing [0-3] of 4$/);
  await expect(count).toHaveText(/^Analysing [1-3] of 4$/);
  await expect(page.getByRole('progressbar', { name: 'Games analysed' })).toHaveAttribute('aria-valuenow', /^[1-3]$/);
  // After three games, the time left for the fourth.
  await expect(count).toHaveText('Analysing 3 of 4');
  await expect(page.getByTestId('games-analysis-eta')).toHaveText('under a minute left');
  await expect(count, 'gone once every game is analysed').toHaveCount(0);
  await expect(page.getByTestId('analysis-progress')).toHaveCount(0);
  await expect(page.getByTestId('games-analysis-done')).toHaveText('All 4 games analysed');
  await expect(page.getByTestId('games-analysis-done'), 'the note fades and goes').toHaveCount(0, { timeout: 6_000 });

  expect(engine.loads, 'one worker').toBe(1);
  expect(fake.analysis.map((r) => r.id), 'newest first').toEqual(['g4sicil', 'g3offtr', 'g2youa3', 'g1inbook']);
  expect(analysisWrites(fake), 'one write a game').toBe(4);
  for (const g of games) {
    const row = fake.analysis.find((r) => r.id === g.id)!;
    expect(row.engine).toBe(ANALYSIS_ENGINE);
    expect(row.version).toBe(ANALYSIS_VERSION);
    expect(row.analysed_at).toBeTruthy();
    // The fake answers only `go nodes 100000`: these evals prove the node limit.
    expect(row.evals, g.id).toEqual(fakeEvals(movesOf(g)));
    expect((row.grades as unknown[]).length).toBe(movesOf(g).length);
  }

  // A reload reads the rows and finds nothing to do.
  const reads = analysisReads(fake);
  await page.reload();
  await expect(report(page)).toBeVisible();
  await expect.poll(() => analysisReads(fake)).toBeGreaterThan(reads);
  await page.waitForTimeout(800);
  await expect(count).toHaveCount(0);
  await expect(page.getByTestId('games-analysis-done'), 'nothing analysed on this visit: no note').toHaveCount(0);
  expect(analysisWrites(fake), 'nothing analysed again').toBe(4);
});

test('analysis queue: a pool of workers (one per core but one, at most four) analyses games side by side, each game once, a book position searched once', async ({ page }) => {
  const games = fourGames();
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games });
  const engine = await installFakeEngine(page, games.map(movesOf), { delayMs: 60, log: true, cores: 4 });
  await presetSignedIn(page, fake);
  await page.goto(`/?engine=${FAKE_ENGINE_URL}#/games`);
  await expect(page.getByTestId('games-analysis-done')).toHaveText('All 4 games analysed');

  expect(engine.loads, 'three workers on four cores').toBe(3);
  expect(mostAtOnce(engine), 'workers search side by side').toBeGreaterThan(1);
  expect(analysisWrites(fake), 'one write a game').toBe(4);
  expect(fake.analysis.map((r) => r.id).sort()).toEqual(['g1inbook', 'g2youa3', 'g3offtr', 'g4sicil']);
  for (const g of games) expect(fake.analysis.find((r) => r.id === g.id)!.evals, g.id).toEqual(fakeEvals(movesOf(g)));
  // The games share their first moves: each position is searched once (finished positions are never sent).
  const positions = new Set(games.flatMap((g) => fensAlong(movesOf(g)).filter((f) => !finishedEval(f)).map((f) => positionKey(ANALYSIS_ENGINE, f))));
  expect(engine.events.filter((e) => e.ev === 'go').length).toBe(positions.size);
});

test('analysis queue: hiding the tab stops every worker; showing it carries on', async ({ page }) => {
  const games = fourGames();
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games });
  const engine = await installFakeEngine(page, games.map(movesOf), { delayMs: 150, log: true, cores: 3 });
  await presetSignedIn(page, fake);
  await page.goto(`/?engine=${FAKE_ENGINE_URL}#/games`);
  await expect.poll(() => mostAtOnce(engine), 'two workers under way').toBe(2);
  await setHidden(page, true);
  await page.waitForTimeout(400); // the positions under way finish
  const searched = engine.events.length;
  const paused = fake.analysis.length;
  expect(paused).toBeLessThan(4);
  await page.waitForTimeout(2_000);
  expect(engine.events.length, 'no worker searches while hidden').toBe(searched);
  expect(fake.analysis.length, 'no game finishes while hidden').toBe(paused);
  await expect(page.getByTestId('games-analysis')).toHaveText(`Paused · ${paused} of 4`);

  await setHidden(page, false);
  await expect(page.getByTestId('games-analysis-done')).toHaveText('All 4 games analysed');
  expect(fake.analysis.map((r) => r.id).sort()).toEqual(['g1inbook', 'g2youa3', 'g3offtr', 'g4sicil']);
  expect(analysisWrites(fake)).toBe(4);
});

test('analysis queue: an engine that can’t load says so; nothing is written', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fourGames() });
  await presetSignedIn(page, fake);
  await page.goto('/#/games'); // no `?engine=`: the real script, which the fake answers with a 404
  await expect(page.getByTestId('games-analysis')).toHaveText('Analysis isn’t available in this browser');
  expect(analysisWrites(fake)).toBe(0);
});

test('analysis queue: a row of an older derivation version is recomputed from its evals, without the engine', async ({ page }) => {
  const games = fourGames();
  const rowOf = (g: (typeof games)[number], version: number) => {
    const moves = movesOf(g);
    return { ...analysisRow(g.id, g.summary as GameSummary, fakeEvals(moves), [...moves, null], Date.UTC(2026, 10, 1)), version };
  };
  const analysis = games.map((g, i) => rowOf(g, i === 0 ? ANALYSIS_VERSION - 1 : ANALYSIS_VERSION));
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games, analysis });
  await presetSignedIn(page, fake);
  await page.goto('/#/games'); // the real engine is a 404: a recompute never needs it
  await expect.poll(() => fake.analysis.find((r) => r.id === games[0].id)!.version).toBe(ANALYSIS_VERSION);
  expect(analysisWrites(fake)).toBe(1);
  await expect(report(page)).toBeVisible();
  await expect(page.getByTestId('games-analysis'), 'all current, no engine loaded').toHaveCount(0);
});

// ---- The queue keeps going (fast-sync 03): it starts from the store's games and rows, and a sync landing adds to it.

const lateGame = () => stored(played('g5late', [...trunk, first.opponentMove!.san, 'h3', 'a6'], 'loss', 'white', RECENT + 5_000), TREE);
/** The done count on show ("Analysing 2 of 5" → 2), or null with no count. */
const doneShown = async (page: Page) => {
  const text = await page.getByTestId('games-analysis').textContent({ timeout: 500 }).catch(() => null);
  const m = text?.match(/(\d+) of (\d+)/);
  return m ? { done: Number(m[1]), total: Number(m[2]) } : null;
};

test('the queue keeps going: a row is written while the visit’s sync is still held; the visit reads the games and the rows once each', async ({ page }) => {
  const games = fourGames();
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [stale()], games });
  let release = () => {};
  fake.syncHold = new Promise<void>((r) => (release = r));
  await installFakeEngine(page, games.map(movesOf), { delayMs: 20, cores: 2 });
  await presetSignedIn(page, fake);
  await page.goto(`/?engine=${FAKE_ENGINE_URL}#/games`);
  await expect.poll(() => syncs(fake)).toBe(1);
  await expect.poll(() => fake.analysis.length, 'analysed while the sync is held').toBeGreaterThan(0);
  await expect(page.getByTestId('games-refresh')).toHaveText('Syncing…');

  release();
  await expect(page.getByTestId('games-refresh')).toHaveText('Refresh');
  await expect.poll(() => fake.analysis.length).toBe(4);
  await page.waitForTimeout(500);
  expect(storeReads(fake), 'one read each for the whole visit, the queue’s included').toEqual({ connections: 1, games: 1, analysis: 1 });
  expect(analysisWrites(fake), 'one write a game').toBe(4);
});

test('the queue keeps going: a sync adding a game while it runs reads no rows and restarts nothing; the total goes up, the done count never drops, and the new game is analysed before the older ones waiting', async ({ page }) => {
  const games = fourGames();
  const late = lateGame();
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games });
  const engine = await installFakeEngine(page, [...games, late].map(movesOf), { delayMs: 300, cores: 2 });
  await presetSignedIn(page, fake);
  await page.goto(`/?engine=${FAKE_ENGINE_URL}#/games`);
  // The newest game is analysed; the one worker is on the next, older ones wait.
  await expect.poll(() => fake.analysis.length, { intervals: [50] }).toBeGreaterThan(0);
  const seen: { done: number; total: number }[] = [];
  const watch = setInterval(() => void doneShown(page).then((c) => c && seen.push(c)), 50);

  fake.pendingGames = [late];
  await page.getByTestId('games-refresh').click();
  await expect(page.getByTestId('games-notice')).toHaveText('1 new game.');
  const written = fake.analysis.length;
  await expect(page.getByTestId('games-analysis')).toHaveText(/^Analysing [1-4] of 5$/);
  await expect.poll(() => fake.analysis.some((r) => r.id === 'g5late'), { intervals: [25] }).toBe(true);
  await expect(page.getByTestId('games-analysis-done')).toHaveText('All 5 games analysed', { timeout: 20_000 });
  clearInterval(watch);

  expect(written, 'games still wait when the sync lands').toBeLessThan(3);
  const order = fake.analysis.map((r) => r.id);
  // Newest first all along; the new game right after the one under way when it arrived (at most one more row before it).
  expect(order.slice(0, written)).toEqual(['g4sicil', 'g3offtr'].slice(0, written));
  expect(order.indexOf('g5late'), `the new game ahead of the older ones waiting: ${order.join(' ')}`).toBeLessThanOrEqual(written + 1);
  expect(order.slice(-1)).toEqual(['g1inbook']);
  expect([...order].sort()).toEqual(['g1inbook', 'g2youa3', 'g3offtr', 'g4sicil', 'g5late']);
  expect(engine.loads, 'the one worker carried on: none was started again').toBe(1);
  expect(storeReads(fake), 'the new game came in the sync’s answer: nothing is read again').toEqual(readOnce());
  expect(analysisWrites(fake), 'each game written once').toBe(5);
  expect(seen.length).toBeGreaterThan(3);
  seen.forEach((c, i) => expect(c.done, `the done count at sample ${i}: ${JSON.stringify(seen)}`).toBeGreaterThanOrEqual(i === 0 ? 1 : seen[i - 1].done));
  expect(seen.at(-1)!.total).toBe(5);
});

test('the queue keeps going: after it has finished, a sync adding a game gets that game analysed with no reload and no read of the rows', async ({ page }) => {
  const games = fourGames();
  const late = lateGame();
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games, analysis: rowsFor(games) });
  await installFakeEngine(page, [...games, late].map(movesOf), { delayMs: 20, cores: 2 });
  await presetSignedIn(page, fake);
  await page.goto(`/?engine=${FAKE_ENGINE_URL}#/games`);
  await expect(gameCount(page)).toHaveText('4');
  await page.waitForTimeout(500); // the queue found nothing to do
  expect(analysisWrites(fake)).toBe(0);

  fake.pendingGames = [late];
  await page.getByTestId('games-refresh').click();
  await expect.poll(() => fake.analysis.some((r) => r.id === 'g5late')).toBe(true);
  await expect(gameCount(page)).toHaveText('5');
  await expect(page.getByTestId('games-list').getByTestId('game-row').first()).toBeEnabled();
  expect(fake.analysis.find((r) => r.id === 'g5late')!.evals).toEqual(fakeEvals(movesOf(late)));
  expect(storeReads(fake), 'the queue took the merged game from the store').toEqual(readOnce());
});

test('the queue keeps going: a game rewritten with other moves (as many) is analysed again, with the new game beside it', async ({ page }) => {
  const games = fourGames();
  const late = lateGame();
  const replayed = stored(played('g2youa3', [...trunk, first.opponentMove!.san, 'h4', 'h6'], 'loss', 'white', RECENT + 2_000), TREE);
  expect(movesOf(replayed).length).toBe(movesOf(games[1]).length);
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games, analysis: rowsFor(games) });
  await installFakeEngine(page, [...games, late, replayed].map(movesOf), { delayMs: 20, cores: 2 });
  await presetSignedIn(page, fake);
  await page.goto(`/?engine=${FAKE_ENGINE_URL}#/games`);
  await expect(gameCount(page)).toHaveText('4');

  // The sync rewrites the game (a re-read) and adds one: both rows come in its answer.
  fake.pendingRewrites = [replayed];
  fake.pendingGames = [late];
  await page.getByTestId('games-refresh').click();
  await expect.poll(() => [...fake.analysisPosts].sort()).toEqual(['g2youa3', 'g5late']);
  expect(fake.analysis.find((r) => r.id === 'g2youa3')!.evals).toEqual(fakeEvals(movesOf(replayed)));
  await expect(gameCount(page)).toHaveText('5');
  expect(storeReads(fake)).toEqual(readOnce());
});

test('the queue keeps going: shown again after being hidden, it reads the rows another tab wrote, shows them and analyses only the rest', async ({ page }) => {
  const games = fourGames();
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games });
  await installFakeEngine(page, games.map(movesOf), { delayMs: 300, cores: 2 });
  await presetSignedIn(page, fake);
  await page.goto(`/?engine=${FAKE_ENGINE_URL}#/games`);
  await expect(page.getByTestId('games-analysis')).toHaveText('Analysing 0 of 4');
  await setHidden(page, true);
  await expect(page.getByTestId('games-analysis')).toHaveText(/^Paused · [01] of 4$/);
  await page.waitForTimeout(400); // the position under way ends; a game it finished is written
  const own = [...fake.analysisPosts];

  // Another tab analyses the two oldest games meanwhile.
  const elsewhere = rowsFor(games.slice(0, 2));
  fake.analysis.push(...elsewhere);
  await setHidden(page, false);
  await expect(page.getByTestId('games-analysis')).toHaveText(new RegExp(`^Analysing [${2 + own.length}-3] of 4$`));
  await expect(page.getByTestId('games-analysis-done')).toHaveText('All 4 games analysed', { timeout: 20_000 });
  expect(analysisReads(fake), 'the rows are read once more, on the return').toBe(2);
  expect([...fake.analysisPosts].sort(), 'only the games the other tab left').toEqual(['g3offtr', 'g4sicil']);
  await expect(page.getByTestId('games-list').getByTestId('game-row').last(), 'the other tab’s rows are on the page').toBeEnabled();
});

test('the queue keeps going: hidden while it asks for the lock, it reads nothing until the return, then the rows another tab wrote', async ({ page }) => {
  const games = fourGames();
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games });
  await installFakeEngine(page, games.map(movesOf), { delayMs: 20, cores: 2 });
  // The lock is granted only once the test says so.
  type HeldLocks = { grantLocks: () => void; navigator: { locks: { request: (...args: unknown[]) => Promise<unknown> } } };
  await page.addInitScript(() => {
    const g = globalThis as unknown as HeldLocks;
    const held = new Promise<void>((r) => (g.grantLocks = r));
    const real = g.navigator.locks.request.bind(g.navigator.locks);
    g.navigator.locks.request = (...args) => held.then(() => real(...args));
  });
  await presetSignedIn(page, fake);
  await page.goto(`/?engine=${FAKE_ENGINE_URL}#/games`);
  await expect(page.getByTestId('games-analysis')).toHaveText('Analysing 0 of 4');
  await setHidden(page, true);
  await page.evaluate(() => (globalThis as unknown as HeldLocks).grantLocks());
  await expect(page.getByTestId('games-analysis')).toHaveText('Paused · 0 of 4');
  await page.waitForTimeout(300);
  expect(analysisReads(fake), 'nothing read while hidden').toBe(1);

  fake.analysis.push(...rowsFor(games.slice(0, 2)));
  await setHidden(page, false);
  await expect(page.getByTestId('games-analysis-done')).toHaveText('All 4 games analysed');
  expect(analysisReads(fake)).toBe(2);
  expect([...fake.analysisPosts].sort(), 'only the games the other tab left').toEqual(['g3offtr', 'g4sicil']);
});

test('the queue keeps going: disconnecting a site mid-run writes no row for its games, and the other site’s games are all analysed', async ({ page }) => {
  const lichessGames = fourGames();
  // Chess.com's two games are the newest: the worker is on one of them when the site goes.
  const chesscomGames = [
    stored(played('c1', [...trunk, first.opponentMove!.san, 'h3', 'h6'], 'win', 'white', RECENT + 8_000), TREE, 'chesscom'),
    stored(played('c2', [...trunk, first.opponentMove!.san, 'h4', 'h6'], 'loss', 'white', RECENT + 9_000), TREE, 'chesscom'),
  ];
  const chesscom: FakeConnection = { platform: 'chesscom', username: 'davidb', verified: false, last_synced_at: new Date().toISOString(), last_error: null };
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh(), chesscom], games: [...lichessGames, ...chesscomGames] });
  const engine = await installFakeEngine(page, [...lichessGames, ...chesscomGames].map(movesOf), { delayMs: 400, log: true, cores: 2 });
  await presetSignedIn(page, fake);
  await page.goto(`/?engine=${FAKE_ENGINE_URL}#/profile`);
  await expect.poll(() => engine.events.length, 'the worker is on Chess.com’s newest game').toBeGreaterThan(0);

  await page.getByTestId('connection-chesscom-menu').click();
  await page.getByTestId('disconnect-chesscom').click();
  await page.getByTestId('disconnect-confirm').click();
  await expect(page.getByTestId('connection-chesscom-notice')).toHaveText('Chess.com disconnected; its games are forgotten.');
  expect(fake.analysisPosts, 'nothing written yet').toEqual([]);

  await expect.poll(() => fake.analysis.length, { timeout: 30_000 }).toBe(4);
  await page.waitForTimeout(500);
  expect(fake.analysisPosts.filter((id) => id.startsWith('c')), 'no row for the site’s games').toEqual([]);
  expect([...fake.analysisPosts].sort()).toEqual(['g1inbook', 'g2youa3', 'g3offtr', 'g4sicil']);
  expect(storeReads(fake), 'the disconnect reads the connections and the games again, never the rows').toEqual({ connections: 2, games: 2, analysis: 1 });
});

// ---- The stage-first page (game-analysis 04): seeded games and rows (e2e/fakes/analysis.ts), numbers from the pure aggregations.

/** What the page should show for these filters, from the same fixtures through the pure modules. */
function expected(fixtures: ReturnType<typeof analysedFixtures>, f: Partial<GamesFilters> = {}) {
  const list = filterGames(analysedGames(fixtures.summaries, fixtures.rows), { ...DEFAULT_FILTERS, ...f }, Date.now());
  return { headline: headline(list), stages: stageRows(list) };
}

async function expectPage(page: Page, want: ReturnType<typeof expected>) {
  const h = want.headline;
  await expect(page.getByTestId('headline-games')).toHaveText(String(h.games));
  await expect(page.getByTestId('headline-accuracy')).toHaveText(formatPercent(h.accuracyAfterBook));
  await expect(page.getByTestId('headline-score')).toHaveText(formatPercent(h.score));
  await expect(page.getByTestId('headline-wdl')).toHaveText(`${h.wins}–${h.draws}–${h.losses}`);
  await expect(page.getByTestId('headline-insight')).toHaveText(h.insight);
  for (const r of want.stages) await expectStage(page, r);
}

async function expectStage(page: Page, r: StageRow) {
  const seg = page.getByTestId(`stage-${r.stage}`);
  await expect(seg.getByTestId('stage-value')).toHaveText(stageValue(r));
  await expect(seg.getByTestId('stage-meta')).toHaveText(stageMeta(r));
}

const selectedStages = (page: Page) =>
  page.getByRole('tab', { selected: true }).evaluateAll((els) => els.map((e) => (e as unknown as { dataset: { stage: string } }).dataset.stage));

async function seededPage(page: Page, opts: { analysed?: number; engine?: boolean; path?: string } = {}) {
  const fixtures = analysedFixtures();
  const analysis = fixtures.analysis.slice(0, opts.analysed ?? fixtures.analysis.length);
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fixtures.games, analysis });
  // A slow fake engine: games still waiting stay waiting through the test.
  if (opts.engine) await installFakeEngine(page, FIXTURES.map((f) => f.moves), { delayMs: 30_000 });
  await presetSignedIn(page, fake);
  await page.goto(`/${opts.engine ? `?engine=${FAKE_ENGINE_URL}` : ''}#/games${opts.path ?? ''}`);
  return { fixtures, fake };
}

test('the stage-first page: the headline and the strip over the analysed games, by the aggregations; the filters change them and live in the URL through a reload', async ({ page }) => {
  const { fixtures } = await seededPage(page);
  await expect(page.getByTestId('games-filters')).toBeVisible();
  await expect(page.getByTestId('filter-range-3m')).toHaveAttribute('aria-pressed', 'true');
  const byDefault = expected(fixtures);
  expect(byDefault.headline.games, 'ten games in 3 months').toBe(10);
  await expectPage(page, byDefault);
  await expect(page.getByTestId('games-analysis'), 'all analysed: no count').toHaveCount(0);

  // Filters: each changes the numbers and the hash.
  await page.getByTestId('filter-range-30d').click();
  await expect(page).toHaveURL(/#\/games\?range=30d$/);
  await expectPage(page, expected(fixtures, { range: '30d' }));
  await page.getByTestId('filter-range-1y').click();
  await page.getByTestId('filter-side-black').click();
  await expect(page.getByTestId('filter-opening').locator('option')).toHaveText(['All openings', "King's Pawn Game as Black", "Queen's Pawn Game as Black"]);
  await page.getByTestId('filter-opening').selectOption('kings-pawn');
  await page.getByTestId('filter-site-lichess').click();
  await page.getByTestId('filter-speed-blitz').click();
  const narrow: Partial<GamesFilters> = { range: '1y', side: 'black', opening: 'kings-pawn', site: 'lichess', speed: 'blitz' };
  await expect(page).toHaveURL(/#\/games\?range=1y&side=black&opening=kings-pawn&site=lichess&speed=blitz$/);
  await expectPage(page, expected(fixtures, narrow));

  // A reload keeps them.
  await page.reload();
  await expect(page.getByTestId('filter-speed-blitz')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('filter-opening')).toHaveValue('kings-pawn');
  await expectPage(page, expected(fixtures, narrow));

  // Another side clears an opening it doesn't play.
  await page.getByTestId('filter-side-white').click();
  await expect(page).toHaveURL(/#\/games\?range=1y&side=white&site=lichess&speed=blitz$/);
});

test('the strip: Book + After book focused by default; Middlegame and Endgame each select themselves, After book both; the arrow keys move along', async ({ page }) => {
  await seededPage(page);
  const panel = page.getByTestId('stage-panel');
  await expect(panel).toBeVisible();
  expect(await selectedStages(page)).toEqual(['book', 'afterBook']);
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText('Book & after book');
  await page.getByTestId('stage-middlegame').click();
  expect(await selectedStages(page)).toEqual(['middlegame']);
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText('Middlegame');
  await page.getByTestId('stage-afterBook').click();
  expect(await selectedStages(page)).toEqual(['book', 'afterBook']);
  await page.getByTestId('stage-afterBook').press('ArrowRight');
  await expect(page.getByTestId('stage-middlegame')).toBeFocused();
  expect(await selectedStages(page)).toEqual(['middlegame']);

  // No description line under any title: each heading is followed by no paragraph, and the only prose is the insight.
  const afterHeadings = await page
    .getByTestId('games-page')
    .locator('main :is(h1, h2, h3)')
    .evaluateAll((els) => els.map((e) => (e as unknown as { nextElementSibling: { tagName: string } | null }).nextElementSibling?.tagName ?? null));
  expect(afterHeadings.filter((t) => t === 'P')).toEqual([]);
  await expect(page.getByTestId('games-page').locator('main p:not([data-testid])')).toHaveCount(0);
});

test('too few: an Endgame reached by 4 games shows “–” and its count, and its view says so; a year brings its numbers', async ({ page }) => {
  const { fixtures } = await seededPage(page);
  const endgame = expected(fixtures).stages[3];
  expect(endgame).toMatchObject({ games: 4, enough: false });
  const seg = page.getByTestId('stage-endgame');
  await expect(seg.getByTestId('stage-value')).toHaveText('–');
  await expect(seg.getByTestId('stage-meta')).toHaveText('4 games');
  await seg.click();
  await expect(page.getByTestId('stage-panel').getByRole('heading', { level: 2 })).toHaveText('Endgame');
  await expect(page.getByTestId('stage-panel').getByText('Not enough games yet')).toBeVisible();
  await page.getByTestId('filter-range-1y').click();
  const year = expected(fixtures, { range: '1y' }).stages[3];
  expect(year.enough).toBe(true);
  await expectStage(page, year);
  await expect(page.getByTestId('stage-panel').getByText('Not enough games yet')).toHaveCount(0);
});

test('nothing analysed yet: the filters, “Analysing 0 of 12” over an empty bar, and the page’s shape as placeholders', async ({ page }) => {
  await seededPage(page, { analysed: 0, engine: true });
  await expect(page.getByTestId('games-filters')).toBeVisible();
  await expect(page.getByTestId('games-analysis')).toHaveText('Analysing 0 of 12');
  await expect(page.getByRole('progressbar', { name: 'Games analysed' })).toHaveAttribute('aria-valuenow', '0');
  await expect(page.getByTestId('games-skeleton')).toBeVisible();
  await expect(page.getByTestId('games-headline')).toHaveCount(0);
  await expect(page.getByTestId('stage-strip')).toHaveCount(0);
  await expect(page.getByTestId('games-analysis-eta'), 'no estimate before a few games').toHaveCount(0);
  // The games themselves are listed all the same, with their own facts only; none opens before its analysis.
  const rows = page.getByTestId('games-list').getByTestId('game-row');
  await expect(rows).toHaveCount(8);
  await expect(page.getByTestId('games-show-all')).toHaveText('Show all 10 games'); // the default 3 months hold 10 of the 12
  await expect(rows.first()).toBeDisabled();
  await expect(rows.first().getByTestId('game-row-accuracy')).toHaveText('–');
});

test('the first games land: the placeholders give way to the numbers, the bar moves on, then goes', async ({ page }) => {
  const fixtures = analysedFixtures();
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fixtures.games });
  await installFakeEngine(page, FIXTURES.map((f) => f.moves), { delayMs: 40, cores: 2 });
  await presetSignedIn(page, fake);
  await page.goto(`/?engine=${FAKE_ENGINE_URL}#/games?range=1y`);
  await expect(page.getByTestId('games-skeleton')).toBeVisible();
  await page.screenshot({ path: 'test-results/games-1440-waiting.png' });
  await expect(page.getByTestId('games-headline')).toBeVisible();
  await expect(page.getByTestId('games-skeleton')).toHaveCount(0);
  await expect(page.getByTestId('games-analysis')).toHaveText(/^Analysing ([1-9]|1[01]) of 12$/);
  await page.screenshot({ path: 'test-results/games-1440-progress.png' });
  await expect(page.getByTestId('games-analysis-done')).toHaveText('All 12 games analysed', { timeout: 30_000 });
  await expect(page.getByTestId('analysis-progress')).toHaveCount(0);
  await expect(page.getByTestId('headline-games')).toHaveText('12');
});

test('partly analysed: “Analysing 10 of 12” over the bar, the numbers over the analysed games', async ({ page }) => {
  const { fixtures } = await seededPage(page, { analysed: 10, engine: true, path: '?range=1y' });
  await expect(page.getByTestId('analysis-progress').getByTestId('games-analysis')).toHaveText('Analysing 10 of 12');
  const analysed = { ...fixtures, rows: Object.fromEntries(fixtures.analysis.slice(0, 10).map((r) => [r.id, r])) };
  await expectPage(page, expected(analysed, { range: '1y' }));
});

test('engine unavailable with games analysed: the page over them, and the engine’s absence beside the filters', async ({ page }) => {
  await seededPage(page, { analysed: 11 });
  await expect(page.getByTestId('games-analysis')).toHaveText('Analysis isn’t available in this browser');
  await expect(page.getByTestId('analysis-progress'), 'no bar').toHaveCount(0);
  await expect(page.getByTestId('games-headline')).toBeVisible();
});

test('the analysis queue failing unexpectedly: “Analysis failed · 10 of 12” with Retry and the error in the console; Retry starts it again', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  // Nothing in the queue expects the Web Lock request itself to reject.
  type LockGlobals = { breakLocks: boolean; navigator: { locks: { request: (...args: unknown[]) => Promise<unknown> } } };
  await page.addInitScript(() => {
    const g = globalThis as unknown as LockGlobals;
    g.breakLocks = true;
    const real = g.navigator.locks.request.bind(g.navigator.locks);
    g.navigator.locks.request = (...args) => (g.breakLocks ? Promise.reject(new Error('the locks broke')) : real(...args));
  });
  await seededPage(page, { analysed: 10, engine: true, path: '?range=1y' });
  await expect(page.getByTestId('games-analysis')).toHaveText('Analysis failed · 10 of 12');
  await expect(page.getByTestId('analysis-progress')).toHaveAttribute('data-status', 'failed');
  await expect(page.getByTestId('games-headline'), 'the analysed games stay').toBeVisible();
  expect(errors.some((e) => e.includes('the locks broke')), `logged for diagnosis: ${errors.join(' | ')}`).toBe(true);

  await page.evaluate(() => {
    (globalThis as unknown as LockGlobals).breakLocks = false;
  });
  await page.getByTestId('games-analysis-retry').click();
  await expect(page.getByTestId('games-analysis')).toHaveText('Analysing 10 of 12');
  await expect(page.getByTestId('games-analysis-retry')).toHaveCount(0);
});

test('the analysis rows failing to read: the games show, “Analysis failed · 0 of 12” with Retry, which reads them and carries on', async ({ page }) => {
  const fixtures = analysedFixtures();
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fixtures.games, analysis: fixtures.analysis.slice(0, 10) });
  await installFakeEngine(page, FIXTURES.map((f) => f.moves), { delayMs: 30_000 });
  await presetSignedIn(page, fake);
  fake.analysisDown = true;
  await page.goto(`/?engine=${FAKE_ENGINE_URL}#/games?range=1y`);
  await expect(page.getByTestId('games-list').getByTestId('game-row')).toHaveCount(8);
  await expect(page.getByTestId('games-analysis')).toHaveText('Analysis failed · 0 of 12');
  await expect(page.getByTestId('games-error'), 'the games themselves were read').toHaveCount(0);

  fake.analysisDown = false;
  await page.getByTestId('games-analysis-retry').click();
  await expect(page.getByTestId('games-analysis')).toHaveText('Analysing 10 of 12');
  await expect(page.getByTestId('games-analysis-retry')).toHaveCount(0);
  await expect(page.getByTestId('games-headline')).toBeVisible();
});

test('the analysis queue reading the rows again after the tab was hidden, and failing: “Analysis failed” with Retry, which carries on', async ({ page }) => {
  const fixtures = analysedFixtures();
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fixtures.games, analysis: fixtures.analysis.slice(0, 10) });
  await installFakeEngine(page, FIXTURES.map((f) => f.moves), { delayMs: 200 });
  await presetSignedIn(page, fake);
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto(`/?engine=${FAKE_ENGINE_URL}#/games?range=1y`);
  await expect(page.getByTestId('games-analysis')).toHaveText('Analysing 10 of 12');
  expect(analysisReads(fake)).toBe(1);

  // Hidden, another tab may analyse: shown again, the queue reads the rows before it works.
  await setHidden(page, true);
  await expect(page.getByTestId('games-analysis')).toHaveText('Paused · 10 of 12');
  fake.analysisDown = true;
  await setHidden(page, false);
  await expect(page.getByTestId('games-analysis')).toHaveText('Analysis failed · 10 of 12');
  expect(analysisReads(fake)).toBe(2);
  expect(errors.some((e) => e.includes('The analysis queue failed')), 'logged for diagnosis').toBe(true);

  fake.analysisDown = false;
  await page.getByTestId('games-analysis-retry').click();
  await expect(page.getByTestId('games-analysis')).toHaveText('Analysing 10 of 12');
  await expect(page.getByTestId('games-analysis-retry')).toHaveCount(0);
  await page.waitForTimeout(300);
  expect(analysisReads(fake), 'Retry works from the store: no read').toBe(2);
});

test('390px wide: one column, the strip a 2×2 grid of tabs, no sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seededPage(page);
  await expect(page.getByTestId('headline-games')).toHaveText('10');
  expect(await pageOverflow(page), 'sideways overflow').toBeLessThanOrEqual(0);
  const boxes = await Promise.all(['book', 'afterBook', 'middlegame', 'endgame'].map(async (s) => (await page.getByTestId(`stage-${s}`).boundingBox())!));
  const [book, after, middle, end] = boxes;
  expect(Math.abs(book.y - after.y), 'Book and After book on the first row').toBeLessThan(2);
  expect(Math.abs(middle.y - end.y), 'Middlegame and Endgame on the second').toBeLessThan(2);
  expect(middle.y).toBeGreaterThan(book.y + book.height - 1);
  expect(Math.abs(book.width - end.width), 'equal tiles').toBeLessThan(2);
  for (const b of boxes) expect(b.x + b.width).toBeLessThanOrEqual(390);
  await page.screenshot({ path: 'test-results/games-390-stage-first.png', fullPage: true });
  const select = (await page.getByTestId('filter-opening').boundingBox())!;
  const bar = (await page.getByTestId('games-filters').boundingBox())!;
  expect(select.width, 'the opening select full width').toBeGreaterThanOrEqual(bar.width - 1);
});

// ---- The games list and one game (game-analysis 05) ----

/** The selection's games as the page lists them, newest first, with their rows and drills from the pure modules. */
function listed(fixtures: ReturnType<typeof analysedFixtures>, f: Partial<GamesFilters> = {}) {
  return filterGames(analysedGames(fixtures.summaries, fixtures.rows), { ...DEFAULT_FILTERS, ...f }, Date.now());
}

test('the games list: eight rows of the selection, newest first, each with its date, site, speed, opening, result, accuracy, stage bar and turning point; Show all brings the rest', async ({ page }) => {
  const { fixtures } = await seededPage(page);
  const games = listed(fixtures);
  expect(games.length, 'ten games in 3 months').toBe(10);
  const list = page.getByTestId('games-list');
  await expect(list.getByRole('heading')).toHaveText('Games');
  const rows = list.getByTestId('game-row');
  await expect(rows).toHaveCount(8);
  for (const [i, g] of games.slice(0, 8).entries()) {
    const r = gameRow(g);
    const row = rows.nth(i);
    await expect(row).toHaveAttribute('data-id', g.id);
    await expect(row.getByTestId('game-row-date')).toHaveText(`${gameDate(r.playedAt, Date.now())} · ${SITE_LABEL[r.site]} · ${SPEED_LABEL[r.speed!]}`);
    await expect(row.getByTestId('game-row-opening')).toHaveText(`${openingById(r.openingId)!.name} as ${SIDE_LABEL[r.side]}`);
    await expect(row.getByTestId('game-row-result')).toHaveText(RESULT_LABEL[r.result]);
    await expect(row.getByTestId('game-row-accuracy')).toHaveText(formatPercent(r.accuracy));
    await expect(row.getByTestId('game-row-turn')).toHaveText(r.turningPoint ?? '–');
    const segs = row.getByTestId('game-row-stages').locator('span');
    expect(await segs.evaluateAll((els) => els.map((e) => (e as unknown as { dataset: { stage: string } }).dataset.stage))).toEqual(r.stages.map((s) => s.stage));
    const grows = await segs.evaluateAll((els) => els.map((e) => Number((e as unknown as { style: { flexGrow: string } }).style.flexGrow)));
    grows.forEach((v, k) => expect(v).toBeCloseTo(r.stages[k].share, 5));
  }
  expect(games.filter((g) => gameRow(g).turningPoint !== null).length, 'some games have a turning point').toBeGreaterThan(1);

  await page.getByTestId('games-show-all').click();
  await expect(rows).toHaveCount(10);
  await expect(page.getByTestId('games-show-all')).toHaveCount(0);
  // A filter narrows the list with the rest of the page.
  await page.getByTestId('filter-side-black').click();
  await expect(rows).toHaveCount(listed(fixtures, { side: 'black' }).length);
});

/** The dialog's picked move: its dot's ply, the sentence and the boards' positions. */
async function expectPicked(page: Page, g: AnalysedGame, ply: number) {
  const drill = gameDrill(g);
  const move = drill.moves[ply];
  const dialog = page.getByTestId('game-dialog');
  await expect(dialog.locator('[data-testid="win-dot"][aria-pressed="true"]')).toHaveAttribute('data-ply', String(ply));
  await expect(dialog.getByTestId('game-move-grade')).toHaveText(GRADE_LABEL[move.grade]);
  await expect(dialog.getByTestId('game-move-line')).toHaveText(moveSentence(move));
  await expect(dialog.getByTestId('game-board-played')).toHaveAttribute('data-fen', fenAfter(move.fenBefore, move.uci));
  await expect(dialog.getByTestId('game-board-best')).toHaveAttribute('data-fen', fenAfter(move.fenBefore, move.bestUci!));
}
const fenAfter = (fen: string, uci: string) => {
  const chess = new Chess(fen);
  chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return chess.fen();
};

test('one game: a row opens it at your first graded move in the focused stage; a dot shows its move and boards; ←/→ step; the site link; Escape and Close close it', async ({ page }) => {
  const { fixtures } = await seededPage(page);
  const games = listed(fixtures);
  const fb = games.find((g) => g.id === 'fb')!;
  const drill = gameDrill(fb);
  expect(drill.dots.map((m) => m.grade), 'an inaccuracy after the book, then a blunder in the middlegame').toEqual(['inaccuracy', 'blunder']);
  const [inacc, blunder] = drill.dots.map((m) => m.ply);
  expect(openPly(fb, 'opening')).toBe(inacc);
  expect(openPly(fb, 'middlegame')).toBe(blunder);

  // Book & after book focused: it opens at the inaccuracy after the book.
  await page.locator('[data-testid="game-row"][data-id="fb"]').click();
  const dialog = page.getByTestId('game-dialog');
  await expect(dialog).toBeVisible();
  const r = gameRow(fb);
  await expect(dialog.getByTestId('game-dialog-meta')).toHaveText(`${gameDate(r.playedAt, Date.now())} · Chess.com · Rapid · You 1520 v 1500`);
  await expect(dialog.getByTestId('game-dialog-heading')).toHaveText("King's Pawn Game as Black · Lost");
  await expect(dialog.getByTestId('win-band')).toHaveCount(drill.bands.length);
  await expect(dialog.getByTestId('win-book-exit')).toContainText(`out of book · move ${moveNumberAt(drill.bookExit!)}`);
  await expect(dialog.getByTestId('win-dot')).toHaveCount(2);
  await expectPicked(page, fb, inacc);
  await expect(dialog.getByTestId('game-dialog-site')).toHaveAttribute('href', 'https://www.chess.com/game/live/fb');

  // A click on the other dot shows it; ← and → step between them.
  await dialog.locator(`[data-testid="win-dot"][data-ply="${blunder}"]`).click();
  await expectPicked(page, fb, blunder);
  await page.keyboard.press('ArrowLeft');
  await expectPicked(page, fb, inacc);
  await page.keyboard.press('ArrowRight');
  await expectPicked(page, fb, blunder);
  await expect(dialog.getByTestId('game-next')).toBeDisabled();
  await dialog.getByTestId('game-prev').click();
  await expectPicked(page, fb, inacc);

  // Its chrome is text (ui-ux 09): the site a link with no border, Close a bare × named "Close", the steps bare icons.
  expect(await boxesIn(dialog.locator('.game-dialog-head'))).toEqual([]);
  expect(await boxesIn(dialog.getByTestId('game-dialog-acc'), { exempt: '.game-key' }), 'the accuracies: hairlines, no boxes').toEqual([]);
  expect(await boxesIn(dialog.locator('.game-move-nav'))).toEqual([]);
  await expect(dialog.getByTestId('game-dialog-site')).toHaveText('Chess.com ↗');
  await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toHaveText('×');

  // Escape closes it; Close does too.
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.getByTestId('stage-middlegame').click();
  await page.locator('[data-testid="game-row"][data-id="fb"]').click();
  await expectPicked(page, fb, blunder); // the middlegame focused: it opens at the blunder
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toHaveCount(0);

  // A Lichess game links to Lichess.
  await page.locator('[data-testid="game-row"][data-id="fa"]').click();
  await expect(dialog.getByTestId('game-dialog-site')).toHaveAttribute('href', 'https://lichess.org/fa');
  await expect(dialog.getByTestId('game-move'), 'no graded move: nothing picked').toHaveCount(0);
});

test('390px wide: the games as hairline rows (no card per game, no frame), the game full screen, no sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seededPage(page);
  const rows = page.getByTestId('game-row');
  await expect(rows).toHaveCount(8);
  await expect(page.locator('.games-list-head')).toBeHidden();
  // ui-ux 09: rows on the page, split by hairlines; no fill, frame or shadow for the list or any game.
  expect(await boxesIn(page.getByTestId('games-list'), { exempt: GAMES_EXEMPT })).toEqual([]);
  // Two lines (date · site and the result; the opening and the accuracy) over the stage bar.
  const first = rows.first();
  const [date, result, opening, accuracy, bar] = await Promise.all(
    ['game-row-date', 'game-row-result', 'game-row-opening', 'game-row-accuracy', 'game-row-stages'].map(async (id) => (await first.getByTestId(id).boundingBox())!),
  );
  expect(Math.abs(date.y - result.y), 'the date and the result on the first line').toBeLessThan(4);
  expect(Math.abs(opening.y - accuracy.y), 'the opening and the accuracy on the second').toBeLessThan(4);
  expect(opening.y).toBeGreaterThan(date.y + date.height - 1);
  expect(bar.y, 'the stage bar under them').toBeGreaterThan(opening.y + opening.height - 1);
  expect(result.x + result.width, 'the result at the right').toBeGreaterThan(330);
  await expect(first.getByTestId('game-row-turn'), 'the turning point is the dialog’s on a phone').toBeHidden();
  expect(await pageOverflow(page), 'sideways overflow').toBeLessThanOrEqual(0);
  await page.getByTestId('games-list').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/games-390-list.png', fullPage: true });

  await page.locator('[data-testid="game-row"][data-id="fb"]').click();
  const dialog = page.getByTestId('game-dialog');
  await expect(dialog.getByTestId('game-board-best')).toBeVisible();
  const box = (await dialog.boundingBox())!;
  expect(box).toMatchObject({ x: 0, y: 0, width: 390, height: 844 });
  expect(await overflowOf(dialog), 'the dialog scrolls sideways').toBeLessThanOrEqual(0);
  const played = (await dialog.getByTestId('game-board-played').boundingBox())!;
  const best = (await dialog.getByTestId('game-board-best').boundingBox())!;
  expect(best.y, 'played above best').toBeGreaterThan(played.y + played.height - 1);
  await page.screenshot({ path: 'test-results/games-390-game.png' });
});

test('Refresh pressed twice within 10 seconds: “No new games.”, then nothing at all; no error, no countdown', async ({ page }) => {
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [{ ...fresh(), last_synced_at: syncedAgo(1) }], games: fourGames(), analysis: allRows() });
  fake.syncThrottle = 'on';
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(page.getByTestId('status-lichess')).toContainText('synced 1 min ago');
  await page.getByTestId('games-refresh').click();
  await expect(page.getByTestId('games-notice')).toHaveText('No new games.');
  await expect(page.getByTestId('status-lichess')).toContainText('synced just now');
  await page.getByTestId('games-refresh').click();
  await expect.poll(() => syncs(fake)).toBe(2);
  await expect(page.getByTestId('games-refresh')).toHaveText('Refresh');
  await expect(page.getByTestId('games-notice'), 'a throttled answer says nothing').toHaveCount(0);
  expect(fake.siteSyncs, 'the second press, within 10 s, asked no site').toEqual(['lichess']);
  await expect(page.getByTestId('status-lichess')).toContainText('synced just now');
  await expect(page.getByTestId('status-lichess')).toHaveAttribute('data-error', 'false');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByText(/starts in|Retry in a minute|less than a minute/)).toHaveCount(0);
  await expect(gameCount(page)).toHaveText('4');
});

test('My Games signed out: the title and Sign in, no description line (ui-ux 09), and never “once a day”', async ({ page }) => {
  await installFakeSupabase(page);
  await page.goto('/#/games');
  const state = page.getByTestId('games-signed-out');
  await expect(state.locator('.games-state-title')).toHaveText('Connect Lichess or Chess.com to see your games here.');
  await expect(state.getByTestId('games-signin')).toHaveText('Sign in');
  await expect(state.locator('p:not(.games-state-title)')).toHaveCount(0);
  await expect(page.getByText(/once a day/)).toHaveCount(0);
});
