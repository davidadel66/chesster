import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { DEFAULT_POSITION } from 'chess.js';
import { moveKey } from '../src/tree/annotations';
import { lineMoves } from '../src/tree/format';
import { oneTree } from '../src/tree/types';
import type { NoteTable, OpeningTree } from '../src/tree/types';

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

// ---------------------------------------------------------------------------------------------
// Laptops (plan 2.1): the board is limited by height, so on a short window the note leaves the board column
// for the moves panel, and the replies under the board read in full at any width.
// ---------------------------------------------------------------------------------------------

const read = <T>(file: string): T => JSON.parse(readFileSync(new URL(`../src/data/${file}`, import.meta.url), 'utf8')) as T;
const TREE = read<OpeningTree>('italian.tree.json');
const NOTES = read<NoteTable>('italian.notes.json');
const BAND = oneTree(TREE);
const HEADER_H = 64;

/** The node with the most replies (first on ties): its row is the widest the tree asks for. */
const widestRow = Object.keys(BAND.nodes).reduce((best, id) => (BAND.nodes[id].children.length > BAND.nodes[best].children.length ? id : best));

/** The move on the tree's lines with the longest note, as a node whose line holds it and the move's index there. */
function longestNote(): { id: string; i: number; note: string } {
  let found = { id: 'root', i: 0, note: '' };
  for (const id of Object.keys(BAND.nodes)) {
    const moves = lineMoves(TREE, BAND, id);
    moves.forEach((m, i) => {
      const note = NOTES.notes[moveKey(i > 0 ? moves[i - 1].fen : DEFAULT_POSITION, m.uci)] ?? '';
      if (note.length > found.note.length) found = { id, i, note };
    });
  }
  return found;
}

/** Opens Explore on `node` (a full load: `?node=` is read on load), with no replay. */
async function openAt(page: Page, node = 'root'): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('about:blank');
  await page.goto(node === 'root' ? '/#/learn/italian' : `/#/learn/italian?node=${node}`);
  await expect(page.getByTestId('move-note')).toBeVisible();
}

async function box(page: Page, selector: string) {
  const b = await page.locator(selector).boundingBox();
  expect(b, `${selector} has a box`).not.toBeNull();
  return b!;
}

/** Each reply's SAN as drawn: [] when every one shows in full inside its cell. */
async function clippedReplies(page: Page): Promise<string[]> {
  return page.getByTestId('reply-option').evaluateAll((cells) =>
    cells.flatMap((cell) => {
      const move = cell.querySelector('[data-testid="option-move"]') as unknown as { textContent: string; scrollWidth: number; clientWidth: number; getBoundingClientRect(): { right: number; width: number } };
      const c = (cell as unknown as { getBoundingClientRect(): { right: number } }).getBoundingClientRect();
      const r = move.getBoundingClientRect();
      if (r.width === 0) return [`${move.textContent} is not shown`];
      if (move.scrollWidth > move.clientWidth) return [`${move.textContent} is cut (${move.scrollWidth} > ${move.clientWidth})`];
      if (r.right > c.right + 0.5) return [`${move.textContent} runs out of its cell`];
      return [];
    }),
  );
}

/** [] when the note is whole and on screen: below the header, above the window's bottom, and not cut by a scroller. */
async function noteOutOfView(page: Page, height: number): Promise<string[]> {
  const note = await box(page, '[data-testid="move-note"]');
  const out: string[] = [];
  if (note.y < HEADER_H - 0.5) out.push(`note top ${note.y} is under the header`);
  if (note.y + note.height > height + 0.5) out.push(`note bottom ${note.y + note.height} > window ${height}`);
  const cut = await page.getByTestId('move-note').evaluate((el) => {
    type El = { scrollHeight: number; clientHeight: number; parentElement: El | null; getBoundingClientRect(): { top: number; bottom: number } };
    const n = el as unknown as El;
    const r = n.getBoundingClientRect();
    for (let p = n.parentElement; p !== null; p = p.parentElement) {
      const q = p.getBoundingClientRect();
      if (q.bottom < r.bottom - 0.5 || q.top > r.top + 0.5) return 'cut by an ancestor';
    }
    return n.scrollHeight > n.clientHeight + 1 ? 'scrolls inside' : '';
  });
  if (cut) out.push(`note ${cut}`);
  return out;
}

const LAPTOPS = [
  { width: 1440, height: 780 },
  { width: 1366, height: 650 },
  { width: 1280, height: 600 },
];

for (const size of LAPTOPS) {
  test(`at ${size.width}×${size.height}: the board is as large as the height allows, every reply reads in full, the whole note is in view`, async ({ page }) => {
    await page.setViewportSize(size);
    await openAt(page);
    const board = await box(page, '.board-wrapper');
    const replies = await box(page, '[data-testid="reply-options"]');
    if (size.width === 1366) expect(board.width, 'board at 1366×650').toBeGreaterThanOrEqual(430);
    // As large as the height allows: 620, or the replies end near the window's bottom (only the column's padding below).
    if (board.width < 618) expect(size.height - (replies.y + replies.height), 'room left under the replies').toBeLessThanOrEqual(32);
    expect(replies.y + replies.height, 'the replies are on screen').toBeLessThanOrEqual(size.height);
    expect(await clippedReplies(page)).toEqual([]);
    expect(await noteOutOfView(page, size.height)).toEqual([]);

    // The widest row the tree has, and the longest note.
    await openAt(page, widestRow);
    expect(await page.getByTestId('reply-option').count(), 'data: a node with five replies').toBe(5);
    expect(await clippedReplies(page)).toEqual([]);
    const long = longestNote();
    await openAt(page, long.id);
    await page.getByTestId('line-move').nth(long.i).click();
    await expect(page.getByTestId('move-note-text')).toHaveText(long.note);
    expect(await noteOutOfView(page, size.height), `the longest note (${long.note.length} chars)`).toEqual([]);
  });
}
