import { test, expect } from '@playwright/test';
import { installFakeSupabase } from './fakes/account';

// ui-ux 3.7: `#/credits` names whose pieces (with ui-ux 26's two sets), fonts, engine, sounds and data the app uses, one short row each
// (name, what it is for, its licence, a link), reached from the landing's footer. The game screen keeps its own
// licence line (gamification story 30; e2e/app.spec.ts covers it).

/** Each row: its name, its licence and where its name links (none for the sounds made in the app). */
const ROWS: { group: string; name: string; licence: string; href: string | null }[] = [
  { group: 'Pieces', name: 'cburnett', licence: 'BSD, GPL-2.0+, GFDL-1.2+ or CC BY-SA 3.0', href: 'https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces' },
  { group: 'Pieces', name: 'chessnut', licence: 'Apache 2.0', href: 'https://github.com/LexLuengas/chessnut-pieces' },
  { group: 'Pieces', name: 'celtic', licence: 'MIT', href: 'https://github.com/maurimo/chess-art' },
  { group: 'Fonts', name: 'Inter', licence: 'SIL OFL 1.1', href: 'https://fontsource.org/fonts/inter' },
  { group: 'Fonts', name: 'Instrument Serif', licence: 'SIL OFL 1.1', href: 'https://fontsource.org/fonts/instrument-serif' },
  { group: 'Engine', name: 'Stockfish 19', licence: 'GPL-3.0', href: 'https://github.com/nmrugg/stockfish.js/tree/v19.0.0' },
  { group: 'Sounds', name: 'Board sounds', licence: 'No recordings', href: null },
  { group: 'Opening data', name: 'Lichess opening explorer', licence: 'CC0', href: 'https://database.lichess.org/' },
  { group: 'Opening data', name: 'Opening names', licence: 'CC0', href: 'https://github.com/lichess-org/chess-openings' },
  { group: 'Opening data', name: 'Lichess masters database', licence: 'Lichess terms of service', href: 'https://lichess.org/api#tag/Opening-Explorer' },
  { group: 'Libraries', name: 'React', licence: 'MIT', href: 'https://react.dev' },
  { group: 'Libraries', name: 'chess.js', licence: 'BSD-2-Clause', href: 'https://github.com/jhlywa/chess.js' },
  { group: 'Libraries', name: 'react-chessboard', licence: 'MIT', href: 'https://github.com/Clariity/react-chessboard' },
  { group: 'Libraries', name: 'React Flow', licence: 'MIT', href: 'https://reactflow.dev' },
  { group: 'Libraries', name: 'three.js', licence: 'MIT', href: 'https://threejs.org' },
  { group: 'Libraries', name: 'Supabase JS', licence: 'MIT', href: 'https://github.com/supabase/supabase-js' },
  { group: 'Libraries', name: 'Workbox', licence: 'MIT', href: 'https://github.com/GoogleChrome/workbox' },
];

test('credits: #/credits lists the pieces, fonts, engine, sounds, opening data and libraries, each row with its licence and link; the engine links its source and its licence text; the tab reads "Credits · chesster"', async ({ page }) => {
  await installFakeSupabase(page);
  await page.goto('/#/credits');
  const credits = page.getByTestId('credits-page');
  await expect(credits.getByRole('heading', { level: 1 })).toHaveText('Credits');
  await expect(page).toHaveTitle('Credits · chesster');
  // The header as on any page outside a section: no link marked current.
  await expect(page.locator('.app-header [aria-current="page"]')).toHaveCount(0);

  await expect(credits.getByTestId('credits-group').locator('h2')).toHaveText([...new Set(ROWS.map((r) => r.group))]);
  const rows = credits.getByTestId('credits-row');
  await expect(rows).toHaveCount(ROWS.length);
  for (const [i, row] of ROWS.entries()) {
    const at = rows.nth(i);
    await expect(at.getByTestId('credits-name'), `row ${i}`).toHaveText(row.name);
    await expect(at.getByTestId('credits-licence'), row.name).toHaveText(row.licence);
    await expect(at.getByTestId('credits-use'), `${row.name} says what it is for`).not.toBeEmpty();
    if (row.href === null) {
      await expect(at.getByTestId('credits-name').locator('a'), `${row.name} has no link`).toHaveCount(0);
    } else {
      const link = at.getByRole('link', { name: row.name, exact: true });
      await expect(link).toHaveAttribute('href', row.href);
      await expect(link, 'opens in a new tab').toHaveAttribute('target', '_blank');
    }
  }
  // The pieces credit their authors; the two sets from lila (ui-ux 26) link their licences in their authors'
  // repositories; the engine's licence links the Copying.txt served beside it.
  await expect(rows.nth(0)).toContainText('Colin M.L. Burnett');
  await expect(rows.nth(1)).toContainText('Alexis Luengas');
  await expect(rows.nth(1).getByRole('link', { name: 'Apache 2.0', exact: true })).toHaveAttribute('href', 'https://github.com/LexLuengas/chessnut-pieces/blob/master/LICENSE.txt');
  await expect(rows.nth(2)).toContainText('Maurizio Monge');
  await expect(rows.nth(2).getByRole('link', { name: 'MIT', exact: true })).toHaveAttribute('href', 'https://github.com/maurimo/chess-art/blob/main/LICENSE');
  await expect(rows.nth(5).getByRole('link', { name: 'GPL-3.0', exact: true })).toHaveAttribute('href', '/engine/Copying.txt');
  // The master games (ui-ux 25) are used under Lichess's terms, which the licence links.
  await expect(rows.nth(9).getByRole('link', { name: 'Lichess terms of service', exact: true })).toHaveAttribute('href', 'https://lichess.org/terms-of-service');
});

test("credits: the landing's footer links to it beside Openings", async ({ page }) => {
  await installFakeSupabase(page);
  await page.goto('/#/');
  await page.mouse.wheel(0, 20_000);
  const footer = page.locator('.landing-footer');
  await expect(footer.locator('.footer-links a')).toHaveText(['Openings', 'Credits'], { timeout: 15_000 });
  await footer.getByRole('link', { name: 'Credits', exact: true }).click();
  await expect(page).toHaveURL(/#\/credits$/);
  await expect(page.getByTestId('credits-page')).toBeVisible();
  await expect(page).toHaveTitle('Credits · chesster');
});

test('credits at 390 × 844: one column with no sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installFakeSupabase(page);
  await page.goto('/#/credits');
  await expect(page.getByTestId('credits-row')).toHaveCount(ROWS.length);
  const scrollWidth = await page.evaluate(() => (globalThis as unknown as { document: { documentElement: { scrollWidth: number } } }).document.documentElement.scrollWidth);
  expect(scrollWidth, 'no sideways scroll').toBeLessThanOrEqual(390);
});
