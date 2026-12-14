import { Chess } from 'chess.js';
import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { DEFAULT_FILTERS, analysedGames, filterGames, formatPawns, formatPercent } from '../src/analysis/aggregate';
import type { AnalysedGame } from '../src/analysis/aggregate';
import { afterBookCurve, bookExits, dumbbell, habitAndMore, habitHeading, hotspotMeta, hotspotTitle, hotspots, openingRows } from '../src/analysis/book';
import { gameDrill, moveSentence } from '../src/analysis/oneGame';
import { playUci } from '../src/tree/format';
import { GAMES_EXEMPT, boxesIn } from './cardless';
import { installFakeSupabase, presetSignedIn } from './fakes/account';
import type { FakeConnection } from './fakes/account';
import { LONG, SHORT, analysedFixtures } from './fakes/analysis';
import type { FixtureSpec } from './fakes/analysis';

// game-analysis 06: the Book & after book body over seeded games and rows (e2e/fakes/analysis.ts, the real
// derivation), every number from the pure aggregations (src/analysis/book.ts) over the same games.

const base = { site: 'lichess', speed: 'blitz', drift: [0, 0.2, 0] } as const;
/**
 * Nine games: a Queen's Gambit habit (5.d5 graded inaccuracy or worse after the book in three games), a King's
 * Pawn Game with two inaccuracies, each seen once (a slip and one more hotspot, no habit), and two Italian games
 * (no hotspot; under 3: no dumbbell row).
 */
const SPECS: FixtureSpec[] = [
  { ...base, id: 'qa', moves: LONG, side: 'white', openingId: 'queens-gambit', result: 'loss', daysAgo: 2, book: 8, drift: [-0.6, 0.2, 0], inaccuracy: 'afterBook', nodeId: 'qg-exit-a' },
  { ...base, id: 'qb', moves: LONG, side: 'white', openingId: 'queens-gambit', result: 'draw', daysAgo: 4, book: 8, drift: [-0.4, 0.2, 0], inaccuracy: 'afterBook', nodeId: 'qg-exit-b' },
  { ...base, id: 'qc', moves: LONG, side: 'white', openingId: 'queens-gambit', result: 'win', daysAgo: 6, book: 8, drift: [-0.5, 0.2, 0], blunder: 'afterBook', leftFirst: 'opponent' },
  { ...base, id: 'qd', moves: LONG.slice(0, 60), side: 'white', openingId: 'queens-gambit', result: 'win', daysAgo: 8, book: 10, drift: [-0.2, 0.2, 0], leftFirst: 'line-ended' },
  { ...base, id: 'ka', moves: SHORT, side: 'black', openingId: 'kings-pawn', result: 'loss', daysAgo: 3, book: 6, drift: [0.4, 0, 0], inaccuracy: 'afterBook', nodeId: 'kp-exit' },
  { ...base, id: 'kb', moves: SHORT, side: 'black', openingId: 'kings-pawn', result: 'win', daysAgo: 5, book: 6, drift: [0.3, 0, 0] },
  { ...base, id: 'kc', moves: SHORT, side: 'black', openingId: 'kings-pawn', result: 'win', daysAgo: 7, book: 8, drift: [0.5, 0, 0], inaccuracy: 'afterBook', leftFirst: 'opponent', nodeId: 'kp-exit-c' },
  { ...base, id: 'ia', moves: SHORT.slice(0, 30), side: 'white', openingId: 'italian', result: 'draw', daysAgo: 9, book: 8, drift: [-0.1, 0, 0] },
  { ...base, id: 'ib', moves: SHORT.slice(0, 30), side: 'white', openingId: 'italian', result: 'win', daysAgo: 10, book: 8, drift: [0.1, 0, 0] },
];

/** `learnHash(id, { node }, 'practice')` (src/route.ts needs the DOM's types, so written out here). */
const learnHash = (id: string, at: { node: string }, mode: 'practice') => `#/learn/${id}?node=${at.node}&mode=${mode}`;

const fresh = (): FakeConnection => ({ platform: 'lichess', username: 'DavidOnLichess', verified: true, last_synced_at: new Date().toISOString(), last_error: null });
const EMPTY_RECORD = { version: 1, moves: {}, index: {}, days: {}, goal: 20 };
const pageOverflow = (page: Page) =>
  page.locator('html').evaluate((e) => {
    const el = e as unknown as { scrollWidth: number; clientWidth: number };
    return el.scrollWidth - el.clientWidth;
  });
const SHOTS = process.env.GA06_SHOTS; // a directory: the screenshots for the review

async function seededPage(page: Page) {
  const fixtures = analysedFixtures(Date.now(), SPECS);
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fixtures.games, analysis: fixtures.analysis });
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(page.getByTestId('book-body')).toBeVisible();
  return filterGames(analysedGames(fixtures.summaries, fixtures.rows), DEFAULT_FILTERS, Date.now());
}

/** Every block of the body, for the chosen opening, against the aggregations. */
async function expectBody(page: Page, list: AnalysedGame[], openingId: string) {
  const row = openingRows(list).find((r) => r.openingId === openingId)!;
  const chosen = list.filter((g) => g.game.openingId === openingId);
  await expect(page.locator(`[data-testid="book-opening"][data-opening="${openingId}"]`)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('book-score')).toHaveText(formatPercent(row.score));
  await expect(page.getByTestId('book-depth')).toHaveText(`${row.bookMoves.toFixed(1)} moves`);
  await expect(page.getByTestId('book-eval')).toHaveText(`${formatPawns(row.exitEval)} → ${formatPawns(row.middlegameEval)}`);
  await expect(page.getByTestId('book-accuracy')).toHaveText(formatPercent(row.accuracyAfterBook));

  const { habit, more } = habitAndMore(hotspots(chosen));
  if (habit) {
    await expect(page.getByTestId('book-habit').getByRole('heading')).toHaveText(habitHeading(habit));
    await expect(page.getByTestId('book-habit-move')).toHaveText(hotspotTitle(habit));
    await expect(page.getByTestId('book-habit-meta')).toHaveText(hotspotMeta(habit, row.games));
  } else await expect(page.getByTestId('book-habit')).toHaveCount(0);
  await expect(page.getByTestId('book-hotspot')).toHaveCount(more.length);
  for (const [i, h] of more.entries()) await expect(page.getByTestId('book-hotspot').nth(i)).toContainText(hotspotTitle(h));

  for (const b of bookExits(chosen)) {
    const col = page.locator(`[data-testid="book-exit-col"][data-move="${b.move}"]`);
    await expect(col).toHaveAttribute('data-you', String(b.you));
    await expect(col).toHaveAttribute('data-opponent', String(b.opponent));
    await expect(col).toHaveAttribute('data-line-ended', String(b.lineEnded));
  }

  const series = afterBookCurve(list);
  await expect(page.getByTestId('curve-line')).toHaveCount(series.length);
  const focusLine = page.locator('[data-testid="curve-line"][data-focus]');
  if (series.some((s) => s.openingId === openingId)) await expect(focusLine).toHaveAttribute('data-opening', openingId);
  else await expect(focusLine).toHaveCount(0);

  const bells = dumbbell(openingRows(list));
  await expect(page.getByTestId('dumbbell-row')).toHaveCount(bells.length);
  for (const r of bells) {
    const el = page.locator(`[data-testid="dumbbell-row"][data-opening="${r.openingId}"]`);
    if (r.worse) await expect(el).toHaveAttribute('data-worse', 'true');
    else await expect(el).not.toHaveAttribute('data-worse');
    await expect(el).toHaveAttribute('aria-pressed', String(r.openingId === openingId));
  }
}

/** The FEN after a move from the position before it. */
const after = (fen: string, uci: string) => {
  const chess = new Chess(fen);
  playUci(chess, uci);
  return chess.fen();
};
const fenOf = (l: Locator) => l.getAttribute('data-fen');

test('Book & after book: the openings, the chosen one’s numbers, its costliest habit with the boards, who leaves the book, the curve, more hotspots and the dumbbell; picking an opening updates every block', async ({ page }) => {
  const list = await seededPage(page);
  const rows = openingRows(list);
  expect(rows.map((r) => r.openingId), 'most games first').toEqual(['queens-gambit', 'kings-pawn', 'italian']);
  await expect(page.getByTestId('book-opening')).toHaveCount(3);

  // The Queen's Gambit by default: its habit is 5.d5, in all three games that erred there.
  const { habit } = habitAndMore(hotspots(list.filter((g) => g.game.openingId === 'queens-gambit')));
  expect(habit, 'the fixtures make a habit').toMatchObject({ count: 3, ply: 8, san: 'd5', game: 'qa' });
  await expectBody(page, list, 'queens-gambit');
  await expect(page.getByTestId('book-habit').getByRole('heading')).toHaveText('Your costliest habit');
  const move = gameDrill(list.find((g) => g.id === 'qa')!).moves[8];
  const card = page.getByTestId('book-habit');
  expect(await fenOf(card.getByTestId('game-board-played'))).toBe(after(move.fenBefore, move.uci));
  expect(await fenOf(card.getByTestId('game-board-best'))).toBe(after(move.fenBefore, move.bestUci!));
  expect(dumbbell(rows).map((r) => r.openingId), 'the Italian has 2 games: no row').toEqual(['queens-gambit', 'kings-pawn']);

  // Every block follows the opening picked (the King's Pawn Game's card is the next test's).
  await page.locator('[data-testid="book-opening"][data-opening="kings-pawn"]').click();
  await expectBody(page, list, 'kings-pawn');

  // A dumbbell row picks its opening too; the Italian, under 3 games, has no curve or dumbbell.
  await page.locator('[data-testid="dumbbell-row"][data-opening="queens-gambit"]').click();
  await expectBody(page, list, 'queens-gambit');
  await page.locator('[data-testid="book-opening"][data-opening="italian"]').click();
  await expectBody(page, list, 'italian');
  await expect(page.getByTestId('book-habit'), 'no hotspot: no card').toHaveCount(0);
  if (SHOTS) {
    await page.locator('[data-testid="book-opening"][data-opening="queens-gambit"]').click();
    await page.screenshot({ path: `${SHOTS}/book-1440.png`, fullPage: true });
  }
});

test('the costliest habit: Show game opens the newest such game at that move; Practise this line goes to its book exit', async ({ page }) => {
  const list = await seededPage(page);
  const qa = list.find((g) => g.id === 'qa')!;
  await expect(page.getByTestId('book-habit-practise')).toHaveAttribute('href', learnHash('queens-gambit', { node: 'qg-exit-a' }, 'practice'));

  await page.getByTestId('book-habit-show').click();
  const dialog = page.getByTestId('game-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('game-move-line')).toHaveText(moveSentence(gameDrill(qa).moves[8]));
  await expect(dialog.locator('[data-testid="win-dot"][data-ply="8"]')).toHaveAttribute('aria-pressed', 'true');
});

test('the costliest slip: an opening where no hotspot repeats shows the same card for its top one, with the boards, Show game and Practise this line', async ({ page }) => {
  const list = await seededPage(page);
  await page.locator('[data-testid="book-opening"][data-opening="kings-pawn"]').click();
  const ranked = hotspots(list.filter((g) => g.game.openingId === 'kings-pawn'));
  const [kp, next] = ranked;
  expect(ranked.map((h) => h.count), 'the fixtures make two hotspots, each seen once').toEqual([1, 1]);

  const card = page.getByTestId('book-habit');
  await expect(card.getByRole('heading')).toHaveText('Your costliest slip');
  await expect(page.getByTestId('book-habit-move')).toHaveText(hotspotTitle(kp));
  await expect(page.getByTestId('book-habit-meta')).toHaveText(hotspotMeta(kp, 3));
  await expect(page.getByTestId('book-habit-meta')).toContainText('1 of 3 games');
  const spot = page.getByTestId('book-hotspot');
  await expect(spot, 'the card’s hotspot is not listed again').toHaveCount(1);
  await expect(spot).toContainText(hotspotTitle(next));
  const move = gameDrill(list.find((g) => g.id === kp.game)!).moves[kp.ply];
  expect(await fenOf(card.getByTestId('game-board-played'))).toBe(after(move.fenBefore, move.uci));
  expect(await fenOf(card.getByTestId('game-board-best'))).toBe(after(move.fenBefore, move.bestUci!));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/slip-1440.png`, fullPage: true });

  await expect(page.getByTestId('book-habit-practise')).toHaveAttribute('href', learnHash('kings-pawn', kp.exit!, 'practice'));
  await page.getByTestId('book-habit-show').click();
  const dialog = page.getByTestId('game-dialog');
  await expect(dialog.getByTestId('game-move-line')).toHaveText(moveSentence(move));
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  // The hotspot after it: Practise from its book exit, and Show game at its move.
  await expect(spot.getByRole('link', { name: 'Practise' })).toHaveAttribute('href', learnHash('kings-pawn', next.exit!, 'practice'));
  await spot.getByRole('button', { name: 'Show game' }).click();
  await expect(dialog.getByTestId('game-move-line')).toHaveText(moveSentence(gameDrill(list.find((g) => g.id === next.game)!).moves[next.ply]));
});

test('390px wide: the openings a row of tabs, the habit’s boards stacked, no sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seededPage(page);
  expect(await pageOverflow(page), 'sideways overflow').toBeLessThanOrEqual(0);
  const chips = await Promise.all([0, 1].map(async (i) => (await page.getByTestId('book-opening').nth(i).boundingBox())!));
  expect(Math.abs(chips[0].y - chips[1].y), 'the openings in one row').toBeLessThan(2);
  const card = page.getByTestId('book-habit');
  const played = (await card.getByTestId('game-board-played').boundingBox())!;
  const best = (await card.getByTestId('game-board-best').boundingBox())!;
  expect(best.y, 'played above best').toBeGreaterThan(played.y + played.height - 1);
  for (const id of ['book-exits', 'after-book-curve', 'dumbbell']) {
    const box = (await page.getByTestId(id).boundingBox())!;
    expect(box.x + box.width, `${id} fits`).toBeLessThanOrEqual(390);
  }
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/book-390.png`, fullPage: true });
});

// ---- Card-less (ui-ux 09, plan 6.2): lines, spacing and type; the costliest habit the page's one tinted band. ----

/** A colour token as the browser computes it (`rgb(…)`). */
const tokenRgb = (page: Page, token: string) =>
  page.evaluate((t) => {
    const d = (globalThis as unknown as { document: { createElement(t: string): { style: Record<string, string> }; body: { append(e: unknown): void } } }).document;
    const probe = d.createElement('i');
    probe.style.color = `var(${t})`;
    d.body.append(probe);
    const rgb = (globalThis as unknown as { getComputedStyle(e: unknown): { color: string } }).getComputedStyle(probe).color;
    (probe as unknown as { remove(): void }).remove();
    return rgb;
  }, token);
const css = (l: Locator, prop: string) => l.evaluate((e, p) => (globalThis as unknown as { getComputedStyle(e: unknown): Record<string, string> }).getComputedStyle(e)[p], prop);

test('card-less at 1440×900: only the costliest habit is tinted; no section, tile, opening row, chart or list draws a border or a shadow; one filled button', async ({ page }) => {
  await seededPage(page);
  const main = page.getByTestId('games-page').locator('main');
  const habit = page.getByTestId('book-habit');
  expect(await css(habit, 'backgroundColor'), 'the habit: the one tinted band').toBe(await tokenRgb(page, '--surface-2'));
  expect(await css(habit, 'borderRadius'), 'edge to edge, no radius').toBe('0px');
  const fills = ['[data-testid="book-habit"]', '.btn-primary', '[role="tab"][aria-selected="true"]'].join(', ');
  expect(await boxesIn(main, { exempt: GAMES_EXEMPT, fills })).toEqual([]);
  await expect(main.locator('.btn-primary'), 'one filled button: Practise this line').toHaveCount(1);
  await expect(main.locator('.btn-primary')).toHaveText('Practise this line');
  // The habit spans its column: as wide as the numbers above it.
  const tiles = (await page.getByTestId('book-tiles').boundingBox())!;
  const band = (await habit.boundingBox())!;
  expect(Math.abs(band.x - tiles.x) + Math.abs(band.width - tiles.width), 'edge to edge of its column').toBeLessThan(2);

  // The King's Pawn Game has one more hotspot: a hairline row, its actions text.
  await page.locator('[data-testid="book-opening"][data-opening="kings-pawn"]').click();
  await expect(page.getByTestId('book-hotspot')).toHaveCount(1);
  expect(await boxesIn(main, { exempt: GAMES_EXEMPT, fills })).toEqual([]);
  await expect(main.locator('.btn-primary'), 'still one filled button').toHaveCount(1);
});

test('card-less: the chosen opening has a 2px accent left rule; the stage strip has no frame, hairlines above and below, and each tab is topped by its stage colour', async ({ page }) => {
  await seededPage(page);
  const accent = await tokenRgb(page, '--accent');
  const chosen = page.locator('[data-testid="book-opening"][aria-pressed="true"]');
  expect(await css(chosen, 'borderLeftWidth')).toBe('2px');
  expect(await css(chosen, 'borderLeftStyle')).toBe('solid');
  expect(await css(chosen, 'borderLeftColor')).toBe(accent);
  const other = page.locator('[data-testid="book-opening"][aria-pressed="false"]').first();
  expect(await css(other, 'borderLeftColor'), 'only the chosen one is marked').not.toBe(accent);
  await page.locator('[data-testid="book-opening"][data-opening="kings-pawn"]').click();
  expect(await css(page.locator('[data-testid="book-opening"][data-opening="kings-pawn"]'), 'borderLeftColor'), 'the mark follows the pick').toBe(accent);

  const strip = page.getByTestId('stage-strip');
  expect(await boxesIn(strip, { exempt: '.stage-seg-bar', fills: '[role="tab"][aria-selected="true"]' }).then((b) => b.filter((x) => !x.startsWith('div.stage-strip'))), 'no tab draws a box').toEqual([]);
  for (const [prop, want] of [
    ['boxShadow', 'none'],
    ['backgroundColor', 'rgba(0, 0, 0, 0)'],
    ['borderRadius', '0px'],
    ['borderLeftStyle', 'none'],
    ['borderRightStyle', 'none'],
    ['borderTopWidth', '1px'],
    ['borderBottomWidth', '1px'],
  ] as const)
    expect(await css(strip, prop), `the strip's ${prop}`).toBe(want);
  for (const [stage, token] of [
    ['book', '--stage-book'],
    ['afterBook', '--stage-after-book'],
    ['middlegame', '--stage-middlegame'],
    ['endgame', '--stage-endgame'],
  ] as const) {
    const tab = page.getByTestId(`stage-${stage}`);
    const rule = tab.locator('.stage-seg-bar');
    const [t, r] = [(await tab.boundingBox())!, (await rule.boundingBox())!];
    expect(Math.abs(r.y - t.y), `${stage}: the rule tops the tab`).toBeLessThan(1);
    expect(Math.abs(r.width - t.width), `${stage}: the rule spans the tab`).toBeLessThan(1);
    expect(r.height, `${stage}: a rule, not a bar`).toBeLessThanOrEqual(4);
    expect(await css(rule, 'backgroundColor')).toBe(await tokenRgb(page, token));
    expect(await css(tab, 'borderRadius'), `${stage}: square`).toBe('0px');
  }
  expect(await css(page.getByTestId('stage-book'), 'backgroundColor'), 'the focused tab: a light tint').toBe(await tokenRgb(page, '--surface-2'));
  expect(await css(page.getByTestId('stage-middlegame'), 'backgroundColor'), 'the others: on the page').toBe('rgba(0, 0, 0, 0)');
});
