import type { Page } from '@playwright/test';

// What the app keeps in localStorage, seeded before it first loads (an init script runs before the page's own).

export const PROGRESS_KEY = 'chess-tree:progress';
export const PREFS_KEY = 'chess-tree:prefs';

/** The page's localStorage, typed as far as the seeds need (the tools' tsconfig has no DOM library). */
interface Storage {
  localStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void };
}

/**
 * Stores `record` as the progress record before the app first loads; a reload keeps what the app saved since (the
 * seed is written only while the key is empty).
 */
export async function storeProgress(page: Page, record: unknown): Promise<void> {
  await page.addInitScript(
    ({ key, value }) => {
      const g = globalThis as unknown as Storage;
      if (g.localStorage.getItem(key) === null) g.localStorage.setItem(key, value);
    },
    { key: PROGRESS_KEY, value: JSON.stringify(record) },
  );
}

/**
 * Stores the device's settings before every load, the way the settings gear saves them: the app reads them at
 * startup (CLAUDE.md "Settings in e2e": a preset is picked this way, never by setting `<html data-board>`).
 */
export async function storePrefs(page: Page, prefs: unknown): Promise<void> {
  await page.addInitScript(({ key, value }) => (globalThis as unknown as Storage).localStorage.setItem(key, value), { key: PREFS_KEY, value: JSON.stringify(prefs) });
}
