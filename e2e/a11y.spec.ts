import { test } from '@playwright/test';
import { expectNoSeriousAxe } from './axe';
import { SCREENS } from './screens';

// ui-ux ticket 01: axe on every route and state of e2e/screens.ts at 1440×900, failing on any serious or
// critical violation (e2e/axe.ts). An exclusion is only for a third-party element, scoped by selector, with why.

test.use({ reducedMotion: 'reduce' });

for (const screen of SCREENS) {
  test(`axe: ${screen.name} has no serious or critical violation`, async ({ page }) => {
    test.setTimeout(90_000);
    await screen.open(page);
    await expectNoSeriousAxe(page);
  });
}
