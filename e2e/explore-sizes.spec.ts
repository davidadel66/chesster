import { test, expect } from '@playwright/test';

// ui-ux ticket 05 (plan 2.1, 2.2, 6.3): Explore holds at laptop, tablet and phone sizes, card-less, and tells a
// failed opening load ("Couldn't load this opening.", Retry) from a page that broke while drawing.

// ---------------------------------------------------------------------------------------------
// Errors: a chunk that never arrives is a load error; a chunk that arrives but breaks the page is a render error.
// ---------------------------------------------------------------------------------------------

test('a broken tree chunk shows the render fallback (Reload, a link home); a missing one shows "Couldn\'t load this opening."', async ({ page }) => {
  // In dev, Vite serves the JSON as a module: this one loads, but holds no tree, so the study app throws drawing it.
  await page.route(/london\.tree\.json/, (route) =>
    route.fulfill({ contentType: 'text/javascript', body: 'export default { "openingId": "london", "bands": [] }' }),
  );
  await page.goto('/#/learn/london');
  const fallback = page.getByTestId('render-error');
  await expect(fallback).toBeVisible();
  await expect(fallback).toContainText('Something went wrong on this page.');
  await expect(fallback.getByRole('button', { name: 'Reload' })).toBeVisible();
  await expect(fallback.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '#/');
  await expect(page.getByTestId('load-error')).toHaveCount(0);

  await page.goto('about:blank');
  await page.route(/scotch\.tree\.json/, (route) => route.fulfill({ status: 404, body: 'Not found' }));
  await page.goto('/#/learn/scotch');
  await expect(page.getByTestId('load-error')).toBeVisible();
  await expect(page.getByTestId('load-error')).toContainText("Couldn't load this opening.");
  await expect(page.getByTestId('render-error')).toHaveCount(0);
});
