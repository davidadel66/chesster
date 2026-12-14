import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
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
  // The tab names the opening even though the study app never drew (ui-ux 03: every route sets a title).
  await expect(page).toHaveTitle('London System · chesster');

  await page.goto('about:blank');
  await page.route(/scotch\.tree\.json/, (route) => route.fulfill({ status: 404, body: 'Not found' }));
  await page.goto('/#/learn/scotch');
  await expect(page.getByTestId('load-error')).toBeVisible();
  await expect(page.getByTestId('load-error')).toContainText("Couldn't load this opening.");
  await expect(page.getByTestId('render-error')).toHaveCount(0);
  await expect(page).toHaveTitle('Scotch Game · chesster');

  // Coming from another page, the tab doesn't keep that page's title.
  await page.goto('/#/progress');
  await expect(page).toHaveTitle('Progress · chesster');
  await page.evaluate(() => {
    (globalThis as unknown as { location: { hash: string } }).location.hash = '#/learn/scotch';
  });
  await expect(page.getByTestId('load-error')).toBeVisible();
  await expect(page).toHaveTitle('Scotch Game · chesster');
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

test('at 1440×900 the layout is as before: tree | board, replies and note | moves panel, the board 620', async ({ page }) => {
  await openAt(page);
  const tree = await box(page, '.tree-panel');
  const board = await box(page, '.board-wrapper');
  const replies = await box(page, '[data-testid="reply-options"]');
  const note = await box(page, '[data-testid="move-note"]');
  const panel = await box(page, '.moves-panel');
  expect(Math.abs(board.width - 620), `board ${board.width}`).toBeLessThanOrEqual(2);
  expect(board.x).toBeGreaterThanOrEqual(tree.x + tree.width - 0.5);
  expect(panel.x).toBeGreaterThanOrEqual(board.x + board.width - 0.5);
  expect(replies.y).toBeGreaterThanOrEqual(board.y + board.height - 0.5);
  expect(note.y).toBeGreaterThanOrEqual(replies.y + replies.height - 0.5);
  await expect(page.locator('.study [data-testid="move-note"]')).toHaveCount(1);
  await expect(page.getByTestId('move-note')).toHaveCount(1);
});

// ---------------------------------------------------------------------------------------------
// Card-less (plan 6.3): lines, spacing and type in place of boxes.
// ---------------------------------------------------------------------------------------------

/** Each of `selector`'s elements that draws a box: a shadow, a fill, or a border on more than one side (one hairline is a rule). */
async function boxed(page: Page, selector: string): Promise<string[]> {
  return page.locator(selector).evaluateAll((els, sel) => {
    const g = globalThis as unknown as { getComputedStyle(el: unknown): Record<string, string> };
    return els.flatMap((el, i) => {
      const cs = g.getComputedStyle(el);
      const out: string[] = [];
      if (cs.boxShadow !== 'none') out.push(`shadow ${cs.boxShadow}`);
      if (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent') out.push(`fill ${cs.backgroundColor}`);
      const sides = ['Top', 'Right', 'Bottom', 'Left'].filter((s) => cs[`border${s}Style`] !== 'none' && parseFloat(cs[`border${s}Width`]) > 0);
      if (sides.length > 1) out.push(`border on ${sides.join(', ')}`);
      for (const s of sides) if (parseFloat(cs[`border${s}Width`]) > 1) out.push(`a ${cs[`border${s}Width`]} border (not a hairline)`);
      return out.map((o) => `${sel}[${i}]: ${o}`);
    });
  }, selector);
}

test('card-less at 1440×900: the note, the replies, the step icons and the material rows are text on the page (hairlines only); tree nodes are bare boards', async ({ page }) => {
  await openAt(page);
  const parts = [
    '[data-testid="move-note"]',
    '[data-testid="reply-options"]',
    '[data-testid="reply-option"]',
    '.step-buttons',
    '.step-buttons button',
    '[data-testid="material-white"]',
    '[data-testid="material-black"]',
    '[data-testid="tree-node"]',
    // The moves panel sits on the page (only its hairline on the left), and the zoom stepper is bare icons and text.
    '.moves-panel',
    '.zoom-control',
    '.zoom-control button',
  ];
  for (const part of parts) expect(await boxed(page, part), part).toEqual([]);
  // The step icons are 32px hit areas, all seven in the 260px panel.
  const steps = await page.locator('.step-buttons > *').evaluateAll((els) =>
    els.map((el) => {
      const r = (el as unknown as { getBoundingClientRect(): { width: number; height: number } }).getBoundingClientRect();
      return { id: (el as unknown as { dataset: { testid: string } }).dataset.testid, width: r.width, height: r.height };
    }),
  );
  expect(steps).toHaveLength(7);
  for (const s of steps) expect(Math.min(s.width, s.height), `${s.id} ${s.width}×${s.height}`).toBeGreaterThanOrEqual(32);
  for (const id of ['zoom-out', 'zoom-in']) {
    const b = await box(page, `[data-testid="${id}"]`);
    expect(Math.min(b.width, b.height), `${id} is a 32px hit area`).toBeGreaterThanOrEqual(32);
  }

  // Hovering a reply or a node draws no box either.
  await page.getByTestId('reply-option').first().hover();
  expect(await boxed(page, '[data-testid="reply-option"]'), 'a hovered reply').toEqual([]);
  await page.getByTestId('tree-node').last().hover();
  expect(await boxed(page, '[data-testid="tree-node"]'), 'a hovered node').toEqual([]);

  // The end of a line: words and buttons on the page, no dashed box.
  const leaf = Object.keys(BAND.nodes).find((id) => BAND.nodes[id].children.length === 0)!;
  await openAt(page, leaf);
  await expect(page.getByTestId('end-of-line')).toBeVisible();
  expect(await boxed(page, '[data-testid="end-of-line"]')).toEqual([]);
});

/** How a tree node shows its state: its board's outline, and its move's colour, underline and weight. */
async function nodeMarks(page: Page, id: string) {
  const node = page.locator(`[data-testid="tree-node"][data-node-id="${id}"]`);
  const board = await node.locator('.mini-board').evaluate((el) => {
    const cs = (globalThis as unknown as { getComputedStyle(e: unknown): Record<string, string> }).getComputedStyle(el);
    return cs.outlineStyle === 'none' || parseFloat(cs.outlineWidth) === 0 ? 'none' : `${cs.outlineWidth} ${cs.outlineStyle} ${cs.outlineColor}`;
  });
  const move = await node.locator('.position-node-move').evaluate((el) => {
    const cs = (globalThis as unknown as { getComputedStyle(e: unknown): Record<string, string> }).getComputedStyle(el);
    return { color: cs.color, underline: cs.textDecorationLine.includes('underline') ? cs.textDecorationColor : null, weight: Number(cs.fontWeight) };
  });
  return { ring: board, ...move };
}

test('tree nodes mark selection and hover on the label (the accent and an accent underline), never a ring round the board; your line is weightier than its replies', async ({ page }) => {
  await openAt(page);
  const accent = await page.evaluate(() => {
    const g = globalThis as unknown as { document: { createElement(t: string): { style: { color: string } }; body: { append(e: unknown): void } }; getComputedStyle(e: unknown): { color: string } };
    const probe = g.document.createElement('span');
    probe.style.color = 'var(--accent)';
    g.document.body.append(probe);
    return g.getComputedStyle(probe).color;
  });
  const [first, second] = BAND.nodes.root.children;
  await page.locator(`[data-testid="tree-node"][data-node-id="${first}"]`).click();
  await expect(page.getByTestId(`rf__node-${first}`)).toHaveClass(/is-selected/);

  const selected = await nodeMarks(page, first);
  expect(selected.ring, 'the selected board has no ring').toBe('none');
  expect(selected.color, 'the selected move is in the accent').toBe(accent);
  expect(selected.underline, 'the selected move is underlined in the accent').toBe(accent);

  // Your line (the root, the pick) against the pick's replies: weight as well as opacity.
  const reply = BAND.nodes[first].children[0];
  expect((await nodeMarks(page, 'root')).weight, 'your line is weightier than its replies').toBeGreaterThan((await nodeMarks(page, reply)).weight);
  expect((await nodeMarks(page, reply)).underline, 'a reply is not underlined').toBeNull();

  // A reply under the pointer below the board: its node's move turns accent and underlined, and its board has no ring.
  await page.locator(`[data-testid="reply-option"][data-node-id="${reply}"]`).hover();
  await expect(page.locator(`[data-testid="tree-node"][data-node-id="${reply}"]`)).toHaveAttribute('data-hovered', 'true');
  const hovered = await nodeMarks(page, reply);
  expect(hovered.ring, 'the hovered reply has no ring').toBe('none');
  expect(hovered.color).toBe(accent);
  expect(hovered.underline).toBe(accent);
  expect((await nodeMarks(page, second)).ring, 'nor has any other node').toBe('none');
});

// ---------------------------------------------------------------------------------------------
// Tablets (plan 2.2): at 1180px and below the tree is a drawer over the board column, behind a "Tree" toggle.
// ---------------------------------------------------------------------------------------------

/** The rendered tree nodes that are not wholly inside the window (or not shown at all). */
async function nodesOutOfView(page: Page, ids: string[], size: { width: number; height: number }): Promise<string[]> {
  const out: string[] = [];
  for (const id of ids) {
    const node = page.locator(`[data-testid="tree-node"][data-node-id="${id}"]`);
    if (!(await node.isVisible())) {
      out.push(`${id} hidden`);
      continue;
    }
    const b = (await node.boundingBox())!;
    if (b.x < -0.5 || b.y < -0.5 || b.x + b.width > size.width + 0.5 || b.y + b.height > size.height + 0.5) out.push(`${id} off screen`);
  }
  return out;
}

test('at 1000×800 the tree is behind a "Tree" toggle: it opens as a drawer fitted to the line, and Escape or a click outside closes it', async ({ page }) => {
  const size = { width: 1000, height: 800 };
  await page.setViewportSize(size);
  await openAt(page);
  const toggle = page.getByTestId('tree-toggle');
  const root = page.locator('[data-testid="tree-node"][data-node-id="root"]');
  await expect(toggle).toHaveText('Tree');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(root).toBeHidden();
  const board = await box(page, '.board-wrapper');
  expect(board.width, 'the board takes the room the tree left').toBeGreaterThanOrEqual(480);

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(root).toBeVisible();
  await expect.poll(() => nodesOutOfView(page, ['root', ...BAND.nodes.root.children], size), { message: 'the root and its replies are in view' }).toEqual([]);
  const drawer = await box(page, '.tree-panel');
  expect(drawer.x, 'the drawer opens from the left').toBeLessThanOrEqual(0.5);

  await page.keyboard.press('Escape');
  await expect(root).toBeHidden();
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');

  // Picking a reply in the drawer keeps it open, refitted to the pick; a click outside closes it.
  await toggle.click();
  const reply = BAND.nodes.root.children[0];
  await page.locator(`[data-testid="tree-node"][data-node-id="${reply}"]`).click();
  await expect(page.getByTestId(`rf__node-${reply}`)).toHaveClass(/is-selected/);
  await expect.poll(() => nodesOutOfView(page, [reply, ...BAND.nodes[reply].children], size), { message: 'the pick and its replies are in view' }).toEqual([]);
  await page.mouse.click(size.width - 140, size.height - 60); // the moves panel, outside the drawer
  await expect(root).toBeHidden();

  // The close button in the drawer's header closes it too, and gives focus back to the toggle.
  await toggle.click();
  await page.getByTestId('tree-close').click();
  await expect(root).toBeHidden();
  await expect(toggle).toBeFocused();
});

/** Whether focus is on an element outside the tree drawer (not on the page's body). */
const focusOutsideDrawer = (page: Page) =>
  page.evaluate(() => {
    const d = (globalThis as unknown as { document: { activeElement: unknown; body: unknown; querySelector(s: string): { contains(e: unknown): boolean } | null } }).document;
    return d.activeElement !== null && d.activeElement !== d.body && !d.querySelector('.tree-panel')?.contains(d.activeElement);
  });

test('at 1000×800 focus leaving the drawer closes it: Shift+Tab into the page’s header, or Tab past its last stop, never lands on a control under it', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 800 });
  await openAt(page);
  const toggle = page.getByTestId('tree-toggle');
  const drawer = page.locator('.tree-panel');
  await expect(drawer, 'a drawer, not a modal, beside the board').not.toHaveAttribute('aria-modal', 'true');
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(drawer).toHaveAttribute('data-drawer', 'open');
  await expect(page.getByTestId('tree-close')).toBeFocused();

  // Back through its header (×, zoom in, zoom out, Collapse, Expand) and out into the page's header: it closes, and
  // focus stays where the key took it.
  for (let k = 0; k < 8 && (await drawer.getAttribute('data-drawer')) === 'open'; k++) await page.keyboard.press('Shift+Tab');
  await expect(drawer).toHaveAttribute('data-drawer', 'closed');
  expect(await focusOutsideDrawer(page), 'focus is in the header').toBe(true);
  await expect(toggle).not.toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');

  // Forward from its last stop (the canvas's attribution link) to the toggle, which the open drawer covers.
  await toggle.click();
  await expect(drawer).toHaveAttribute('data-drawer', 'open');
  await page.locator('.tree-panel .react-flow__attribution a').focus();
  await page.keyboard.press('Tab');
  await expect(drawer).toHaveAttribute('data-drawer', 'closed');
  await expect(toggle).toBeFocused();
});

test('at 1000×800 the drawer never outlives Explore: Explore comes back from Practice with it closed', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 800 });
  await openAt(page);
  const drawer = page.locator('.tree-panel');
  await page.getByTestId('tree-toggle').click();
  await expect(drawer).toHaveAttribute('data-drawer', 'open');
  // Clicks that move neither the pointer nor focus (an assistive technology's activation): nothing else closes it.
  await page.getByTestId('mode-practice').dispatchEvent('click');
  await expect(page.getByTestId('mode-practice')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('mode-explore').dispatchEvent('click');
  await expect(page.getByTestId('tree-toggle')).toHaveAttribute('aria-expanded', 'false');
  await expect(drawer).toHaveAttribute('data-drawer', 'closed');
});

for (const width of [320, 360, 375]) {
  test(`at ${width}px the full-screen drawer is a modal whose header fits: the title on one line or none, every tool and the × on screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await openAt(page);
    await page.getByTestId('tree-toggle').click();
    const drawer = page.locator('.tree-panel');
    await expect(drawer).toHaveAttribute('data-drawer', 'open');
    await expect(drawer, 'over the whole screen, it is a modal dialog').toHaveAttribute('role', 'dialog');
    await expect(drawer).toHaveAttribute('aria-modal', 'true');
    const fits = await page.locator('.tree-header').evaluate((el) => {
      const h = el as unknown as { scrollWidth: number; clientWidth: number };
      return h.scrollWidth <= h.clientWidth;
    });
    expect(fits, 'nothing in the drawer’s header runs past it').toBe(true);
    for (const id of ['expand-all', 'collapse-all', 'zoom-out', 'zoom-in', 'tree-close']) {
      const b = await box(page, `[data-testid="${id}"]`);
      expect(b.x, `${id} left`).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, `${id} right`).toBeLessThanOrEqual(width);
    }
    const title = page.locator('.tree-title');
    if (await title.isVisible()) expect((await box(page, '.tree-title')).height, 'the title on one line').toBeLessThanOrEqual(20);
    if (width === 360) {
      // The dialog's own markup passes axe: its role on its element (an aside may not be a dialog), its name, its attributes.
      const rules = ['aria-allowed-role', 'aria-dialog-name', 'aria-allowed-attr', 'aria-valid-attr-value', 'aria-required-attr'];
      const results = await new AxeBuilder({ page }).include('.tree-panel').withRules(rules).analyze();
      expect(results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    }
    // Escape closes it from inside too: the drawer is a dialog of its own, so the key is its (keys.ts leaves a
    // dialog's keys to it).
    if (width === 320) await page.keyboard.press('Escape');
    else await page.getByTestId('tree-close').click();
    await expect(drawer).toHaveAttribute('data-drawer', 'closed');
    await expect(page.getByTestId('tree-toggle')).toBeFocused();
  });
}

// ---------------------------------------------------------------------------------------------
// Phones (plan 2.2): one column, never a 0px board, never the error boundary.
// ---------------------------------------------------------------------------------------------

/** How far anything reaches past the window's right edge (0 when nothing scrolls sideways). */
async function sidewaysOverflow(page: Page): Promise<number> {
  return page.evaluate(() => {
    type El = { scrollWidth: number; clientWidth: number };
    const g = globalThis as unknown as { innerWidth: number; document: { scrollingElement: El; querySelectorAll(s: string): ArrayLike<El> } };
    let worst = g.document.scrollingElement.scrollWidth - g.innerWidth;
    for (const el of Array.from(g.document.querySelectorAll('main, .study, .moves-panel'))) worst = Math.max(worst, el.scrollWidth - el.clientWidth);
    return worst;
  });
}

test('at 390×844 Explore is one column: the board (≥ 300px) with its eval bar, the replies, the note, then the moves panel; no sideways scroll; stepping works', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openAt(page);
  await expect(page.getByTestId('render-error')).toHaveCount(0);
  await expect(page.getByTestId('load-error')).toHaveCount(0);

  const bar = await box(page, '[data-testid="eval-bar"]');
  const board = await box(page, '.board-wrapper');
  const replies = await box(page, '[data-testid="reply-options"]');
  const note = await box(page, '[data-testid="move-note"]');
  const panel = await box(page, '.moves-panel');
  expect(board.width, 'board width').toBeGreaterThanOrEqual(300);
  expect(board.x + board.width, 'board right edge').toBeLessThanOrEqual(390);
  expect(Math.abs(bar.y - board.y), 'the eval bar beside the board').toBeLessThanOrEqual(1);
  expect(bar.x + bar.width, 'the eval bar left of the board').toBeLessThanOrEqual(board.x);
  expect(replies.y, 'replies under the board').toBeGreaterThanOrEqual(board.y + board.height - 0.5);
  expect(note.y, 'note under the replies').toBeGreaterThanOrEqual(replies.y + replies.height - 0.5);
  expect(panel.y, 'moves panel under the note').toBeGreaterThanOrEqual(note.y + note.height - 0.5);
  expect(panel.width, 'moves panel full width').toBeGreaterThanOrEqual(389);
  expect(await sidewaysOverflow(page), 'nothing scrolls sideways').toBeLessThanOrEqual(0);
  expect(await clippedReplies(page)).toEqual([]);

  // Stepping: back to the start and forward again.
  const items = page.getByTestId('line-move');
  await page.getByTestId('step-start').click();
  await expect(page.getByTestId('move-note-title')).toHaveText('Starting position');
  await page.getByTestId('step-next').click();
  await expect(items.first()).toHaveAttribute('aria-current', 'step');
  await page.getByTestId('step-end').click();
  await expect(items.last()).toHaveAttribute('aria-current', 'step');

  // A deep line with five replies still fits, and the tree opens over the whole screen.
  await openAt(page, widestRow);
  expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
  expect(await clippedReplies(page)).toEqual([]);
  await page.getByTestId('tree-toggle').click();
  await expect(page.locator(`[data-testid="tree-node"][data-node-id="${widestRow}"]`)).toBeVisible();
  const drawer = await box(page, '.tree-panel');
  expect(drawer.width).toBeGreaterThanOrEqual(389);
  await page.getByTestId('tree-close').click();
  await expect(page.getByTestId('tree-toggle')).toBeFocused();
});
