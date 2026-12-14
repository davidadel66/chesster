import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { PerspectiveCamera, Vector3 } from 'three';
import { OPENINGS } from '../src/openings';
import type { OpeningId } from '../src/openings';
import { CAMERA, CARD_SIZE, cameraPosition, cardWorldPos, stageFov } from '../src/gallery/stage/layout';
import type { OpeningsStatsFile } from '../src/tree/stats';

// ui-ux ticket 07 (plan 2.4, 6.4): the gallery on a phone (stage over the stats, the page scrolls), at 1100×800
// (five reply cards and the CTA in view) and card-less stats at 1440 (a hairline cross, readiness as a line, the
// CTA the one filled button).

const STATS = JSON.parse(
  readFileSync(new URL('../src/data/openings.stats.json', import.meta.url), 'utf8'),
) as OpeningsStatsFile;
const branchesOf = (id: OpeningId) => STATS.openings[id]?.all.branches.length ?? 0;

const ROUTES = [
  { route: '/#/openings', side: 'white' },
  { route: '/#/openings/black', side: 'black' },
] as const;

const stageEl = (page: Page) => page.getByTestId('gallery-stage');

/** Opens a gallery route; the lazy chunk and SwiftShader's first frame can take a while on a cold server. */
async function open(page: Page, route: string): Promise<void> {
  await page.goto(route);
  await expect(stageEl(page)).toBeVisible({ timeout: 30_000 });
}

/** Waits until the current opening's stage has played (real clock). */
async function stageDone(page: Page): Promise<void> {
  await expect(stageEl(page)).toHaveAttribute('data-phase', 'done', { timeout: 20_000 });
}

// tsconfig.tools.json has no DOM lib: page callbacks reach the browser through these structural types.
interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}
interface El {
  getBoundingClientRect(): Box;
  scrollWidth: number;
  clientWidth: number;
}
interface Win {
  innerWidth: number;
  scrollY: number;
  document: { documentElement: { scrollWidth: number } };
  getComputedStyle(el: El): Record<string, string>;
}

test.describe('phone, 390×844 with touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  for (const { route, side } of ROUTES) {
    test(`${side}: no sideways scroll; the title whole; one value per stat cell; the CTA reachable; no cursor hint`, async ({ page }) => {
      await open(page, route);

      const overflow = await page.evaluate(() => {
        const w = globalThis as unknown as Win;
        return { scroll: w.document.documentElement.scrollWidth, inner: w.innerWidth };
      });
      expect(overflow.scroll, 'no sideways scroll').toBeLessThanOrEqual(overflow.inner);

      // The stage on top, full width; the stats under it.
      const stage = (await stageEl(page).boundingBox())!;
      const stats = (await page.locator('.g-stats').boundingBox())!;
      expect(stage.width, 'the stage is full width').toBeGreaterThanOrEqual(388);
      expect(stats.y, 'the stats are under the stage').toBeGreaterThanOrEqual(stage.y + stage.height - 1);

      const title = page.getByTestId('gallery-title');
      const t = await title.evaluate((el) => {
        const e = el as unknown as El;
        const r = e.getBoundingClientRect();
        return { left: r.left, right: r.right, scroll: e.scrollWidth, client: e.clientWidth };
      });
      expect(t.left, 'the title starts on screen').toBeGreaterThanOrEqual(0);
      expect(t.right, 'the title ends on screen').toBeLessThanOrEqual(390);
      expect(t.scroll, 'the title is not cut').toBeLessThanOrEqual(t.client);

      // Each value on one line, two cells a row, captions in at most two lines.
      const cells = await page.locator('.g-cell').evaluateAll((els) =>
        els.map((el) => {
          const value = el.querySelector('.g-value') as unknown as El;
          const caption = el.querySelector('.g-caption') as unknown as El;
          const w = globalThis as unknown as Win;
          const lh = (e: El) => parseFloat(w.getComputedStyle(e).lineHeight) || parseFloat(w.getComputedStyle(e).fontSize) * 1.2;
          return {
            width: (el as unknown as El).getBoundingClientRect().width,
            valueLines: value.getBoundingClientRect().height / lh(value),
            captionLines: caption.getBoundingClientRect().height / lh(caption),
          };
        }),
      );
      expect(cells).toHaveLength(4);
      for (const [i, c] of cells.entries()) {
        expect(c.width, `cell ${i} has room`).toBeGreaterThanOrEqual(140);
        expect(c.valueLines, `cell ${i}: its value is one line`).toBeLessThan(1.5);
        expect(c.captionLines, `cell ${i}: its caption is at most two lines`).toBeLessThan(2.5);
      }
      const blurb = (await page.locator('.g-blurb').boundingBox())!;
      expect(blurb.width, 'the blurb has the column').toBeGreaterThanOrEqual(300);

      // The CTA by scrolling the page.
      const cta = page.getByTestId('gallery-cta');
      await cta.scrollIntoViewIfNeeded();
      await expect(cta).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => (globalThis as unknown as Win).scrollY), 'the page itself scrolled').toBeGreaterThan(0);

      // No "move your cursor" on a touch screen.
      await expect(page.locator('.g-overlay-hint')).toBeHidden();
    });
  }

  test('the toggle, the dots and the arrows sit in the header, on screen; → and a dot still step', async ({ page }) => {
    await open(page, '/#/openings');
    for (const id of ['gallery-side', 'gallery-prev', 'gallery-next']) await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 });
    const dots = page.getByTestId('gallery-dot');
    for (const dot of await dots.all()) await expect(dot).toBeInViewport({ ratio: 1 });
    await page.getByTestId('gallery-next').tap();
    await expect(page.getByTestId('gallery')).toHaveAttribute('data-index', '1');
    await dots.nth(3).tap();
    await expect(page.getByTestId('gallery')).toHaveAttribute('data-index', '3');
  });
});

test.describe('narrow window with a mouse, 390×844', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the wheel scrolls the page instead of stepping openings', async ({ page }) => {
    await open(page, '/#/openings');
    await page.mouse.move(195, 600);
    await page.mouse.wheel(0, 400);
    await expect.poll(() => page.evaluate(() => (globalThis as unknown as Win).scrollY)).toBeGreaterThan(0);
    await expect(page.getByTestId('gallery'), 'still the first opening').toHaveAttribute('data-index', '0');
  });
});

test.describe('1100×800', () => {
  test.use({ viewport: { width: 1100, height: 800 } });

  for (const { route, side } of ROUTES) {
    test(`${side}: with five replies, the fifth card and the CTA are in view once the stage is done`, async ({ page }) => {
      const list = OPENINGS.filter((o) => o.learner === side && STATS.openings[o.id]);
      const index = list.findIndex((o) => branchesOf(o.id) === 5);
      expect(index, `${side} has an opening with five replies`).toBeGreaterThanOrEqual(0);

      await open(page, route);
      await page.getByTestId('gallery-dot').nth(index).click();
      await expect(stageEl(page)).toHaveAttribute('data-opening-id', list[index].id);
      await stageDone(page);

      // The canvas the stage draws into, and where its still camera puts the fifth card (as the stage poses it).
      const canvas = (await page.locator('.g-canvas').boundingBox())!;
      const camera = new PerspectiveCamera(stageFov(canvas.width / canvas.height), canvas.width / canvas.height, 0.1, 200);
      const at = cameraPosition(CAMERA.azimuth, CAMERA.height);
      camera.position.set(at.x, at.y, at.z);
      camera.lookAt(CAMERA.target.x, CAMERA.target.y, CAMERA.target.z);
      camera.updateMatrixWorld();
      const right = new Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      const up = new Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
      const fifth = cardWorldPos(4, 5);
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const p = new Vector3(fifth.x, fifth.y, fifth.z)
            .addScaledVector(right, (sx * CARD_SIZE.width) / 2)
            .addScaledVector(up, (sy * CARD_SIZE.height) / 2)
            .project(camera);
          const x = ((p.x + 1) / 2) * canvas.width;
          const y = ((1 - p.y) / 2) * canvas.height;
          expect(x, 'the fifth card is inside the canvas across').toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThanOrEqual(canvas.width);
          expect(y, 'the fifth card is inside the canvas down').toBeGreaterThanOrEqual(0);
          expect(y).toBeLessThanOrEqual(canvas.height);
        }
      }
      expect(canvas.x + canvas.width, 'the canvas is on screen').toBeLessThanOrEqual(1100);
      expect(canvas.y + canvas.height).toBeLessThanOrEqual(800);

      await expect(page.getByTestId('gallery-cta'), 'the CTA without scrolling').toBeInViewport({ ratio: 1 });
      await page.screenshot({ path: `test-results/gallery-1100-${side}.png` });
    });
  }
});

test.describe('1440×900: card-less stats', () => {
  test('the stat cells and the readiness have no box; the CTA is the one filled button; the arrows are bare', async ({ page }) => {
    await open(page, '/#/openings');
    const boxless = (selector: string) =>
      page.locator(selector).evaluateAll((els) => {
        const w = globalThis as unknown as Win;
        return els.map((el) => {
          const cs = w.getComputedStyle(el as unknown as El);
          return {
            border: ['Top', 'Right', 'Bottom', 'Left'].map((s) => cs[`border${s}Width`]).join(' '),
            background: cs.backgroundColor,
            shadow: cs.boxShadow,
          };
        });
      });
    const none = { border: '0px 0px 0px 0px', background: 'rgba(0, 0, 0, 0)', shadow: 'none' };
    const cells = await boxless('.g-cell');
    expect(cells).toHaveLength(4);
    for (const c of cells) expect(c).toEqual(none);
    expect(await boxless('.g-mastery')).toEqual([none]);
    expect(await boxless('.g-nav button')).toEqual([none, none]);

    // Readiness: one line, no caption.
    await expect(page.getByTestId('gallery-mastery')).toHaveText('Not started');
    await expect(page.locator('.g-mastery-caption')).toHaveCount(0);
    await expect(page.getByText('You haven’t practised it')).toHaveCount(0);

    // The CTA's fill is the accent, and no other action in the gallery wears it (the current dot is a 6px pager
    // mark, not an action).
    const cta = page.getByTestId('gallery-cta');
    const fill = await cta.evaluate((el) => (globalThis as unknown as Win).getComputedStyle(el as unknown as El).backgroundColor);
    expect(fill).not.toBe('rgba(0, 0, 0, 0)');
    const filled = await page
      .getByTestId('gallery')
      .locator('a, button:not(.g-dot)')
      .evaluateAll(
        (els, accent) =>
          els.filter((el) => (globalThis as unknown as Win).getComputedStyle(el as unknown as El).backgroundColor === accent)
            .length,
        fill,
      );
    expect(filled, 'one filled button').toBe(1);
  });

  test('a practised opening reads "Ready N" on one line with its bar under it', async ({ page }) => {
    const now = Date.now();
    await page.addInitScript((t) => {
      const key = 'chess-tree:progress';
      const record = {
        version: 1,
        goal: 20,
        moves: { 'italian:x': { state: 'learning', clean: 1, due: new Date(t).toISOString().slice(0, 10), last: t } },
        days: {},
        openingIndex: { italian: { moves: ['italian:x'], punishes: [] } },
      };
      (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem(key, JSON.stringify(record));
    }, now);
    await open(page, '/#/openings');
    const value = page.getByTestId('gallery-mastery');
    await expect(value).toHaveText(/^Ready \d+$/);
    const text = (await value.boundingBox())!;
    const bar = (await page.locator('.g-mastery-bar').boundingBox())!;
    expect(bar.y, 'the bar under the line').toBeGreaterThanOrEqual(text.y + text.height);
    expect(text.height, 'one line').toBeLessThan(30);
  });
});
