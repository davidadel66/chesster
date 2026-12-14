import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { materialDiff } from '../src/tree/material';
import { oneTree } from '../src/tree/types';
import type { OpeningTree } from '../src/tree/types';
import { SCREENS } from './screens';

// ui-ux ticket 22 (ADR 0018): the app follows a dark system setting, with no toggle. Under `colorScheme: 'dark'`
// every screen is on the dark page and passes axe; the sides still read (Black's king and pieces carry a light
// edge, the eval bar's black half is a shape of its own), the boards are the dark wood, the reply arrows are light.
// Under `colorScheme: 'light'` the colours this ticket touched compute as they did before it.

const screen = (name: string) => SCREENS.find((s) => s.name === name)!;
const WAIT = { timeout: 15_000 };

// e2e is typechecked without the DOM lib: page-side probes see the browser through these shapes.
interface Probe {
  document: {
    documentElement: unknown;
    body: { appendChild(e: unknown): void; removeChild(e: unknown): void };
    createElement(t: string): { style: { color: string } };
  };
  getComputedStyle(e: unknown): {
    getPropertyValue(p: string): string;
    color: string;
    backgroundColor: string;
    backgroundImage: string;
    filter: string;
  };
}

/** A colour token as the browser computes a colour (`rgb(…)` / `rgba(…)`). */
const tokenColour = (page: Page, token: string) =>
  page.evaluate((t) => {
    const g = globalThis as unknown as Probe;
    const probe = g.document.createElement('span');
    probe.style.color = g.getComputedStyle(g.document.documentElement).getPropertyValue(t).trim();
    g.document.body.appendChild(probe);
    const colour = g.getComputedStyle(probe).color;
    g.document.body.removeChild(probe);
    return colour;
  }, token);

const css = (loc: Locator, prop: 'backgroundColor' | 'backgroundImage' | 'color' | 'filter') =>
  loc.evaluate((el, p) => (globalThis as unknown as Probe).getComputedStyle(el)[p], prop);
const bodyBackground = (page: Page) => css(page.locator('body'), 'backgroundColor');

/** [r, g, b] of a computed `rgb()` / `rgba()` colour. */
function rgb(colour: string): [number, number, number] {
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(colour);
  if (!m) throw new Error(`not an rgb colour: ${colour}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** WCAG relative luminance and contrast ratio of two computed colours. */
const luminance = (c: string) => {
  const [r, g, b] = rgb(c).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** The edge round one of Black's pictures: the colour of the first `drop-shadow(…)` in its computed filter. */
async function edgeColour(picture: Locator): Promise<string> {
  const filter = await css(picture.locator('svg'), 'filter');
  const m = /drop-shadow\((rgba?\([^)]*\))/.exec(filter);
  if (!m) throw new Error(`no drop-shadow edge: ${filter}`);
  return m[1];
}

/** A node of the Italian's tree where White has taken more than Black (so White's material row shows Black pieces). */
function nodeWhiteAhead(): string {
  const tree = JSON.parse(readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree;
  const node = Object.values(oneTree(tree).nodes).find((n) => materialDiff(n.fen).white.length > 0);
  if (!node) throw new Error('no Italian node with White ahead in captures');
  return node.id;
}

const LIGHT_INK = 'rgb(28, 25, 23)'; // --text #1c1917
const WOOD = { light: 'rgb(240, 217, 181)', dark: 'rgb(181, 136, 99)' };

test.describe('dark system', () => {
  test.use({ colorScheme: 'dark', reducedMotion: 'reduce' });

  for (const s of SCREENS) {
    test(`${s.name}: on the dark page, with no serious or critical axe violation`, async ({ page }) => {
      test.setTimeout(90_000);
      await s.open(page);
      const bg = await bodyBackground(page);
      expect(bg, 'the page is --bg').toBe(await tokenColour(page, '--bg'));
      expect(luminance(bg), 'and --bg is dark').toBeLessThan(0.02);
      const results = await new AxeBuilder({ page }).analyze();
      const serious = results.violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map((v) => `${v.impact} ${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} (${(n.failureSummary ?? '').replace(/\s+/g, ' ').slice(0, 160)})`).slice(0, 4).join(' | ')}`);
      expect(serious).toEqual([]);
    });
  }

  test("My Games' game dialog: no serious or critical axe violation", async ({ page }) => {
    test.setTimeout(90_000);
    await screen('games').open(page);
    await page.getByTestId('book-habit-show').click();
    const dialog = page.getByTestId('game-dialog');
    await expect(dialog).toBeVisible();
    const results = await new AxeBuilder({ page }).include('[data-testid="game-dialog"]').analyze();
    expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`)).toEqual([]);
  });

  test('the "as Black" king and the Black pieces White has taken carry a light edge at least 3:1 on the page', async ({ page }) => {
    await page.goto('/#/learn/sicilian');
    const mark = page.getByTestId('side-chip').locator('.side-mark[data-side="black"]');
    await expect(mark).toBeVisible(WAIT);
    const page1 = await bodyBackground(page);
    expect(contrast(await edgeColour(mark), page1), 'the side mark').toBeGreaterThanOrEqual(3);

    await page.goto('about:blank');
    await page.goto(`/#/learn/italian?node=${nodeWhiteAhead()}`);
    const taken = page.getByTestId('material-white').locator('.material-icon[data-side="black"]').first();
    await expect(taken).toBeVisible(WAIT);
    expect(contrast(await edgeColour(taken), await bodyBackground(page)), 'a taken Black piece').toBeGreaterThanOrEqual(3);
  });

  test("the eval bar's black half is not the page", async ({ page }) => {
    await screen('explore').open(page);
    const bar = page.getByTestId('eval-bar').first();
    await expect(bar).toBeVisible();
    expect(await css(bar, 'backgroundColor')).not.toBe(await bodyBackground(page));
  });

  test("Practice's board is the dark wood: its squares are the dark tokens, not the light wood", async ({ page }) => {
    await screen('practice').open(page);
    const square = (sq: string) => css(page.locator('.practice-board').locator(`[data-square="${sq}"]`), 'backgroundColor');
    const drawn = { light: await square('h1'), dark: await square('a1') };
    expect(drawn).toEqual({ light: await tokenColour(page, '--square-light'), dark: await tokenColour(page, '--square-dark') });
    expect(drawn.light).not.toBe(WOOD.light);
    expect(drawn.dark).not.toBe(WOOD.dark);
  });

  test("the settings' Green swatch is the dark green board that picking it gives", async ({ page }) => {
    await screen('practice').open(page);
    await page.getByTestId('settings-gear').click();
    const green = page.getByTestId('settings-pop').getByRole('button', { name: 'Green', exact: true });
    const halves = [...(await css(green, 'backgroundImage')).matchAll(/rgba?\([^)]*\)/g)].map((m) => m[0]);
    await green.click();
    const square = (sq: string) => css(page.locator('.practice-board').locator(`[data-square="${sq}"]`), 'backgroundColor');
    expect(halves).toEqual([await square('h1'), await square('a1')]);
    expect(halves).not.toEqual(['rgb(235, 236, 208)', 'rgb(119, 149, 86)']); // the light green
  });

  test("Explore's reply arrows are not the light theme's ink: they are the dark --text", async ({ page }) => {
    await screen('explore').open(page);
    const strokes = await page.locator('path[marker-end*="-arrowhead-"]').evaluateAll((els) =>
      els.map((el) => (globalThis as unknown as Probe).getComputedStyle(el).getPropertyValue('stroke')),
    );
    expect(strokes.length, 'the root has replies').toBeGreaterThan(1);
    const ink = rgb(await tokenColour(page, '--text'));
    for (const stroke of strokes) {
      expect(rgb(stroke), stroke).not.toEqual(rgb(LIGHT_INK));
      expect(rgb(stroke), stroke).toEqual(ink);
    }
  });
});

test.describe('light system', () => {
  test.use({ colorScheme: 'light', reducedMotion: 'reduce' });

  test('the colours this ticket touched compute as before: page, ink, the sides, the board, the arrows, no edge', async ({ page }) => {
    await screen('explore').open(page);
    expect(await bodyBackground(page)).toBe('rgb(250, 248, 245)'); // --bg #faf8f5
    expect(await css(page.locator('body'), 'color')).toBe(LIGHT_INK);
    const bar = page.getByTestId('eval-bar').first();
    expect(await css(bar, 'backgroundColor'), "the eval bar's black half").toBe(LIGHT_INK); // --piece-black #1c1917
    expect(await css(bar.locator('.eval-bar-white'), 'backgroundColor'), 'its white half').toBe('rgb(255, 255, 255)');
    const board = page.locator('.board-wrapper').first();
    expect({ light: await css(board.locator('[data-square="h1"]'), 'backgroundColor'), dark: await css(board.locator('[data-square="a1"]'), 'backgroundColor') }).toEqual(WOOD);
    const strokes = await page.locator('path[marker-end*="-arrowhead-"]').evaluateAll((els) =>
      els.map((el) => (globalThis as unknown as Probe).getComputedStyle(el).getPropertyValue('stroke')),
    );
    expect(strokes.length).toBeGreaterThan(1);
    for (const stroke of strokes) expect(rgb(stroke)).toEqual(rgb(LIGHT_INK));

    await page.goto('about:blank');
    await page.goto('/#/learn/sicilian');
    const mark = page.getByTestId('side-chip').locator('.side-mark[data-side="black"]');
    await expect(mark).toBeVisible(WAIT);
    expect(await css(mark.locator('svg'), 'filter'), 'no edge in light').toBe('none');
  });
});
