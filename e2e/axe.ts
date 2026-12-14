import AxeBuilder from '@axe-core/playwright';
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

// The suite's one accessibility bar (ui-ux ticket 01): axe finds no serious or critical violation. An exclusion is
// only for a third-party element, scoped by selector, with why.

/**
 * Runs axe on the page, or only inside `include` (a selector), and fails on any serious or critical violation,
 * each listed with its rule, its first few elements and why they fail; `label` names the check in the message.
 */
export async function expectNoSeriousAxe(page: Page, { include, label }: { include?: string; label?: string } = {}): Promise<void> {
  const builder = new AxeBuilder({ page });
  if (include !== undefined) builder.include(include);
  const results = await builder.analyze();
  const serious = results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map(
      (v) =>
        `${v.impact} ${v.id}: ${v.help} — ${v.nodes
          .slice(0, 4)
          .map((n) => `${n.target.join(' ')} (${(n.failureSummary ?? '').replace(/\s+/g, ' ').slice(0, 160)})`)
          .join(' | ')}${v.nodes.length > 4 ? ` (+${v.nodes.length - 4})` : ''}`,
    );
  expect(serious, label).toEqual([]);
}
