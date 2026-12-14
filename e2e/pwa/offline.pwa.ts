import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { bandLine } from '../../src/tree/format';
import { oneTree } from '../../src/tree/types';
import type { OpeningTree } from '../../src/tree/types';
import { installFakeSupabase } from '../fakes/account';

// ui-ux ticket 21 (installable, with offline Practice), against the production build that
// playwright.pwa.config.ts builds and serves with `vite preview`: the manifest and the service worker exist, the
// precache holds the shell and never the engine or the gallery, and Practice works offline on an opening opened
// once while an opening never opened says it couldn't load.

const TREE = JSON.parse(readFileSync(new URL('../../src/data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree;
const BAND = oneTree(TREE);
const WAIT = { timeout: 15_000 };
const dist = (file: string) => new URL(`../../dist/${file}`, import.meta.url);

const status = (page: Page) => page.getByTestId('drill-status');

// The page's own globals, typed as far as these checks need (the tools' tsconfig has no DOM library).
interface CacheLike {
  keys(): Promise<{ url: string }[]>;
}
interface PageGlobals {
  navigator: { serviceWorker?: { controller: unknown } };
  caches: { keys(): Promise<string[]>; open(name: string): Promise<CacheLike> };
  localStorage: { getItem(key: string): string | null };
}

/** Waits until a service worker controls the page. */
async function controlled(page: Page): Promise<void> {
  await page.waitForFunction(() => (globalThis as unknown as PageGlobals).navigator.serviceWorker?.controller != null, undefined, WAIT);
}

/** Every path in the page's Cache Storage whose cache name matches `name`, by cache. */
async function cachedPaths(page: Page, name: RegExp): Promise<string[]> {
  return page.evaluate(async (source) => {
    const g = globalThis as unknown as PageGlobals;
    const match = new RegExp(source);
    const out: string[] = [];
    for (const cacheName of (await g.caches.keys()).filter((n) => match.test(n))) {
      for (const request of await (await g.caches.open(cacheName)).keys()) out.push(new URL(request.url).pathname);
    }
    return out;
  }, name.source);
}

/** The UCI moves played so far, read back from drill-line's SAN `data-line`. */
async function movesPlayed(page: Page): Promise<string[]> {
  const chess = new Chess();
  const text = (await page.getByTestId('drill-line').getAttribute('data-line')) ?? '';
  for (const token of text.split(' ').filter(Boolean)) chess.move(token.replace(/^\d+(\.|…)/, ''));
  return chess.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''));
}

/** Your move after `moves` in the tree: the band line's, then the learner move of the node reached. */
function yourMoveAfter(moves: string[]): string {
  const line = bandLine(TREE, BAND);
  if (moves.length < line.length) return line[moves.length];
  const prefix = moves.slice(line.length).join('.');
  const node = Object.values(BAND.nodes).find((n) => n.learnerMove && n.id === `${prefix}.${n.learnerMove.uci}`);
  if (!node) throw new Error(`no move of yours after ${prefix}`);
  return node.learnerMove!.uci;
}

/** Plays the taught move by two clicks and checks it was taken: the line grows and nothing says "Not quite". */
async function playTaughtMove(page: Page): Promise<void> {
  await expect(status(page)).toHaveText('Your move', WAIT);
  const moves = await movesPlayed(page);
  const uci = yourMoveAfter(moves);
  await page.locator(`.practice-board [data-square="${uci.slice(0, 2)}"]`).click();
  await page.locator(`.practice-board [data-square="${uci.slice(2, 4)}"]`).click();
  await expect.poll(async () => (await movesPlayed(page)).slice(0, moves.length + 1)).toEqual([...moves, uci]);
  await expect(status(page)).not.toHaveText(/Not quite/);
}

/** The reviews the progress record has counted, over every day. */
async function reviewsCounted(page: Page): Promise<number> {
  const text = await page.evaluate(() => (globalThis as unknown as PageGlobals).localStorage.getItem('chess-tree:progress'));
  if (text === null) return 0;
  const { days } = JSON.parse(text) as { days: Record<string, { reviews: number }> };
  return Object.values(days).reduce((sum, day) => sum + day.reviews, 0);
}

test('the build has a manifest Chrome can install from, and a service worker', async ({ page }) => {
  const manifest = JSON.parse(readFileSync(dist('manifest.webmanifest'), 'utf8')) as Record<string, unknown>;
  expect(manifest).toMatchObject({
    name: 'chesster',
    short_name: 'chesster',
    display: 'standalone',
    start_url: '/',
    theme_color: '#ffffff',
    background_color: '#faf8f5',
  });
  expect(manifest.icons).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }),
      expect.objectContaining({ src: '/icon-512.png', sizes: '512x512', type: 'image/png' }),
      expect.objectContaining({ src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }),
    ]),
  );

  await installFakeSupabase(page);
  await page.goto('/');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');
  await expect(page.locator('meta[name="theme-color"][media="(prefers-color-scheme: light)"]')).toHaveAttribute('content', '#ffffff');
  await expect(page.locator('meta[name="theme-color"][media="(prefers-color-scheme: dark)"]')).toHaveAttribute('content', '#1e1b18');
  await controlled(page);

  // What Chrome's Application panel reports: no reason it can't be installed, and nothing wrong in the manifest.
  const cdp = await page.context().newCDPSession(page);
  const { errors } = await cdp.send('Page.getAppManifest');
  expect(errors).toEqual([]);
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  expect(installabilityErrors).toEqual([]);
});

test('the precache holds the shell and the study app, never the engine, the gallery or an opening', async ({ page }) => {
  await installFakeSupabase(page);
  await page.goto('/');
  await controlled(page);
  const precached = await cachedPaths(page, /precache/);
  const html = readFileSync(dist('index.html'), 'utf8');
  const entry = /<script type="module" crossorigin src="([^"]+)"/.exec(html)?.[1];
  expect(entry).toBeTruthy();
  expect(precached).toEqual(expect.arrayContaining(['/index.html', entry!, '/manifest.webmanifest', '/favicon.svg']));
  expect(precached.filter((p) => p.endsWith('.png')), 'the install icons are fetched when installing').toEqual([]);
  expect(precached.some((p) => /^\/assets\/App-[\w-]+\.js$/.test(p)), 'the study app').toBe(true);
  expect(precached.some((p) => /^\/assets\/inter-latin-wght-normal-[\w-]+\.woff2$/.test(p)), 'the Latin font').toBe(true);

  expect(precached.filter((p) => p.startsWith('/engine/'))).toEqual([]);
  expect(precached.filter((p) => /Gallery|\.(tree|evals|notes|masters)-/.test(p))).toEqual([]);
  // Nothing precached carries three.js, whatever the chunk is called.
  for (const path of precached.filter((p) => p.endsWith('.js'))) {
    expect(readFileSync(dist(path.slice(1)), 'utf8'), path).not.toContain('WebGLRenderer');
  }
});

test('Practice keeps working offline on an opening opened once; one never opened says it couldn’t load', async ({ page, context }) => {
  await installFakeSupabase(page);
  await page.goto('/?seed=42#/learn/italian?mode=practice');
  await controlled(page);
  await playTaughtMove(page);
  const reviews = await reviewsCounted(page);
  expect(reviews).toBeGreaterThan(0);

  // The opening's data came before the worker took over; it is handed over and cached.
  await expect
    .poll(async () => (await cachedPaths(page, /^chesster-/)).filter((p) => /\/italian\.(tree|evals|notes)-/.test(p)).length, WAIT)
    .toBe(3);

  await context.setOffline(true);
  await page.reload();
  await playTaughtMove(page);
  await expect.poll(() => reviewsCounted(page), { message: 'the review is counted' }).toBeGreaterThan(reviews);

  await page.goto('/#/learn/ruy-lopez');
  await expect(page.getByTestId('load-error')).toContainText("Couldn't load this opening.", WAIT);
  // Never a dead end in an installed window: the header stays, and a page that needs nothing more opens offline.
  await expect(page.getByTestId('nav-openings')).toHaveAttribute('aria-current', 'page');
  await page.getByTestId('nav-progress').click();
  await expect(page.getByTestId('progress-page')).toBeVisible();
});

test('a piece set chosen online is drawn offline too (ui-ux 26): its chunk is cached when first used', async ({ page, context }) => {
  await installFakeSupabase(page);
  await page.addInitScript(() =>
    (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem(
      'chess-tree:prefs',
      JSON.stringify({ sound: 'off', board: 'wood', pieces: 'celtic' }),
    ),
  );
  await page.goto('/?seed=42#/learn/italian?mode=practice');
  await controlled(page);
  await expect(status(page)).toHaveText('Your move', WAIT);
  // A downloaded set's pieces are pictures; cburnett's are inline SVG.
  await expect(page.locator('.practice-board [data-piece] img').first()).toBeVisible();
  // Never precached: the set's chunk joins the runtime cache once it was used.
  expect((await cachedPaths(page, /precache/)).filter((p) => /\/celtic-/.test(p))).toEqual([]);
  await expect.poll(async () => (await cachedPaths(page, /^chesster-/)).filter((p) => /\/assets\/celtic-[\w-]+\.js$/.test(p)).length, WAIT).toBe(1);

  await context.setOffline(true);
  await page.reload();
  await expect(status(page)).toHaveText('Your move', WAIT);
  await expect(page.locator('.practice-board [data-piece] img').first()).toBeVisible();
  await expect(page.locator('.practice-board [data-piece] svg')).toHaveCount(0);
});
