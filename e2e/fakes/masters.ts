import type { Page } from '@playwright/test';
import type { MastersFile } from '../../src/tree/types';

/**
 * Serves `file` as an opening's masters chunk (the Italian's by default; Vite serves a JSON import as a module);
 * `served` resolves once it was.
 */
export async function serveMasters(page: Page, file: MastersFile, opening = 'italian'): Promise<{ served: Promise<void> }> {
  let served!: () => void;
  const done = new Promise<void>((resolve) => (served = resolve));
  await page.route(`**/src/data/${opening}.masters.json*`, async (route) => {
    await route.fulfill({ contentType: 'text/javascript', body: `export default ${JSON.stringify(file)}` });
    served();
  });
  return { served: done };
}
