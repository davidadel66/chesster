import { Chess } from 'chess.js';
import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { DEFAULT_FILTERS, analysedGames, filterGames, formatPawns, stageRows } from '../src/analysis/aggregate';
import type { AnalysedGame, GamesFilters } from '../src/analysis/aggregate';
import { blunderMeta, blunders, errorsByMove, stageNumbers } from '../src/analysis/laterStages';
import type { BlunderCard } from '../src/analysis/laterStages';
import { GRADE_LABEL, gameDrill, moveSentence } from '../src/analysis/oneGame';
import { GAMES_EXEMPT, boxesIn } from './cardless';
import { installFakeSupabase, presetSignedIn } from './fakes/account';
import type { FakeConnection } from './fakes/account';
import { analysedFixtures } from './fakes/analysis';

// The Middlegame and Endgame views (game-analysis 07) over the seeded games and rows (e2e/fakes/analysis.ts); every
// number from the pure modules over the same fixtures.

const EMPTY_RECORD = { version: 1, moves: {}, index: {}, days: {}, goal: 20 };
const fresh = (): FakeConnection => ({ platform: 'lichess', username: 'DavidOnLichess', verified: true, last_synced_at: new Date().toISOString(), last_error: null });

async function seededPage(page: Page, path = '') {
  const fixtures = analysedFixtures();
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fixtures.games, analysis: fixtures.analysis });
  await presetSignedIn(page, fake);
  await page.goto(`/#/games${path}`);
  await expect(page.getByTestId('games-headline')).toBeVisible();
  return fixtures;
}

function selection(fixtures: ReturnType<typeof analysedFixtures>, f: Partial<GamesFilters> = {}): AnalysedGame[] {
  return filterGames(analysedGames(fixtures.summaries, fixtures.rows), { ...DEFAULT_FILTERS, ...f }, Date.now());
}

const fenAfter = (fen: string, uci: string) => {
  const chess = new Chess(fen);
  chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return chess.fen();
};

const overflowOf = (l: Locator) =>
  l.evaluate((e) => {
    const el = e as unknown as { scrollWidth: number; clientWidth: number };
    return el.scrollWidth - el.clientWidth;
  });

/** The view of `stage` over `games`: its numbers, blunders, bins and eval bars, as the pure modules have them. */
async function expectView(page: Page, games: AnalysedGame[], stage: 'middlegame' | 'endgame') {
  const view = page.getByTestId('later-stage');
  const rows = stageRows(games);
  const row = rows.find((r) => r.stage === stage)!;
  expect(row.enough).toBe(true);
  const n = stageNumbers(row);
  await expect(view.getByTestId('later-accuracy')).toHaveText(n.accuracy);
  await expect(view.getByTestId('later-eval')).toHaveText(n.evalChange);
  await expect(view.getByTestId('later-errors')).toHaveText(n.errors);
  await expect(view.getByTestId('later-games')).toHaveText(n.games);

  const want = blunders(games, stage);
  const cards = view.getByTestId('blunder');
  await expect(cards).toHaveCount(want.length);
  for (const [i, c] of want.entries()) {
    const card = cards.nth(i);
    await expect(card).toHaveAttribute('data-id', c.id);
    await expect(card).toHaveAttribute('data-ply', String(c.move.ply));
    await expect(card.getByTestId('blunder-meta')).toHaveText(blunderMeta(c, Date.now()));
    await expect(card.getByTestId('blunder-board-played')).toHaveAttribute('data-fen', fenAfter(c.move.fenBefore, c.move.uci));
    if (c.move.bestUci === null) await expect(card.getByTestId('blunder-board-best')).toHaveCount(0);
    else await expect(card.getByTestId('blunder-board-best')).toHaveAttribute('data-fen', fenAfter(c.move.fenBefore, c.move.bestUci));
  }

  const bins = errorsByMove(games);
  await expect(view.getByTestId('move-bin')).toHaveCount(bins.length);
  const barred = bins.filter((b) => b.per100 && b.per100.errors + b.per100.blunders > 0).length;
  expect(barred, 'some bins have errors to draw').toBeGreaterThan(0);
  await expect(view.locator('[data-testid="move-bin"]:has(.later-bar)')).toHaveCount(barred);

  const evalRows = view.getByTestId('eval-row');
  await expect(evalRows).toHaveCount(4);
  await expect(evalRows.getByTestId('eval-value')).toHaveText(rows.map((r) => (r.evalChange === null ? '–' : formatPawns(r.evalChange))));
  await expect(view.locator('[data-testid="eval-row"][data-focused]')).toHaveAttribute('data-stage', stage);
  return want;
}

/** Show game on a blunder card opens the game at that move. */
async function showGameAt(page: Page, games: AnalysedGame[], c: BlunderCard) {
  await page.locator(`[data-testid="blunder"][data-id="${c.id}"][data-ply="${c.move.ply}"]`).getByTestId('blunder-show').click();
  const dialog = page.getByTestId('game-dialog');
  await expect(dialog).toBeVisible();
  const move = gameDrill(games.find((g) => g.id === c.id)!).moves[c.move.ply];
  await expect(dialog.locator('[data-testid="win-dot"][aria-pressed="true"]')).toHaveAttribute('data-ply', String(c.move.ply));
  await expect(dialog.getByTestId('game-move-grade')).toHaveText(GRADE_LABEL.blunder);
  await expect(dialog.getByTestId('game-move-line')).toHaveText(moveSentence(move));
  await dialog.getByTestId('game-dialog-close').click();
  await expect(dialog).toHaveCount(0);
}

test('Middlegame: its four numbers, its known blunders as board pairs, errors by move and eval by stage; Show game opens the game at the blunder; back to Book + After book, the view goes', async ({ page }) => {
  const fixtures = await seededPage(page);
  const games = selection(fixtures);
  await page.getByTestId('stage-middlegame').click();
  const panel = page.getByTestId('stage-panel');
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText('Middlegame');
  await expect(panel.getByRole('heading', { level: 3 })).toHaveText(['Biggest blunders', 'Errors by move', 'Eval by stage']);
  const want = await expectView(page, games, 'middlegame');
  expect(want.map((c) => c.id).sort(), 'the fixtures’ middlegame blunders in 3 months').toEqual(['fb', 'fh']);
  await page.getByTestId('stage-panel').screenshot({ path: 'test-results/games-1440-middlegame.png' });
  await showGameAt(page, games, want[0]);
  await showGameAt(page, games, want[1]);

  await page.getByTestId('stage-book').click();
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText('Book & after book');
  await expect(page.getByTestId('later-stage')).toHaveCount(0);
  await page.getByTestId('stage-middlegame').click();
  await expect(page.getByTestId('later-stage')).toBeVisible();
});

test('Endgame: too few games in 3 months shows only its title and “Not enough games yet”; over a year, its numbers and known blunders, and Show game', async ({ page }) => {
  const fixtures = await seededPage(page);
  await page.getByTestId('stage-endgame').click();
  const panel = page.getByTestId('stage-panel');
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText('Endgame');
  await expect(panel.getByText('Not enough games yet')).toBeVisible();
  await expect(page.getByTestId('later-stage')).toHaveCount(0);
  await expect(panel.getByRole('heading')).toHaveCount(1);

  await page.getByTestId('filter-range-1y').click();
  await expect(panel.getByText('Not enough games yet')).toHaveCount(0);
  const games = selection(fixtures, { range: '1y' });
  const want = await expectView(page, games, 'endgame');
  expect(want.map((c) => c.id).sort(), 'the fixtures’ endgame blunders in a year').toEqual(['fe', 'fk']);
  await showGameAt(page, games, want[0]);
});

test('minimal text: no line under any title of the stage views', async ({ page }) => {
  await seededPage(page, '?range=1y');
  for (const stage of ['middlegame', 'endgame']) {
    await page.getByTestId(`stage-${stage}`).click();
    await expect(page.getByTestId('later-stage')).toBeVisible();
    const afterHeadings = await page
      .getByTestId('stage-panel')
      .locator(':is(h2, h3)')
      .evaluateAll((els) => els.map((e) => (e as unknown as { nextElementSibling: { tagName: string } | null }).nextElementSibling?.tagName ?? null));
    expect(afterHeadings.filter((t) => t === 'P')).toEqual([]);
    await expect(page.getByTestId('stage-panel').locator('p')).toHaveCount(0);
  }
});

test('390px: the Middlegame view in one column, the numbers 2×2, the board pairs stacked, no sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seededPage(page);
  await page.getByTestId('stage-middlegame').click();
  await expect(page.getByTestId('blunder')).toHaveCount(2);
  expect(await overflowOf(page.locator('html')), 'sideways overflow').toBeLessThanOrEqual(0);
  const kpis = await page.getByTestId('later-kpis').locator('> div').evaluateAll((els) =>
    els.map((e) => {
      const b = (e as unknown as { getBoundingClientRect: () => { x: number; y: number } }).getBoundingClientRect();
      return { x: Math.round(b.x), y: Math.round(b.y) };
    }),
  );
  expect(kpis[0].y).toBe(kpis[1].y);
  expect(kpis[2].y).toBeGreaterThan(kpis[0].y);
  expect(kpis[2].x).toBe(kpis[0].x);
  const card = page.getByTestId('blunder').first();
  const played = (await card.getByTestId('blunder-board-played').boundingBox())!;
  const best = (await card.getByTestId('blunder-board-best').boundingBox())!;
  expect(best.y, 'played above best').toBeGreaterThan(played.y + played.height - 1);
  expect(played.x + played.width).toBeLessThanOrEqual(390);
  const moves = (await page.getByTestId('later-errors-by-move').boundingBox())!;
  const evals = (await page.getByTestId('later-eval-by-stage').boundingBox())!;
  expect(evals.y, 'the charts in one column').toBeGreaterThan(moves.y + moves.height - 1);
  for (const b of [moves, evals]) expect(b.x + b.width).toBeLessThanOrEqual(390);
  await page.getByTestId('stage-panel').screenshot({ path: 'test-results/games-390-middlegame.png' });
});

test('card-less (ui-ux 09): the Middlegame view on the page: the numbers split by hairlines, the blunders hairline rows with their boards, the charts under hairlines; nothing draws a box', async ({ page }) => {
  await seededPage(page);
  await page.getByTestId('stage-middlegame').click();
  const view = page.getByTestId('later-stage');
  await expect(view.getByTestId('blunder')).toHaveCount(2);
  expect(await boxesIn(view, { exempt: GAMES_EXEMPT })).toEqual([]);
  const style = (l: Locator, prop: string) => l.evaluate((e, p) => (globalThis as unknown as { getComputedStyle(e: unknown): Record<string, string> }).getComputedStyle(e)[p], prop);
  const kpis = view.getByTestId('later-kpis').locator('> div');
  expect(await style(kpis.nth(0), 'borderLeftStyle'), 'the first number: no rule before it').toBe('none');
  for (const i of [1, 2, 3]) expect(await style(kpis.nth(i), 'borderLeftWidth'), `number ${i + 1}: a vertical hairline`).toBe('1px');
  expect(await style(view.getByTestId('blunder').nth(1), 'borderTopWidth'), 'a hairline between blunders').toBe('1px');
  for (const id of ['later-blunders', 'later-errors-by-move', 'later-eval-by-stage']) expect(await style(view.getByTestId(id), 'borderTopWidth'), `${id}: under a hairline`).toBe('1px');
  // A row: the two boards side by side, the words beside them.
  const row = view.getByTestId('blunder').first();
  const [played, best, meta] = await Promise.all(['blunder-board-played', 'blunder-board-best', 'blunder-meta'].map(async (id) => (await row.getByTestId(id).boundingBox())!));
  expect(Math.abs(played.y - best.y), 'the boards side by side').toBeLessThan(1);
  expect(meta.x, 'the words beside the boards').toBeGreaterThan(best.x + best.width);
});
