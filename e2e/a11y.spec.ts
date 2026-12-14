import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';
import { SCREENS } from './screens';

// ui-ux ticket 01: axe on every route and state of e2e/screens.ts at 1440×900, failing on any serious or
// critical violation. An exclusion is only for a third-party element, scoped by selector, with why.

test.use({ reducedMotion: 'reduce' });

for (const screen of SCREENS) {
  test(`axe: ${screen.name} has no serious or critical violation`, async ({ page }) => {
    test.setTimeout(90_000);
    await screen.open(page);
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.impact} ${v.id}: ${v.help} — ${v.nodes.map((n) => `${n.target.join(' ')} (${(n.failureSummary ?? '').replace(/\s+/g, ' ').slice(0, 160)})`).slice(0, 4).join(' | ')}${v.nodes.length > 4 ? ` (+${v.nodes.length - 4})` : ''}`);
    expect(serious).toEqual([]);
  });
}
