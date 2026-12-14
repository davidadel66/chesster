import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { bandLine } from '../src/tree/format';
import { oneTree } from '../src/tree/types';
import type { OpeningTree } from '../src/tree/types';
import { installFakeSupabase } from './fakes/account';
import { heardSounds, installFakeAudio } from './fakes/audio';
import { SCRIPTED_BOT_URL, installScriptedBot, plainBot } from './fakes/engine';

// ui-ux ticket 14 (decisions #6): the settings gear in the study pages' header (Explore, Practice, the bot game)
// with Sound on/off and the board's colours, kept on this device under `chess-tree:prefs`, never in the progress
// record; M turns the sound on and off on the study pages; every board in the app takes the board's colours.

const WAIT = { timeout: 15_000 };
const PREFS_KEY = 'chess-tree:prefs';
const PROGRESS_KEY = 'chess-tree:progress';
const TREE = JSON.parse(readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree;
const BAND = oneTree(TREE);
/** The end of the Italian's first line: Explore offers Play on there. */
const LEAF = (() => {
  let id = BAND.nodes.root.children[0];
  while (BAND.nodes[id].children.length) id = BAND.nodes[id].children[0];
  return id;
})();

const status = (page: Page) => page.getByTestId('drill-status');
const header = (page: Page) => page.locator('header.app-header');
const gear = (page: Page) => header(page).getByRole('button', { name: 'Settings' });
const settings = (page: Page) => page.getByRole('dialog', { name: 'Settings' });
const soundSwitch = (page: Page) => settings(page).getByRole('switch', { name: 'Sound' });
const swatch = (page: Page, name: string) => settings(page).getByRole('button', { name, exact: true });

/** Practice on the Italian, seed 42; waits for the first "Your move". */
async function openPractice(page: Page): Promise<void> {
  await page.goto('/?seed=42#/learn/italian?mode=practice');
  await expect(status(page)).toHaveText('Your move', WAIT);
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

/** Plays your next move by clicks and waits for the reply. */
async function playYourMove(page: Page): Promise<void> {
  const moves = await movesPlayed(page);
  const uci = yourMoveAfter(moves);
  await page.locator(`[data-square="${uci.slice(0, 2)}"]`).click();
  await page.locator(`[data-square="${uci.slice(2, 4)}"]`).click();
  await expect.poll(async () => (await movesPlayed(page)).length, WAIT).toBeGreaterThanOrEqual(moves.length + 2);
  await expect(status(page)).toHaveText('Your move', WAIT);
}

const stored = (page: Page, key: string) =>
  page.evaluate((k) => (globalThis as unknown as { localStorage: { getItem(k: string): string | null } }).localStorage.getItem(k), key);

test('Practice: the gear opens Sound and Board; Sound off silences a move and stays off after a reload; M turns it back on', async ({ page }) => {
  await installFakeAudio(page);
  await installFakeSupabase(page);
  await openPractice(page);

  await expect(gear(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(gear(page)).toHaveAttribute('aria-haspopup', 'dialog');
  await gear(page).click();
  await expect(settings(page)).toBeVisible();
  await expect(gear(page)).toHaveAttribute('aria-expanded', 'true');
  // Two rows and no other text: Sound (a switch, focused on opening) and Board (four swatches, wood pressed).
  await expect(settings(page)).toHaveText(/^\s*Sound\s*Board\s*$/);
  await expect(soundSwitch(page)).toBeFocused();
  await expect(soundSwitch(page)).toHaveAttribute('aria-checked', 'true');
  for (const [name, pressed] of [['Wood', 'true'], ['Green', 'false'], ['Blue', 'false'], ['Grey', 'false']])
    await expect(swatch(page, name), name).toHaveAttribute('aria-pressed', pressed);

  await soundSwitch(page).click();
  await expect(soundSwitch(page)).toHaveAttribute('aria-checked', 'false');
  // Escape closes it and gives focus back to the gear.
  await page.keyboard.press('Escape');
  await expect(settings(page)).toBeHidden();
  await expect(gear(page)).toBeFocused();
  await expect(gear(page)).toHaveAttribute('aria-expanded', 'false');

  await playYourMove(page);
  await page.waitForTimeout(400);
  expect(await heardSounds(page), 'sound off: your move and the reply are silent').toEqual([]);
  expect(JSON.parse((await stored(page, PREFS_KEY)) ?? 'null')).toEqual({ sound: 'off', board: 'wood' });

  // A reload keeps it off; the switch shows it.
  await page.reload();
  await expect(status(page)).toHaveText('Your move', WAIT);
  await gear(page).click();
  await expect(soundSwitch(page)).toHaveAttribute('aria-checked', 'false');
  await page.keyboard.press('Escape');
  await expect(gear(page)).toBeFocused();

  // M turns it back on (also with the gear in focus: M means nothing to a button), and says so to a screen reader.
  await page.keyboard.press('m');
  await expect(page.getByTestId('sound-said')).toHaveText('Sound on');
  expect(JSON.parse((await stored(page, PREFS_KEY)) ?? 'null')).toEqual({ sound: 'on', board: 'wood' });
  await playYourMove(page);
  await expect.poll(async () => (await heardSounds(page)).map((s) => s.name)).toEqual(['move', 'move']);
  await gear(page).click();
  await expect(soundSwitch(page)).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  // M again: off.
  await page.keyboard.press('m');
  await expect(page.getByTestId('sound-said')).toHaveText('Sound off');
  expect(JSON.parse((await stored(page, PREFS_KEY)) ?? 'null')).toEqual({ sound: 'off', board: 'wood' });
});

/** Makes WebGL unavailable, so the gallery draws its 2D board (as in gallery.spec's G9). */
const NO_WEBGL = `(() => {
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    if (type === 'webgl2' || type === 'webgl' || type === 'experimental-webgl') return null;
    return orig.call(this, type, ...rest);
  };
})();`;

/** The green preset's squares as the browser computes them (App.css `--board-green-*`). */
const GREEN = { light: 'rgb(235, 236, 208)', dark: 'rgb(119, 149, 86)' };
const WOOD = { light: 'rgb(240, 217, 181)', dark: 'rgb(181, 136, 99)' };

/** A board's light and dark squares as drawn (h1 and a1 from White's side). */
const drawn = (page: Page, board: string) =>
  page.locator(board).first().evaluate((b) => {
    const el = b as unknown as { querySelector(s: string): unknown };
    const view = globalThis as unknown as { getComputedStyle(e: unknown): { backgroundColor: string } };
    return { light: view.getComputedStyle(el.querySelector('[data-square="h1"]')).backgroundColor, dark: view.getComputedStyle(el.querySelector('[data-square="a1"]')).backgroundColor };
  });

/** The colours of a grid of squares (a mini board's or the landing's animated board's cells), both kinds once. */
const cellColours = (page: Page, cells: string) =>
  page.locator(cells).evaluateAll((els) => {
    const view = globalThis as unknown as { getComputedStyle(e: unknown): { backgroundColor: string } };
    return [...new Set(els.map((e) => view.getComputedStyle(e).backgroundColor))].sort();
  });

test('Board: Green turns the Practice board green and stays after a reload; Explore’s mini boards, the landing’s board and the gallery’s follow it', async ({ page }) => {
  await installFakeSupabase(page);
  await openPractice(page);
  expect(await drawn(page, '.practice-board')).toEqual(WOOD);

  await gear(page).click();
  await swatch(page, 'Green').click();
  await expect(swatch(page, 'Green')).toHaveAttribute('aria-pressed', 'true');
  await expect(swatch(page, 'Wood')).toHaveAttribute('aria-pressed', 'false');
  expect(await drawn(page, '.practice-board')).toEqual(GREEN);
  // The popover stays open for another change; a click outside closes it.
  await expect(settings(page)).toBeVisible();
  await page.locator('.practice-board [data-square="d4"]').click();
  await expect(settings(page)).toBeHidden();
  expect(JSON.parse((await stored(page, PREFS_KEY)) ?? 'null')).toEqual({ sound: 'on', board: 'green' });

  await page.reload();
  await expect(status(page)).toHaveText('Your move', WAIT);
  expect(await drawn(page, '.practice-board')).toEqual(GREEN);
  await gear(page).click();
  await expect(swatch(page, 'Green')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');

  // Explore: its board and the tree's mini boards.
  await page.getByTestId('mode-explore').click();
  await expect(page.locator('.position-node .mini-board').first()).toBeVisible(WAIT);
  expect(await cellColours(page, '.position-node .mini-board >> nth=0 >> > *')).toEqual([GREEN.dark, GREEN.light].sort());
  expect(await drawn(page, '.board-wrapper')).toEqual(GREEN);

  // The landing's hero board.
  await page.goto('/#/');
  await expect(page.getByTestId('animated-board').first()).toBeVisible(WAIT);
  expect(await cellColours(page, '.hero-board .ab-squares > div')).toEqual([GREEN.dark, GREEN.light].sort());

  // The gallery: the colours the 3D stage reads when it starts, and its 2D board without WebGL.
  await page.goto('/#/openings');
  await expect(page.getByTestId('gallery-stage')).toBeVisible(WAIT);
  const tokens = await page.evaluate(() => {
    const view = globalThis as unknown as { getComputedStyle(e: unknown): { getPropertyValue(p: string): string }; document: { documentElement: unknown } };
    const style = view.getComputedStyle(view.document.documentElement);
    return [style.getPropertyValue('--square-light').trim(), style.getPropertyValue('--square-dark').trim()];
  });
  expect(tokens).toEqual(['#ebecd0', '#779556']);
  await page.addInitScript({ content: NO_WEBGL });
  await page.reload();
  await expect(page.getByTestId('gallery-stage')).toHaveAttribute('data-fallback', 'true', WAIT);
  expect(await cellColours(page, '[data-testid="gallery-stage"] .mini-board >> nth=0 >> > *')).toEqual([GREEN.dark, GREEN.light].sort());
});

test('the gear is on the study pages (Explore, Practice, the bot game) and on no other page', async ({ page }) => {
  test.setTimeout(120_000); // seven full loads, one of them the gallery's three.js stage under SwiftShader
  await installFakeSupabase(page);
  await installScriptedBot(page, plainBot());
  await page.goto(`/?engine=${SCRIPTED_BOT_URL}#/learn/italian?node=${LEAF}`);
  await expect(page.getByTestId('mode-explore')).toHaveAttribute('aria-pressed', 'true', WAIT);
  await expect(gear(page), 'Explore').toBeVisible();
  await page.getByTestId('play-on').click();
  await expect(page.getByTestId('game-turn')).toHaveText('Your move', WAIT);
  await expect(gear(page), 'the bot game').toBeVisible();
  // The bot game's board follows the preset too.
  await gear(page).click();
  await swatch(page, 'Blue').click();
  expect((await drawn(page, '.board-wrapper')).dark).toBe('rgb(140, 162, 173)');
  await page.keyboard.press('Escape');
  await page.getByTestId('mode-practice').click();
  await expect(status(page)).toHaveText('Your move', WAIT);
  await expect(gear(page), 'Practice').toBeVisible();

  for (const [hash, ready] of [
    ['#/', 'landing'],
    ['#/openings', 'gallery'],
    ['#/openings/black', 'gallery'],
    ['#/progress', 'progress-page'],
    ['#/games', 'games-page'],
    ['#/profile', 'profile-page'],
  ]) {
    await page.goto('about:blank');
    await page.goto(`/${hash}`);
    await expect(page.getByTestId(ready).first()).toBeVisible({ timeout: 30_000 });
    await expect(header(page)).toBeVisible();
    await expect(page.getByTestId('settings-gear'), hash).toHaveCount(0);
  }
});

test('with storage refusing every write, the gear still works for the session; nothing is saved', async ({ page }) => {
  await page.addInitScript(() => {
    const g = globalThis as unknown as { Storage: { prototype: { setItem(k: string, v: string): void } } };
    g.Storage.prototype.setItem = () => {
      throw new Error('QuotaExceededError');
    };
  });
  await installFakeAudio(page);
  await installFakeSupabase(page);
  await openPractice(page);
  await gear(page).click();
  await soundSwitch(page).click();
  await expect(soundSwitch(page)).toHaveAttribute('aria-checked', 'false');
  await swatch(page, 'Grey').click();
  await expect(swatch(page, 'Grey')).toHaveAttribute('aria-pressed', 'true');
  expect((await drawn(page, '.practice-board')).dark).toBe('rgb(163, 158, 149)');
  await page.keyboard.press('Escape');
  await playYourMove(page);
  await page.waitForTimeout(400);
  expect(await heardSounds(page), 'muted for the session').toEqual([]);
  await page.keyboard.press('m');
  await expect(page.getByTestId('sound-said')).toHaveText('Sound on');
  expect(await stored(page, PREFS_KEY)).toBeNull();
});

test('the progress record never holds the settings', async ({ page }) => {
  await installFakeSupabase(page);
  await openPractice(page);
  await playYourMove(page); // a review: the record is written
  await gear(page).click();
  await soundSwitch(page).click();
  await swatch(page, 'Green').click();
  await page.keyboard.press('Escape');
  await playYourMove(page);
  const record = (await stored(page, PROGRESS_KEY)) ?? '';
  expect(record, 'the record was written').toContain('"version":1');
  expect(record).not.toMatch(/"(sound|board|prefs)"/);
  expect(JSON.parse((await stored(page, PREFS_KEY)) ?? 'null')).toEqual({ sound: 'off', board: 'green' });
});

/**
 * The goal met on each of the last 120 days, today's celebrated (no toast): a "120-day streak" chip, the widest the
 * study header's end slot gets.
 */
async function longStreak(page: Page): Promise<void> {
  await page.addInitScript((key) => {
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const days: Record<string, { reviews: number; goal: number }> = {};
    for (let i = 0; i < 120; i++) days[iso(new Date(Date.now() - i * 86_400_000))] = { reviews: 20, goal: 20 };
    const today = iso(new Date());
    const g = globalThis as unknown as { localStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void } };
    if (g.localStorage.getItem(key) === null)
      g.localStorage.setItem(key, JSON.stringify({ version: 1, moves: {}, openingIndex: {}, days, goal: 20, celebrated: { goalDay: today, openings: [] } }));
  }, PROGRESS_KEY);
}

type Box = { x: number; y: number; width: number; height: number };
const overlaps = (a: Box, b: Box) =>
  Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 0.5 && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 0.5;

// The longest opening name (Scandinavian Defense, as Black) with a streak is the tightest the study header gets.
for (const size of [
  { width: 1440, height: 900 },
  { width: 1100, height: 800 },
  { width: 820, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`${size.width}px wide: the study header shows the gear beside the other controls, nothing overlaps or leaves the gutters, the page never scrolls sideways, and the popover stays on screen`, async ({ page }) => {
    test.setTimeout(90_000);
    await installFakeSupabase(page);
    await longStreak(page);
    await page.setViewportSize(size);
    for (const hash of ['#/learn/italian', '#/learn/italian?mode=practice', '#/learn/scandinavian', '#/learn/scandinavian?mode=practice']) {
      await page.goto('about:blank');
      await page.goto(`/${hash}`);
      await expect(page.getByTestId('mode-explore')).toBeVisible(WAIT);
      // Practice on a phone has its short header (ui-ux 19): the brand, the name, the icon toggle and the gear only.
      const compact = size.width <= 760 && hash.includes('practice');
      if (compact) await expect(header(page).getByTestId('streak-chip')).toHaveCount(0);
      else await expect(header(page).getByTestId('streak-chip')).toHaveText(/^1[12]\d-day streak$/);
      await page.evaluate(() => (globalThis as unknown as { document: { fonts: { ready: Promise<unknown> } } }).document.fonts.ready);
      await expect(gear(page), hash).toBeInViewport({ ratio: 1 });

      const items = header(page).locator(
        '[data-testid="brand-link"], .header-start > a.nav-link, .header-centre > *, .header-end > :not(.header-tools), .header-tools > *, .compact-centre > *, .compact-end > *',
      );
      const boxes: { name: string; box: Box }[] = [];
      for (const item of await items.all()) {
        const box = await item.boundingBox();
        if (box === null) continue;
        boxes.push({ name: (await item.getAttribute('data-testid')) ?? (await item.getAttribute('class')) ?? '?', box });
      }
      expect(boxes.map((b) => b.name), `${hash}: the gear is one of the header's items`).toContain('settings-gear');
      // On the mode toggle's row, never wrapped to a row of its own.
      const middle = (b: Box) => b.y + b.height / 2;
      const toggle = (await header(page).getByRole('group', { name: 'Mode' }).boundingBox())!;
      expect(Math.abs(middle((await gear(page).boundingBox())!) - middle(toggle)), `${hash}: the gear beside the mode toggle`).toBeLessThanOrEqual(1);
      const pad = await header(page).evaluate((h) => {
        const st = (globalThis as unknown as { getComputedStyle(e: unknown): { paddingLeft: string; paddingRight: string } }).getComputedStyle(h);
        return { left: parseFloat(st.paddingLeft), right: parseFloat(st.paddingRight) };
      });
      for (const { name, box } of boxes) {
        expect(box.x, `${hash}: ${name} left`).toBeGreaterThanOrEqual(pad.left - 0.5);
        expect(box.x + box.width, `${hash}: ${name} right`).toBeLessThanOrEqual(size.width - pad.right + 0.5);
      }
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) expect(overlaps(boxes[i].box, boxes[j].box), `${hash}: ${boxes[i].name} overlaps ${boxes[j].name}`).toBe(false);
      const sideways = await page.evaluate(() => {
        const d = (globalThis as unknown as { document: { documentElement: { scrollWidth: number; clientWidth: number } } }).document.documentElement;
        return d.scrollWidth - d.clientWidth;
      });
      expect(sideways, `${hash}: sideways scroll`).toBeLessThanOrEqual(0);

      await gear(page).click();
      await expect(settings(page)).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('Escape');
    }
  });
}
