import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { SCREENS, movingPictures } from './screens';

// ui-ux ticket 29: asserted visual baselines of the settled screens, once the UI/UX pass's look had settled (ui-ux
// decisions #9: none while it changed). Each screen of e2e/screens.ts named below, at 1440×900 and 390×844, in the
// light theme, against `e2e/visual.spec.ts-snapshots/<screen>-<w>x<h>-chromium-darwin.png`.
//
// The snapshots are per platform: they were made on macOS (Apple silicon, Playwright's Chromium with SwiftShader).
// After a change to the look, look at the diff in the HTML report, then rewrite them:
//   npx playwright test e2e/visual.spec.ts --update-snapshots
//
// What holds them still: reduced motion (no replays, reveals or slides; the landing's hero is still); one fixed
// moment (the page's clock is installed at NOW and paused before the shot, so a line's end doesn't move on to the
// next line and every date, "today" and due count reads the same any day), with UTC and en-US; the seeded record,
// the fake Supabase and the scripted engine of e2e/screens.ts; the fonts loaded; CSS animations finished; and masks
// over the two moving pictures (the gallery's WebGL stage, the landing's hero board). Every screen is also compared
// in the dark theme at 1440×900 (`<screen>-1440x900-dark-chromium-darwin.png`).

const NOW = Date.parse('2026-12-10T12:00:00Z');

const SIZES = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];

/** The screens with a baseline: every page of the app as a learner meets it. */
const NAMES = [
  'landing',
  'gallery-white',
  'gallery-black',
  'explore',
  'practice',
  'practice-end',
  'bot-game',
  'progress',
  'games',
  'profile-out',
  'profile',
  'credits',
  'start',
  'start-black',
];

test.use({ reducedMotion: 'reduce', colorScheme: 'light', timezoneId: 'UTC', locale: 'en-US' });

/**
 * Waits for the fonts and lets what is pending land (300 ms: the tree's fit, a last render), then stops the page's
 * clock a moment ahead of where it is: no timer fires while the shot is compared (a line's end would move on to the
 * next line after 2.2 s). The page's `Date.now()` can trail the clock by a few ms ("Cannot fast-forward to the
 * past"), so a refused pause reads the time again.
 */
async function hold(page: Page): Promise<void> {
  await page.evaluate(() => (globalThis as unknown as { document: { fonts: { ready: Promise<unknown> } } }).document.fonts.ready);
  await page.waitForTimeout(300);
  for (let tries = 0; ; tries++) {
    const at = await page.evaluate(() => Date.now());
    try {
      await page.clock.pauseAt(at + 100);
      return;
    } catch (e) {
      if (tries === 4 || !String(e).includes('past')) throw e;
    }
  }
}

/** Opens `name` at `size` on the fixed clock, holds it still and compares it with its baseline. */
async function compare(page: Page, name: string, size: { width: number; height: number }, file: string): Promise<void> {
  const screen = SCREENS.find((s) => s.name === name);
  if (!screen) throw new Error(`no screen called ${name}`);
  await page.setViewportSize(size);
  await page.clock.install({ time: NOW });
  await screen.open(page, { now: NOW });
  // The pointer off every control, so the last click's button (Play on, under the bot game's Lichess link) isn't hovered.
  await page.mouse.move(1, size.height - 1);
  await hold(page);
  await expect(page).toHaveScreenshot(file, {
    fullPage: screen.fullPage ?? false,
    animations: 'disabled',
    mask: movingPictures(page),
    // A whole-page shot is taken until two in a row match: under a loaded machine that outlasts expect's 5 s.
    timeout: 30_000,
    // They held pixel for pixel over runs; 0.1% leaves room for a stray anti-aliased edge, never a moved block.
    maxDiffPixelRatio: 0.001,
  });
}

for (const size of SIZES) {
  for (const name of NAMES) {
    test(`${name} at ${size.width}×${size.height}`, async ({ page }) => {
      test.setTimeout(120_000);
      await compare(page, name, size, `${name}-${size.width}x${size.height}.png`);
    });
  }
}

// The dark theme (ADR 0018), at 1440×900: the system says dark, so the app is.
test.describe('dark', () => {
  test.use({ colorScheme: 'dark' });
  for (const name of NAMES) {
    test(`${name} at 1440×900, dark`, async ({ page }) => {
      test.setTimeout(120_000);
      await compare(page, name, SIZES[0], `${name}-1440x900-dark.png`);
    });
  }
});
