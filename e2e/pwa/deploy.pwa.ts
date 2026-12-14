import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import { installFakeSupabase } from '../fakes/account';

// ui-ux decisions #19 (review pages-correctness-1): a new service worker never breaks the open page. A deploy, as
// a host does it: the server swaps build A (dist/, built by playwright.pwa.config.ts) for build B (built here with
// another anon key, so every chunk that names the entry gets a new name) and keeps none of A's files. A page still
// running A, from A's precache, is taken over by B's worker, which drops A's files from the precache; a page it
// hadn't fetched yet must still open, in B, and the page never says it couldn't load.

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const WAIT = { timeout: 15_000 };

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

interface Host {
  server: Server;
  /** Serves `dir` from now on; the build before it is gone (404). */
  deploy(dir: string): void;
  /** Holds every request for a file of the build under /assets/ until `release` (a slow install). */
  hold(): void;
  release(): void;
  origin(): string;
}

/** A static host serving one build at a time, as a deploy leaves it. */
function host(): Host {
  let root = '';
  let gate: { open: Promise<void>; release: () => void } | null = null;
  const server = createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://host').pathname;
    const file = normalize(join(root, path === '/' ? 'index.html' : path));
    if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404).end();
      return;
    }
    const send = () => {
      res.writeHead(200, {
        'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
        'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      });
      res.end(readFileSync(file));
    };
    if (gate !== null && path.startsWith('/assets/')) void gate.open.then(send);
    else send();
  });
  return {
    server,
    deploy: (dir) => {
      root = normalize(dir);
    },
    hold: () => {
      let release = () => {};
      const open = new Promise<void>((resolve) => (release = resolve));
      gate = { open, release };
    },
    release: () => {
      gate?.release();
      gate = null;
    },
    origin: () => `http://localhost:${(server.address() as AddressInfo).port}`,
  };
}

/** The entry script a build's index.html loads. */
const entryOf = (dir: string): string => {
  const src = /<script type="module" crossorigin src="([^"]+)"/.exec(readFileSync(join(dir, 'index.html'), 'utf8'))?.[1];
  if (src === undefined) throw new Error(`no entry script in ${dir}/index.html`);
  return src;
};

// The page's own globals, typed as far as these checks need (the tools' tsconfig has no DOM library).
interface PageGlobals {
  navigator: {
    serviceWorker: {
      controller: unknown;
      addEventListener(type: string, fn: () => void): void;
      getRegistration(): Promise<{ installing: unknown; waiting: unknown } | undefined>;
    };
  };
  document: { querySelector(s: string): { getAttribute(name: string): string | null } | null };
  location: { hash: string };
  sessionStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void };
  MutationObserver: new (fn: () => void) => { observe(target: unknown, options: { childList: boolean; subtree: boolean }): void };
  __takeovers: number;
}

const BUILD_A = join(REPO, 'dist');
let BUILD_B = '';
const site = host();

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  test.setTimeout(240_000);
  BUILD_B = mkdtempSync(join(tmpdir(), 'chesster-next-'));
  execFileSync('npx', ['vite', 'build', '--outDir', BUILD_B, '--emptyOutDir', '--logLevel', 'warn'], {
    cwd: REPO,
    env: { ...process.env, VITE_SUPABASE_URL: 'https://fake.supabase.co', VITE_SUPABASE_ANON_KEY: 'fake-anon-key-next' },
    stdio: 'pipe',
  });
  expect(entryOf(BUILD_B), 'build B has its own entry').not.toBe(entryOf(BUILD_A));
  await new Promise<void>((resolve) => site.server.listen(0, 'localhost', resolve));
});

test.afterAll(async () => {
  await new Promise((resolve) => site.server.close(resolve));
  if (BUILD_B !== '') rmSync(BUILD_B, { recursive: true, force: true });
});

/** The entry script the page runs. */
const entryRun = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as PageGlobals).document.querySelector('script[type="module"][src]')?.getAttribute('src'));

/** Whether "Couldn't load …" was ever drawn in this tab, across its reloads. */
const sawLoadError = (page: Page) => page.evaluate(() => (globalThis as unknown as PageGlobals).sessionStorage.getItem('saw-load-error') === '1');

/**
 * A page still running build A after B is deployed: A's worker installed on an earlier visit, then B deployed and
 * the site opened again. It runs A from A's precache until B's worker takes over (counted in `__takeovers`); with
 * `slowInstall`, B's files are held, so B is still installing when this returns.
 */
async function oldPageAfterDeploy(context: BrowserContext, { slowInstall = false } = {}): Promise<Page> {
  site.deploy(BUILD_A);
  const first = await context.newPage();
  await installFakeSupabase(first);
  await first.goto(`${site.origin()}/`);
  await expect(first.getByTestId('landing')).toBeVisible(WAIT);
  await first.waitForFunction(() => (globalThis as unknown as PageGlobals).navigator.serviceWorker.controller != null, undefined, WAIT);
  await first.close();

  site.deploy(BUILD_B);
  if (slowInstall) site.hold();
  const page = await context.newPage();
  await installFakeSupabase(page);
  await page.addInitScript(() => {
    const g = globalThis as unknown as PageGlobals;
    g.__takeovers = 0;
    g.navigator.serviceWorker.addEventListener('controllerchange', () => g.__takeovers++);
    new g.MutationObserver(() => {
      if (g.document.querySelector('[data-testid="load-error"]') !== null) g.sessionStorage.setItem('saw-load-error', '1');
    }).observe(g.document, { childList: true, subtree: true });
  });
  await page.goto(`${site.origin()}/`);
  await expect(page.getByTestId('landing')).toBeVisible(WAIT);
  expect(await entryRun(page), 'the page runs build A').toBe(entryOf(BUILD_A));
  if (slowInstall)
    await expect
      .poll(() => page.evaluate(async () => (await (globalThis as unknown as PageGlobals).navigator.serviceWorker.getRegistration())?.installing != null), WAIT)
      .toBe(true);
  else await page.waitForFunction(() => (globalThis as unknown as PageGlobals).__takeovers > 0, undefined, WAIT);
  return page;
}

const go = (page: Page, hash: string) =>
  page.evaluate((h) => {
    (globalThis as unknown as PageGlobals).location.hash = h;
  }, hash);

test('after a deploy, a page still running the old version opens Practice, in the new version, and never says it couldn’t load', async ({ context }) => {
  const page = await oldPageAfterDeploy(context);
  await go(page, '#/learn/italian?mode=practice');
  await expect(page.getByTestId('drill-status')).toHaveText('Your move', WAIT);
  expect(await entryRun(page), 'now in build B').toBe(entryOf(BUILD_B));
  expect(new URL(page.url()).hash).toBe('#/learn/italian?mode=practice');
  expect(await sawLoadError(page), 'no "Couldn’t load" on the way').toBe(false);
});

test('after a deploy, a page still running the old version opens the gallery, which was never cached', async ({ context }) => {
  const page = await oldPageAfterDeploy(context);
  await go(page, '#/openings');
  await expect(page.getByTestId('gallery')).toBeVisible({ timeout: 30_000 });
  expect(await entryRun(page), 'now in build B').toBe(entryOf(BUILD_B));
  expect(await sawLoadError(page), 'no "Couldn’t load" on the way').toBe(false);
});

test('after a deploy, a file the old page can’t get while the new version is still installing opens once that version takes over', async ({ context }) => {
  test.setTimeout(60_000);
  const page = await oldPageAfterDeploy(context, { slowInstall: true });
  await go(page, '#/openings');
  // The old version's gallery is gone from the host, and the new one isn't in charge yet.
  await expect(page.getByTestId('load-error')).toBeVisible(WAIT);
  site.release();
  await expect(page.getByTestId('gallery')).toBeVisible({ timeout: 30_000 });
  expect(await entryRun(page), 'now in build B').toBe(entryOf(BUILD_B));
  expect(new URL(page.url()).hash).toBe('#/openings');
});
