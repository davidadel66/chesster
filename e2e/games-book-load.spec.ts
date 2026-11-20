import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { DEFAULT_FILTERS, analysedGames, filterGames, formatPercent } from '../src/analysis/aggregate';
import { habitAndMore, hotspotTitle, hotspots, openingRows } from '../src/analysis/book';
import { installFakeSupabase, presetSignedIn } from './fakes/account';
import type { FakeConnection } from './fakes/account';
import { LOAD_OPENINGS, analysedFixtures, loadSpecs } from './fakes/analysis';

// perf: picking an opening in the Book & after book body stays quick on a real account's load (256 analysed
// games, nine openings, the biggest with 121 games; e2e/fakes/analysis.ts `loadSpecs`).

const fresh = (): FakeConnection => ({ platform: 'lichess', username: 'DavidOnLichess', verified: true, last_synced_at: new Date().toISOString(), last_error: null });
const EMPTY_RECORD = { version: 1, moves: {}, index: {}, days: {}, goal: 20 };
/** Generous, against a slow machine: the click itself lands well under 100 ms. */
const BOUND_MS = 300;

/** Clicks the opening and times it: until its button is pressed, until the body shows it, then one frame painted. */
function timedPick(page: Page, openingId: string) {
  return page.evaluate(async (id) => {
    // The tools' tsconfig has no DOM types: the little of the page this needs, written out.
    interface El {
      click(): void;
      getAttribute(name: string): string | null;
    }
    const w = globalThis as unknown as { document: { querySelector(s: string): El | null }; requestAnimationFrame(f: () => void): void };
    const d = w.document;
    const frame = () => new Promise<void>((done) => w.requestAnimationFrame(() => setTimeout(done, 0)));
    const button = d.querySelector(`[data-testid="book-opening"][data-opening="${id}"]`)!;
    const longTasks: number[] = [];
    const observer = new PerformanceObserver((l) => longTasks.push(...l.getEntries().map((e) => Math.round(e.duration))));
    observer.observe({ entryTypes: ['longtask' as never] }); // a browser entry type; Node's types don't list it
    const t0 = performance.now();
    button.click();
    const handled = performance.now() - t0;
    let pressed = -1;
    for (;;) {
      if (pressed < 0 && button.getAttribute('aria-pressed') === 'true') pressed = performance.now() - t0;
      if (d.querySelector('[data-testid="book-main"]')!.getAttribute('data-opening') === id) break;
      await frame();
    }
    await frame();
    const painted = performance.now() - t0;
    await new Promise((done) => setTimeout(done, 100)); // the long-task entries arrive late
    observer.disconnect();
    return { handled: Math.round(handled), pressed: Math.round(pressed), painted: Math.round(painted), longTasks };
  }, openingId);
}

test('picking an opening on a real account’s load: the body follows within the bound, with that opening’s numbers', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  const fixtures = analysedFixtures(Date.now(), loadSpecs());
  const fake = await installFakeSupabase(page, { remote: EMPTY_RECORD, connections: [fresh()], games: fixtures.games, analysis: fixtures.analysis });
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await expect(page.getByTestId('book-body')).toBeVisible();
  const list = filterGames(analysedGames(fixtures.summaries, fixtures.rows), DEFAULT_FILTERS, Date.now());
  const rows = openingRows(list);
  expect(rows.map((r) => [r.openingId, r.games])).toEqual(LOAD_OPENINGS.map(([id, , games]) => [id, games]));
  await expect(page.getByTestId('book-opening')).toHaveCount(rows.length);
  await expect(page.getByTestId('book-main')).toHaveAttribute('data-opening', rows[0].openingId);

  // The page at rest first: a cold browser's first frames are slow to come, whatever the page.
  await page.evaluate(async () => {
    const w = globalThis as unknown as { requestAnimationFrame(f: () => void): void };
    for (let quick = 0; quick < 5; ) {
      const t = performance.now();
      await new Promise<void>((done) => w.requestAnimationFrame(() => done()));
      quick = performance.now() - t < 50 ? quick + 1 : 0;
    }
  });

  // Each opening for the first time, then back to the biggest and around again.
  const order = [...rows.slice(1), ...rows, rows[0]];
  const timings: string[] = [];
  for (const row of order) {
    const t = await timedPick(page, row.openingId);
    timings.push(`${row.openingId} (${row.games}): ${t.handled}/${t.pressed}/${t.painted} ms${t.longTasks.length ? `, long tasks ${t.longTasks.join(' ')}` : ''}`);
    expect.soft(t.painted, `${row.openingId}: click to painted`).toBeLessThan(BOUND_MS);
    expect.soft(t.pressed, `${row.openingId}: its button is pressed at once`).toBeLessThan(BOUND_MS);
    // The right opening's numbers.
    await expect(page.locator(`[data-testid="book-opening"][data-opening="${row.openingId}"]`)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('book-score')).toHaveText(formatPercent(row.score));
    await expect(page.getByTestId('book-depth')).toHaveText(`${row.bookMoves.toFixed(1)} moves`);
    const { habit, more } = habitAndMore(hotspots(list.filter((g) => g.game.openingId === row.openingId)));
    if (habit) await expect(page.getByTestId('book-habit-move')).toHaveText(hotspotTitle(habit));
    else await expect(page.getByTestId('book-habit')).toHaveCount(0);
    await expect(page.getByTestId('book-hotspot')).toHaveCount(more.length);
    for (const [i, h] of more.entries()) await expect(page.getByTestId('book-hotspot').nth(i)).toContainText(hotspotTitle(h));
  }
  test.info().annotations.push({ type: 'click: handled/pressed/painted', description: timings.join('; ') });
  if (process.env.BOOK_TIMINGS) console.log(timings.join('\n'));
  expect(errors.filter((e) => e.includes('ResizeObserver')), 'no ResizeObserver loop').toEqual([]);
});
