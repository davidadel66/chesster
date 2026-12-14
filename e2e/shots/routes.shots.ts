import { test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { SCREENS, movingPictures } from '../screens';

// `npm run shots` (playwright.shots.config.ts): each screen of e2e/screens.ts at 1440×900, 1366×650, 1100×800 and
// 390×844, into shots/<label>/<screen>-<w>x<h>.png. Reduced motion (no replays, no reveals), fonts loaded, and the
// two moving pictures masked (the gallery's WebGL stage, the landing's hero loop) so reruns compare. Each size is
// its own test with a fresh browser context, as the visual baselines are: a screen that plays a line writes the
// progress record, and a later size on the same page would open on what the earlier one saved.

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1366, height: 650 },
  { width: 1100, height: 800 },
  { width: 390, height: 844 },
];
const DIR = process.env.SHOTS_DIR ?? 'shots/local';

async function settle(page: Page): Promise<void> {
  await page.evaluate(() => (globalThis as unknown as { document: { fonts: { ready: Promise<unknown> } } }).document.fonts.ready);
  await page.waitForTimeout(300);
}

for (const screen of SCREENS) {
  for (const size of SIZES) {
    test(`${screen.name} at ${size.width}×${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      await screen.open(page);
      await settle(page);
      await page.screenshot({
        path: `${DIR}/${screen.name}-${size.width}x${size.height}.png`,
        fullPage: screen.fullPage ?? false,
        mask: movingPictures(page),
      });
    });
  }
}
