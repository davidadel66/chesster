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
/** Generous, against a slow machine: a click lands in about 50 ms at most. */
const BOUND_MS = 300;

interface Pick {
  /** Click to the page updated (React's render and commit): the opening's button pressed and the body showing it. */
  committed: number;
  /** Click to a frame painted after it. */
  painted: number;
  /** What the page showed once the click was handled, before any frame. */
  pressed: string | null;
  body: string | null;
  longTasks: number[];
  errors: string[];
}

/** Clicks the opening and times it, in the page. */
function timedPick(page: Page, openingId: string): Promise<Pick> {
  return page.evaluate(async (id) => {
    // The tools' tsconfig has no DOM types: the little of the page this needs, written out.
    interface El {
      click(): void;
      getAttribute(name: string): string | null;
    }
    const w = globalThis as unknown as {
      document: { querySelector(s: string): El | null };
      requestAnimationFrame(f: () => void): void;
      addEventListener(type: 'error', f: (e: { message: string }) => void): void;
      removeEventListener(type: 'error', f: (e: { message: string }) => void): void;
    };
    const button = w.document.querySelector(`[data-testid="book-opening"][data-opening="${id}"]`)!;
    const longTasks: number[] = [];
    const observer = new PerformanceObserver((l) => longTasks.push(...l.getEntries().map((e) => Math.round(e.duration))));
    observer.observe({ entryTypes: ['longtask' as never] }); // a browser entry type; Node's types don't list it
    // A ResizeObserver loop is a window error event, not a console message.
    const errors: string[] = [];
    const onError = (e: { message: string }) => errors.push(e.message);
    w.addEventListener('error', onError);
    const t0 = performance.now();
    button.click();
    await null; // React renders and commits a click's update in a microtask queued before this one
    const committed = performance.now() - t0;
    const pressed = button.getAttribute('aria-pressed');
    const body = w.document.querySelector('[data-testid="book-main"]')!.getAttribute('data-opening');
    await new Promise<void>((done) => w.requestAnimationFrame(() => setTimeout(done, 0)));
    const painted = performance.now() - t0;
    await new Promise((done) => setTimeout(done, 100)); // the long-task entries arrive late
    observer.disconnect();
    w.removeEventListener('error', onError);
    return { committed: Math.round(committed), painted: Math.round(painted), pressed, body, longTasks, errors };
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

  // Each opening for the first time, then back to the biggest and around again.
  const order = [...rows.slice(1), ...rows, rows[0]];
  const picks: Pick[] = [];
  for (const row of order) {
    const t = await timedPick(page, row.openingId);
    picks.push(t);
    // One update: the button is pressed and the body shows the opening as soon as the click is handled.
    expect(t.pressed, `${row.openingId}: its button is pressed at once`).toBe('true');
    expect(t.body, `${row.openingId}: the body follows in the same update`).toBe(row.openingId);
    expect(t.committed, `${row.openingId}: click to updated, ms`).toBeLessThan(BOUND_MS);
    expect(t.errors, `${row.openingId}: no window error (a ResizeObserver loop is one)`).toEqual([]);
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
  // A frame can come late on a busy machine (the suite's other workers), whatever the page does: the median click.
  const painted = picks.map((t) => t.painted).sort((x, y) => x - y);
  const timings = picks.map((t, i) => `${order[i].openingId} (${order[i].games}): ${t.committed}/${t.painted} ms${t.longTasks.length ? `, long tasks ${t.longTasks.join(' ')}` : ''}`);
  test.info().annotations.push({ type: 'click: updated/painted', description: timings.join('; ') });
  if (process.env.BOOK_TIMINGS) console.log(timings.join('\n'));
  expect(painted[Math.floor(painted.length / 2)], 'click to painted, the median, ms').toBeLessThan(BOUND_MS);
  expect(errors.filter((e) => e.includes('ResizeObserver')), 'no ResizeObserver loop').toEqual([]);
});
