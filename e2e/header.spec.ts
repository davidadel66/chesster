import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { displayName, lineNames } from '../src/practice/names';
import { localDate } from '../src/progress/progress';
import { bandLineKeys, punishKeys, yourMoveKeys } from '../src/tree/annotations';
import { oneTree } from '../src/tree/types';
import type { OpeningTree } from '../src/tree/types';
import { installFakeSupabase, presetSignedIn } from './fakes/account';
import { FAKE_ENGINE_URL, installFakeEngine } from './fakes/engine';

// The site header (SiteHeader): the same brand and three links in the same order on every page, the current
// page marked, the account chip ("Sign in" / "Profile"); the landing's one call to action; Practise links
// that open Practice (`?mode=practice`); and phone width. Supabase is the fake in e2e/fakes/account.ts.

const PROGRESS_KEY = 'chess-tree:progress';
const ITALIAN = JSON.parse(readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree;
const italianTree = oneTree(ITALIAN);
const SICILIAN = JSON.parse(readFileSync(new URL('../src/data/sicilian.tree.json', import.meta.url), 'utf8')) as OpeningTree;
const sicilianTree = oneTree(SICILIAN);

/** The pages that carry the header, with the link that is the current page on each (null: none). */
const SURFACES: { name: string; hash: string; ready: string; current: string | null }[] = [
  { name: 'landing', hash: '#/', ready: 'landing', current: null },
  { name: 'gallery (White)', hash: '#/openings', ready: 'gallery', current: 'Openings' },
  { name: 'gallery (Black)', hash: '#/openings/black', ready: 'gallery', current: 'Openings' },
  { name: 'study', hash: '#/learn/italian', ready: 'mode-explore', current: 'Openings' },
  { name: 'progress', hash: '#/progress', ready: 'progress-page', current: 'Progress' },
  { name: 'games', hash: '#/games', ready: 'games-page', current: 'My Games' },
  { name: 'profile', hash: '#/profile', ready: 'profile-page', current: null },
  { name: 'first run', hash: '#/start', ready: 'start-page', current: null },
];

const header = (page: Page) => page.locator('header.app-header');
const chip = (page: Page) => header(page).getByTestId('account-chip');
const hashOf = (page: Page) => page.evaluate(() => (globalThis as unknown as { location: { hash: string } }).location.hash);

/** A full load of `hash`, wherever the page is (a hash-only `goto` would not reload the app). */
async function open(page: Page, hash: string, ready: string): Promise<void> {
  await page.goto('about:blank');
  await page.goto(`/${hash}`);
  // The gallery's lazy chunk and its three.js stage under SwiftShader can take over 5s when the suite runs in
  // parallel (5.7s measured), so this wait gets more than the default.
  await expect(page.getByTestId(ready).first()).toBeVisible({ timeout: 30_000 });
}

/** Stores `record` as the progress record before the app first loads. */
async function storeProgress(page: Page, record: unknown): Promise<void> {
  await page.addInitScript(
    ({ key, value }) => {
      const g = globalThis as unknown as { localStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void } };
      if (g.localStorage.getItem(key) === null) g.localStorage.setItem(key, value);
    },
    { key: PROGRESS_KEY, value: JSON.stringify(record) },
  );
}

const learning = (last: number) => ({ state: 'learning', clean: 1, due: '2026-10-07', last });
const DAY = new Date(2026, 9, 6, 10, 0).getTime();
/** The Italian reviewed first, the Sicilian after it: the Sicilian is the opening practised last. */
const SICILIAN_LAST = {
  version: 1,
  moves: { 'it|1': learning(DAY), 'sic|1': learning(DAY + 60_000) },
  openingIndex: { italian: { moves: ['it|1'], punishes: [] }, sicilian: { moves: ['sic|1'], punishes: [] } },
  days: {},
  goal: 20,
};
/** The same two openings, the Sicilian practised last, but nothing due before 2099. */
const NOTHING_DUE = {
  ...SICILIAN_LAST,
  moves: { 'it|1': { ...learning(DAY), due: '2099-01-01' }, 'sic|1': { ...learning(DAY + 60_000), due: '2099-01-01' } },
};

test('every page has the one header: brand, Openings, Progress, My Games in that order, its own link marked as the current page, then the account chip', async ({ page }) => {
  // Seven full loads, two of them the gallery's three.js stage under SwiftShader, which is slow.
  test.setTimeout(120_000);
  await installFakeSupabase(page);
  for (const s of SURFACES) {
    await open(page, s.hash, s.ready);
    await expect(header(page), s.name).toHaveCount(1);
    const links = header(page).locator('nav a');
    await expect(links, s.name).toHaveText(['chesster', 'Openings', 'Progress', 'My Games']);
    expect(await links.evaluateAll((as) => as.map((a) => a.getAttribute('href'))), s.name).toEqual(['#/', '#/openings', '#/progress', '#/games']);
    const current = header(page).locator('nav a[aria-current="page"]');
    if (s.current === null) await expect(current, s.name).toHaveCount(0);
    else await expect(current, s.name).toHaveText([s.current]);
    // Signed out, the chip reads "Sign in" and comes after the links.
    await expect(chip(page), s.name).toHaveText('Sign in');
    await expect(chip(page), s.name).toHaveAttribute('href', '#/profile');
    await expect(header(page).locator('a.nav-link'), s.name).toHaveText(['Openings', 'Progress', 'My Games', 'Sign in']);
    await expect(page.getByTestId('nav-profile'), `${s.name}: no separate Profile link`).toHaveCount(0);
  }
  // The current page's link looks different from the others (the accent underline).
  await open(page, '#/progress', 'progress-page');
  const decoration = (id: string) => page.getByTestId(id).evaluate((a) => (globalThis as unknown as { getComputedStyle(e: unknown): { textDecorationLine: string } }).getComputedStyle(a).textDecorationLine);
  expect(await decoration('nav-progress')).toBe('underline');
  expect(await decoration('nav-games')).toBe('none');
});

test('signed in, the account chip reads "Profile" on every page and is the current page on the profile', async ({ page }) => {
  // Seven full loads, two of them the gallery's three.js stage under SwiftShader, which is slow.
  test.setTimeout(120_000);
  const fake = await installFakeSupabase(page);
  await presetSignedIn(page, fake);
  for (const s of SURFACES) {
    await open(page, s.hash, s.ready);
    await expect(chip(page), s.name).toHaveText('Profile');
    await expect(chip(page), s.name).toHaveAttribute('href', '#/profile');
    if (s.name === 'profile') await expect(chip(page)).toHaveAttribute('aria-current', 'page');
    else await expect(chip(page), s.name).not.toHaveAttribute('aria-current', 'page');
  }
});

test('landing: "Start learning" is the one button; a fresh visitor gets the first run (ui-ux 18: side, then opening)', async ({ page }) => {
  await installFakeSupabase(page);
  await open(page, '#/', 'landing');
  await expect(page.getByTestId('nav-start')).toHaveText('Start learning');
  await expect(page.getByTestId('nav-start')).toHaveAttribute('href', '#/start');
  await expect(page.getByTestId('cta-start')).toHaveText('Start learning');
  await expect(page.getByTestId('cta-start')).toHaveAttribute('href', '#/start');
  await expect(page.getByTestId('cta-italian')).toHaveCount(0);
  // Every button-styled link on the landing is "Start learning"; the links to the gallery are plain text.
  await page.getByTestId('cta-openings').scrollIntoViewIfNeeded();
  await expect(page.getByTestId('cta-openings')).toHaveAttribute('href', '#/openings');
  await expect(page.locator('.landing a.btn-primary, .landing a.btn-secondary')).toHaveText(['Start learning', 'Start learning']);
  await page.getByTestId('nav-start').click();
  await expect.poll(() => hashOf(page)).toBe('#/start');
  await expect(page.getByTestId('start-page').locator('h1')).toHaveText('Play as');
  // The first run is in no section: the header marks no link as the current page.
  await expect(header(page).locator('nav a[aria-current="page"]')).toHaveCount(0);
});

test('landing: with progress and nothing due, "Start learning" opens the opening practised last, in Explore', async ({ page }) => {
  await installFakeSupabase(page);
  await storeProgress(page, NOTHING_DUE);
  await open(page, '#/', 'landing');
  await expect(page.getByTestId('nav-start')).toHaveText('Start learning');
  await expect(page.getByTestId('nav-start')).toHaveAttribute('href', '#/learn/sicilian');
  await expect(page.getByTestId('cta-start')).toHaveText('Start learning');
  await expect(page.getByTestId('cta-start')).toHaveAttribute('href', '#/learn/sicilian');
  await page.getByTestId('cta-start').click();
  await expect.poll(() => hashOf(page)).toBe('#/learn/sicilian');
  await expect(page.locator('.app-header h1')).toContainText('Sicilian Defense');
  await expect(page.getByTestId('mode-explore')).toHaveAttribute('aria-pressed', 'true');
});

test('landing: with moves due, the one button reads "Review · N due" (N across your openings) and opens Practice on the opening with the most due, ties to the one practised last', async ({ page }) => {
  await installFakeSupabase(page);
  // One move due in the Italian, one in the Sicilian: a tie, and the Sicilian was practised last.
  await storeProgress(page, SICILIAN_LAST);
  await open(page, '#/', 'landing');
  for (const id of ['nav-start', 'cta-start']) {
    await expect(page.getByTestId(id), id).toHaveText('Review · 2 due');
    await expect(page.getByTestId(id), id).toHaveAttribute('href', '#/learn/sicilian?mode=practice');
  }
  // Still the one button: every button-styled link on the landing reads the same.
  await expect(page.locator('.landing a.btn-primary, .landing a.btn-secondary')).toHaveText(['Review · 2 due', 'Review · 2 due']);
  await page.getByTestId('cta-start').click();
  await expect.poll(() => hashOf(page)).toBe('#/learn/sicilian?mode=practice');
  await expect(page.locator('.app-header h1')).toContainText('Sicilian Defense');
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'true');
});

test('landing and Progress: due punishes never count toward "Review · N due", which opens Lines on a move that is due (decisions #16)', async ({ page }) => {
  await installFakeSupabase(page);
  // Two punishes due in the Italian (practised last), and in the Sicilian its first move of yours (1…c5) due.
  const italianPunishes = punishKeys(italianTree).slice(0, 2);
  const [c5] = bandLineKeys(SICILIAN, sicilianTree);
  await storeProgress(page, {
    ...SICILIAN_LAST,
    moves: { [c5]: learning(DAY), ...Object.fromEntries(italianPunishes.map((k) => [k, learning(DAY + 60_000)])) },
    openingIndex: {
      italian: { moves: yourMoveKeys(ITALIAN, italianTree), punishes: punishKeys(italianTree) },
      sicilian: { moves: yourMoveKeys(SICILIAN, sicilianTree), punishes: [] },
    },
  });
  await open(page, '#/progress', 'progress-page');
  await expect(page.getByTestId('progress-due-total')).toHaveText('1 move due');
  await expect(page.getByTestId('progress-due-link')).toHaveAttribute('href', '#/learn/sicilian?mode=practice');
  const row = (id: string) => page.locator(`[data-testid="progress-opening"][data-opening="${id}"]`).getByTestId('progress-opening-due');
  await expect(row('italian')).toHaveText('0 due');
  await expect(row('sicilian')).toHaveText('1 due');

  await open(page, '#/', 'landing');
  for (const id of ['nav-start', 'cta-start']) {
    await expect(page.getByTestId(id), id).toHaveText('Review · 1 due');
    await expect(page.getByTestId(id), id).toHaveAttribute('href', '#/learn/sicilian?mode=practice');
  }
  // It opens a review: the first move asked is the due one, not a New one with its cue.
  await page.getByTestId('cta-start').click();
  await expect(page.getByTestId('drill-status')).toHaveText('Your move', { timeout: 15_000 });
  await expect(page.locator('.app-header h1')).toContainText('Sicilian Defense');
  await expect(page.getByTestId('cue-new')).toHaveCount(0);
});

test('a Practise link opens Practice; the same opening without ?mode=practice opens Explore as before', async ({ page }) => {
  await installFakeSupabase(page);
  await storeProgress(page, SICILIAN_LAST);
  await open(page, '#/progress', 'progress-page');
  const practise = page.locator('[data-testid="progress-opening"][data-opening="sicilian"]').getByTestId('progress-practice');
  await expect(practise).toHaveAttribute('href', '#/learn/sicilian?mode=practice');
  await practise.click();
  await expect.poll(() => hashOf(page)).toBe('#/learn/sicilian?mode=practice');
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('practice-line-no')).toHaveText('Line 1');
  await expect(page.getByTestId('practice-line-name')).toBeVisible();
  await expect(page.locator('.tree-panel')).toHaveCount(0);

  // No param: Explore, with the tree.
  await open(page, '#/learn/sicilian', 'mode-explore');
  await expect(page.getByTestId('mode-explore')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.tree-panel')).toHaveCount(1);
});

test('progress: "N moves due" opens Practice on the opening with the most due, not the one practised last', async ({ page }) => {
  await installFakeSupabase(page);
  // Two due in the Italian, one in the Sicilian, which was practised last.
  await storeProgress(page, {
    ...SICILIAN_LAST,
    moves: { ...SICILIAN_LAST.moves, 'it|2': learning(DAY) },
    openingIndex: { ...SICILIAN_LAST.openingIndex, italian: { moves: ['it|1', 'it|2'], punishes: [] } },
  });
  await open(page, '#/progress', 'progress-page');
  await expect(page.getByTestId('progress-due-total')).toHaveText('3 moves due');
  const link = page.getByTestId('progress-due-link');
  await expect(link).toHaveText('3 moves due');
  await expect(link).toHaveAttribute('href', '#/learn/italian?mode=practice');
  await link.click();
  await expect.poll(() => hashOf(page)).toBe('#/learn/italian?mode=practice');
  await expect(page.locator('.app-header h1')).toContainText('Italian Game');
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'true');
});

test('progress: with nothing due, "0 moves due" is plain text', async ({ page }) => {
  await installFakeSupabase(page);
  await storeProgress(page, NOTHING_DUE);
  await open(page, '#/progress', 'progress-page');
  await expect(page.getByTestId('progress-due-total')).toHaveText('0 moves due');
  await expect(page.getByTestId('progress-due-link')).toHaveCount(0);
  await expect(page.getByTestId('progress-summary').locator('.progress-summary-due a')).toHaveCount(0);
});

test('a node link opens Explore on that node; with ?mode=practice it opens Practice on the line through it', async ({ page }) => {
  await installFakeSupabase(page);
  const node = italianTree.nodes.root.children[1];
  await open(page, `#/learn/italian?node=${node}`, 'mode-explore');
  await expect(page.getByTestId('mode-explore')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.tree-panel')).toHaveCount(1);

  await open(page, `#/learn/italian?node=${node}&mode=practice`, 'mode-practice');
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'true');
  // Practice in its shell, on the line through that node: its name is the first of the session's lines.
  await expect(page.getByTestId('practice-line-no')).toHaveText('Line 1');
  await expect(page.getByTestId('practice-this-line')).toBeVisible();
  const line = (() => {
    let id = node;
    while (italianTree.nodes[id].children.length > 0) id = italianTree.nodes[id].children[0];
    return displayName(lineNames(ITALIAN).get(id)!);
  })();
  await expect(page.getByTestId('practice-line-name')).toHaveText(line);
  await expect(page.getByTestId('session-line').first()).toHaveText(`${line}, now`);
});

test('390px wide: the header fits the screen on the landing (with "Start learning" in view), and the landing, profile, progress and games pages do not scroll sideways', async ({ page }) => {
  await installFakeSupabase(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = () =>
    page.evaluate(() => {
      const d = (globalThis as unknown as { document: { documentElement: { scrollWidth: number; clientWidth: number } } }).document.documentElement;
      return d.scrollWidth - d.clientWidth;
    });
  /** Every link and control in the header lies inside the viewport. */
  const headerFits = async (name: string) => {
    const box = await header(page).boundingBox();
    expect(box, `${name}: header box`).not.toBeNull();
    expect(box!.x, `${name}: header left`).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width, `${name}: header right`).toBeLessThanOrEqual(390);
    for (const a of await header(page).locator('a').all()) {
      const b = await a.boundingBox();
      expect(b, `${name}: link box`).not.toBeNull();
      expect(b!.x, `${name}: ${await a.textContent()} left`).toBeGreaterThanOrEqual(0);
      expect(b!.x + b!.width, `${name}: ${await a.textContent()} right`).toBeLessThanOrEqual(390);
    }
  };

  await open(page, '#/', 'landing');
  await headerFits('landing');
  await expect(page.getByTestId('nav-start')).toBeInViewport({ ratio: 1 });
  expect(await header(page).evaluate((h) => (h as unknown as { scrollWidth: number }).scrollWidth), 'landing: header content width').toBeLessThanOrEqual(390);
  // The whole landing, down to the footer (its lazy sections loaded), stays inside the screen (ui-ux 06).
  await page.mouse.wheel(0, 20_000);
  await expect(page.getByTestId('cta-openings')).toBeVisible({ timeout: 15_000 });
  await page.locator('.landing-footer').scrollIntoViewIfNeeded();
  expect(await overflow(), 'landing: sideways overflow').toBeLessThanOrEqual(0);
  await page.screenshot({ path: 'test-results/header-390-landing.png' });

  await open(page, '#/profile', 'profile-page');
  await headerFits('profile');
  expect(await overflow(), 'profile: sideways overflow').toBeLessThanOrEqual(0);
  await page.screenshot({ path: 'test-results/header-390-profile.png' });
  for (const s of SURFACES.filter((x) => x.name === 'progress' || x.name === 'games')) {
    await open(page, s.hash, s.ready);
    await headerFits(s.name);
    expect(await overflow(), `${s.name}: sideways overflow`).toBeLessThanOrEqual(0);
  }
});

/**
 * Waits until the header's text is drawn in its real fonts. The faces load with `font-display: swap`, so until
 * they arrive the text is drawn in fallback fonts of other widths (the brand keeps its box: see the last test).
 * Each face is asked for by the element's own computed font, so a failed load fails the test here.
 */
async function headerFontsLoaded(page: Page): Promise<void> {
  await header(page)
    .locator('[data-testid="brand-link"], [data-testid="brand-link"] em, a.nav-link')
    .evaluateAll(async (els) => {
      type Style = { fontStyle: string; fontWeight: string; fontSize: string; fontFamily: string };
      const g = globalThis as unknown as {
        getComputedStyle(e: unknown): Style;
        document: { fonts: { load(font: string, text: string): Promise<unknown[]>; ready: Promise<unknown> } };
      };
      for (const el of els) {
        const s = g.getComputedStyle(el);
        const font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
        const faces = await g.document.fonts.load(font, el.textContent ?? '');
        if (faces.length === 0) throw new Error(`no web font face for "${font}"`);
      }
      await g.document.fonts.ready;
    });
}

/** The boxes of the brand and the three links and the header's own box, measured once the fonts are in. */
async function headerGeometry(page: Page) {
  await headerFontsLoaded(page);
  const box = async (id: string) => {
    const b = await header(page).getByTestId(id).boundingBox();
    expect(b, `${id} has a box`).not.toBeNull();
    return [b!.x, b!.y, b!.width, b!.height];
  };
  const h = await header(page).boundingBox();
  return {
    header: [h!.x, h!.y, h!.width],
    marks: { brand: await box('brand-link'), openings: await box('nav-openings'), progress: await box('nav-progress'), games: await box('nav-games') },
  };
}

// 820: the first row of the two-row header (ui-ux 03) is the one geometry there.
for (const width of [1440, 820, 390]) {
  test(`${width}px wide: the header sits in the same place on every page, with the brand and the three links at the same x, y, width and height`, async ({ page }) => {
    // The gallery's three.js stage renders under SwiftShader, which is slow.
    test.setTimeout(120_000);
    await installFakeSupabase(page);
    await page.setViewportSize({ width, height: 900 });
    const [first, ...rest] = SURFACES;
    await open(page, first.hash, first.ready);
    const want = await headerGeometry(page);
    expect(want.header, `${first.name}: the header spans the screen from the top`).toEqual([0, 0, width]);
    for (const s of rest) {
      await open(page, s.hash, s.ready);
      const got = await headerGeometry(page);
      expect(got.header, `${s.name}: header`).toEqual(want.header);
      for (const [name, b] of Object.entries(got.marks)) {
        const w = want.marks[name as keyof typeof want.marks];
        b.forEach((v, i) => expect(Math.abs(v - w[i]), `${s.name}: ${name} [x, y, w, h] ${b} vs ${first.name} ${w}`).toBeLessThanOrEqual(1));
      }
    }
  });
}

for (const width of [1440, 390]) {
  test(`${width}px wide: a late wordmark font moves nothing in the header`, async ({ page }) => {
    await installFakeSupabase(page);
    await page.setViewportSize({ width, height: 900 });
    // A slow first visit: the serif's files are held back until the header has been drawn and measured.
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(/instrument-serif[^/]*\.woff2?(\?|$)/, async (route) => {
      await held;
      await route.continue();
    });
    // Not `load`: a held preload holds that event back too.
    await page.goto('/#/', { waitUntil: 'commit' });
    const brand = header(page).getByTestId('brand-link');
    const firstLink = header(page).getByTestId('nav-openings');
    await expect(firstLink).toBeVisible();
    const serifIsIn = () =>
      brand.evaluate((el) => {
        const g = globalThis as unknown as {
          getComputedStyle(e: unknown): { fontSize: string };
          document: { fonts: { check(font: string, text: string): boolean } };
        };
        const size = g.getComputedStyle(el).fontSize;
        return g.document.fonts.check(`${size} 'Instrument Serif'`, 'chess') && g.document.fonts.check(`italic ${size} 'Instrument Serif'`, 'ter');
      });
    expect(await serifIsIn(), 'the wordmark is still in its fallback font').toBe(false);
    const before = { brand: await brand.boundingBox(), link: await firstLink.boundingBox() };

    release();
    await headerFontsLoaded(page);
    expect(await serifIsIn(), 'the wordmark is in Instrument Serif').toBe(true);
    const after = { brand: await brand.boundingBox(), link: await firstLink.boundingBox() };

    expect(Math.abs(after.link!.x - before.link!.x), `the first link's x: ${before.link!.x} before the font, ${after.link!.x} after`).toBeLessThanOrEqual(0.5);
    expect(Math.abs(after.brand!.width - before.brand!.width), `the brand's width: ${before.brand!.width} before, ${after.brand!.width} after`).toBeLessThanOrEqual(0.5);
    // The reserved width is the wordmark's own width in its real font, so the gap to the first link is the design's.
    const inkWidth = await brand.evaluate((el) => {
      const g = globalThis as unknown as {
        document: { createRange(): { selectNodeContents(n: unknown): void; getBoundingClientRect(): { width: number } } };
      };
      const range = g.document.createRange();
      range.selectNodeContents(el);
      return range.getBoundingClientRect().width;
    });
    expect(Math.abs(inkWidth - after.brand!.width), `the wordmark is ${inkWidth}px wide in a ${after.brand!.width}px box`).toBeLessThanOrEqual(0.5);
  });
}

// Between phones and desktops (ui-ux ticket 03): from 721 to 1099px wide a page's centre (the opening's name and
// side, the gallery's White/Black) and its own controls sit on a second row, so nothing in the header overlaps.

/** Today's goal met: the streak chip shows, the widest the study and gallery headers' end slot gets. */
const STREAK_TODAY = () => ({ version: 1, moves: {}, openingIndex: {}, days: { [localDate(Date.now())]: { reviews: 20, goal: 20 } }, goal: 20 });

/** The pages whose header the middle widths are checked on: the study app in both modes, then SURFACES' others. */
const MIDDLE_SURFACES: { name: string; hash: string; ready: string }[] = [
  { name: 'study (Explore)', hash: '#/learn/italian', ready: 'mode-explore' },
  { name: 'study (Practice)', hash: '#/learn/italian?mode=practice', ready: 'mode-practice' },
  { name: 'study as Black (Practice)', hash: '#/learn/scandinavian?mode=practice', ready: 'mode-practice' },
  ...SURFACES.filter((s) => s.name !== 'study'),
];

/** The header's items: the brand, each link, the page's centre (h1, side chip, toggle) and the end slot's controls. */
async function headerItems(page: Page): Promise<{ name: string; box: { x: number; y: number; width: number; height: number } }[]> {
  const items = header(page).locator('[data-testid="brand-link"], .header-start > a.nav-link, .header-centre > *, .header-end > :not(.header-tools), .header-tools > *');
  const out = [];
  for (const item of await items.all()) {
    const box = await item.boundingBox();
    expect(box, 'a header item has a box').not.toBeNull();
    const name = (await item.getAttribute('data-testid')) ?? (await item.evaluate((e) => `${e.tagName.toLowerCase()}.${e.className}`));
    out.push({ name, box: box! });
  }
  return out;
}

/** The lines a link's text is drawn on. */
const textLines = (page: Page, testId: string) =>
  header(page)
    .getByTestId(testId)
    .evaluate((el) => {
      const g = globalThis as unknown as { document: { createRange(): { selectNodeContents(n: unknown): void; getClientRects(): { length: number } } } };
      const range = g.document.createRange();
      range.selectNodeContents(el);
      return range.getClientRects().length;
    });

// 1050: the two rows last to 1099px, since a long name (Scandinavian Defense) and a streak don't fit one row there.
for (const width of [740, 820, 900, 1050]) {
  test(`${width}px wide: no two of the header's items overlap, each lies inside the screen's gutters, and each link is one line`, async ({ page }) => {
    // Nine full loads, two of them the gallery's three.js stage under SwiftShader, which is slow.
    test.setTimeout(120_000);
    await installFakeSupabase(page);
    await storeProgress(page, STREAK_TODAY());
    await page.setViewportSize({ width, height: 800 });
    // Up to 760px Practice has its own short header (ui-ux 19): e2e/phone-practice.spec.ts checks it there.
    for (const s of MIDDLE_SURFACES.filter((m) => width > 760 || !m.hash.includes('mode=practice'))) {
      await open(page, s.hash, s.ready);
      await headerFontsLoaded(page);
      if (s.name.startsWith('study') || s.name.startsWith('gallery')) await expect(header(page).getByTestId('streak-chip'), s.name).toBeVisible();
      const items = await headerItems(page);
      // Inside the screen, and inside the header's side padding (the page gutter).
      const pad = await header(page).evaluate((h) => {
        const g = globalThis as unknown as { getComputedStyle(e: unknown): { paddingLeft: string; paddingRight: string } };
        const st = g.getComputedStyle(h);
        return { left: parseFloat(st.paddingLeft), right: parseFloat(st.paddingRight) };
      });
      for (const { name, box } of items) {
        expect(box.x, `${s.name}: ${name} left`).toBeGreaterThanOrEqual(pad.left - 0.5);
        expect(box.x + box.width, `${s.name}: ${name} right`).toBeLessThanOrEqual(width - pad.right + 0.5);
        expect(box.y, `${s.name}: ${name} top`).toBeGreaterThanOrEqual(0);
      }
      for (let i = 0; i < items.length; i++)
        for (let j = i + 1; j < items.length; j++) {
          const [a, b] = [items[i].box, items[j].box];
          const across = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
          const down = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
          expect(across > 0.5 && down > 0.5, `${s.name}: ${items[i].name} overlaps ${items[j].name}`).toBe(false);
        }
      for (const id of ['nav-openings', 'nav-progress', 'nav-games', 'account-chip'])
        expect(await textLines(page, id), `${s.name}: ${id} on one line`).toBe(1);
    }
  });
}

test('820px wide: the Explore and Practice boards fit under the two-row header without the page scrolling', async ({ page }) => {
  await installFakeSupabase(page);
  await page.setViewportSize({ width: 820, height: 800 });
  const pageScroll = () =>
    page.evaluate(() => {
      const d = (globalThis as unknown as { document: { documentElement: { scrollHeight: number; clientHeight: number } } }).document.documentElement;
      return d.scrollHeight - d.clientHeight;
    });
  for (const [hash, ready, last] of [
    ['#/learn/italian', 'mode-explore', '.board-wrapper'],
    ['#/learn/italian?mode=practice', 'mode-practice', '.practice-foot-actions'],
  ] as const) {
    await open(page, hash, ready);
    await headerFontsLoaded(page);
    const head = (await header(page).boundingBox())!;
    const board = (await page.locator('.board-wrapper').first().boundingBox())!;
    expect(board.y, `${hash}: the board starts under the header`).toBeGreaterThanOrEqual(head.y + head.height);
    const end = (await page.locator(last).first().boundingBox())!;
    expect(end.y + end.height, `${hash}: ${last} ends inside the screen`).toBeLessThanOrEqual(800);
    expect(await pageScroll(), `${hash}: the page does not scroll`).toBeLessThanOrEqual(0);
  }
});

// Tab titles (ui-ux ticket 03): Root names each route; the study app names the opening and what you are doing in it.

test('every route sets the tab title: the page, then the app', async ({ page }) => {
  // Nine full loads, two of them the gallery's three.js stage under SwiftShader, which is slow.
  test.setTimeout(120_000);
  await installFakeSupabase(page);
  const titles: [string, string, string][] = [
    ['#/', 'landing', 'chesster'],
    ['#/openings', 'gallery', 'Openings · chesster'],
    ['#/openings/black', 'gallery', 'Openings · chesster'],
    ['#/progress', 'progress-page', 'Progress · chesster'],
    ['#/games', 'games-page', 'My Games · chesster'],
    ['#/profile', 'profile-page', 'Profile · chesster'],
    ['#/learn/nope', 'not-found', 'Not found · chesster'],
    ['#/learn/italian', 'mode-explore', 'Italian Game · Explore · chesster'],
    ['#/learn/sicilian?mode=practice', 'mode-practice', 'Sicilian Defense · Practice · chesster'],
  ];
  for (const [hash, ready, title] of titles) {
    await open(page, hash, ready);
    await expect(page, hash).toHaveTitle(title);
  }
  // A hash change within the loaded app (no reload) retitles the tab too.
  await page.getByTestId('nav-progress').click();
  await expect(page.getByTestId('progress-page')).toBeVisible();
  await expect(page).toHaveTitle('Progress · chesster');
});

test('the study app titles the tab with the opening and Explore, Practice or a bot game', async ({ page }) => {
  await installFakeSupabase(page);
  await installFakeEngine(page, []);
  const leaf = (() => {
    let id = italianTree.nodes.root.children[0];
    while (italianTree.nodes[id].children.length > 0) id = italianTree.nodes[id].children[0];
    return id;
  })();
  await open(page, `?engine=${FAKE_ENGINE_URL}#/learn/italian?node=${leaf}`, 'end-of-line');
  await expect(page).toHaveTitle('Italian Game · Explore · chesster');
  await page.getByTestId('mode-practice').click();
  await expect(page).toHaveTitle('Italian Game · Practice · chesster');
  await page.getByTestId('mode-explore').click();
  await expect(page).toHaveTitle('Italian Game · Explore · chesster');

  await page.getByTestId('play-on').click();
  await expect(page.getByTestId('game-resign')).toBeVisible();
  await expect(page).toHaveTitle('Italian Game · Bot game · chesster');
  await page.getByTestId('game-exit').click();
  await expect(page.getByTestId('game-resign')).toHaveCount(0);
  await expect(page).toHaveTitle('Italian Game · Explore · chesster');
});
