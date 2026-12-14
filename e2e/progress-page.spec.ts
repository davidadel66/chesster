import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { localDate } from '../src/progress/progress';
import { SCREENS } from './screens';

// ui-ux ticket 08: Progress is the card-less template. One centred column at most 760px wide: the summary band
// (Today | the moves due, split by a vertical hairline, a hairline under it), then the openings as ruled rows
// under AS WHITE / AS BLACK, each title over an ink rule; Reset is a quiet text button. No boxes: the only lines
// are those rules and hairlines, and nothing casts a shadow but the goal's segmented control and the dialog.

// e2e is typechecked without the DOM lib: the page-side probes see the DOM through these shapes.
interface ProbeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}
interface ProbeGlobals {
  document: { documentElement: { scrollWidth: number; clientWidth: number } };
  getComputedStyle(el: unknown): { getPropertyValue(p: string): string };
}

const screen = (name: string) => SCREENS.find((s) => s.name === name)!;
const body = (page: Page) => page.locator('main.progress-body');

/** The element's box and the page's width (without a scrollbar). */
const box = (loc: Locator) =>
  loc.evaluate((el) => {
    const r = (el as unknown as { getBoundingClientRect(): ProbeRect }).getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height, page: (globalThis as unknown as ProbeGlobals).document.documentElement.clientWidth };
  });

test('1440×900: the title and the summary band sit in one centred column at most 760px wide', async ({ page }) => {
  await screen('progress').open(page);
  for (const [name, loc] of [
    ['h1', body(page).locator('h1')],
    ['summary band', page.getByTestId('progress-summary')],
    ['openings', page.getByTestId('progress-group').first()],
  ] as const) {
    const b = await box(loc);
    const left = b.x;
    const right = b.page - (b.x + b.width);
    expect(b.width, `${name} width`).toBeLessThanOrEqual(760);
    expect(Math.abs(left - right), `${name}: left margin ${left}, right margin ${right}`).toBeLessThanOrEqual(2);
  }
});

const INK = 'rgb(28, 25, 23)'; // --text
const HAIRLINE = 'rgb(229, 223, 213)'; // --border
const NONE = 'rgba(0, 0, 0, 0)';

/**
 * Every border and shadow drawn inside the page body (the dialog left out), as "<class> <side> <colour>" and
 * "<class> shadow"; the class is the element's first.
 */
const lines = (page: Page) =>
  body(page).evaluate((main) => {
    type El = { className: unknown; tagName: string; closest(s: string): unknown; querySelectorAll(s: string): ArrayLike<El> };
    const g = globalThis as unknown as ProbeGlobals;
    const out: string[] = [];
    for (const el of Array.from((main as unknown as El).querySelectorAll('*'))) {
      if (el.closest('dialog')) continue;
      const cs = g.getComputedStyle(el);
      const name = (typeof el.className === 'string' && el.className.split(' ')[0]) || el.tagName.toLowerCase();
      for (const side of ['top', 'right', 'bottom', 'left']) {
        if (parseFloat(cs.getPropertyValue(`border-${side}-width`)) > 0 && cs.getPropertyValue(`border-${side}-style`) !== 'none')
          out.push(`${name} ${side} ${cs.getPropertyValue(`border-${side}-color`)}`);
      }
      if (cs.getPropertyValue('box-shadow') !== 'none') out.push(`${name} shadow`);
    }
    return [...new Set(out)].sort();
  });

/** The fill of each element matching `selector` in the page body. */
const fills = (page: Page, selector: string) =>
  body(page)
    .locator(selector)
    .evaluateAll((els) => els.map((el) => (globalThis as unknown as ProbeGlobals).getComputedStyle(el).getPropertyValue('background-color')));

test('1440×900: no boxes. The only lines are the band\'s hairlines, an ink rule under each side\'s title, a hairline under each opening and one over Reset; nothing casts a shadow but the goal\'s pressed segment', async ({ page }) => {
  await screen('progress').open(page);
  expect(await lines(page)).toEqual(
    [
      `progress-summary bottom ${HAIRLINE}`,
      `progress-summary-due left ${HAIRLINE}`,
      `progress-openings top ${INK}`,
      `progress-opening bottom ${HAIRLINE}`,
      `progress-reset top ${HAIRLINE}`,
      // The one segmented control (ui-ux 01): its pressed segment is lifted.
      'button shadow',
    ].sort(),
  );
  const parts = '.progress-summary, .progress-today, .progress-summary-due, .progress-group, .progress-opening, .progress-reset';
  expect(new Set(await fills(page, parts)), 'no part is filled').toEqual(new Set([NONE]));
});

/** A computed style of the element. */
const css = (loc: Locator, prop: string) =>
  loc.evaluate((el, p) => (globalThis as unknown as ProbeGlobals).getComputedStyle(el).getPropertyValue(p), prop);

test('1440×900: each side\'s title carries its king; each opening is a row: its name, its due count and a Practise text link on one line, then the bar with its counts', async ({ page }) => {
  await screen('progress').open(page);
  const groups = page.getByTestId('progress-group');
  await expect(groups).toHaveCount(2);
  for (const [i, side] of (['white', 'black'] as const).entries()) {
    const title = groups.nth(i).locator('h2');
    await expect(title.locator('.side-mark')).toHaveAttribute('data-side', side);
    expect(await css(title, 'text-transform'), 'eyebrow').toBe('uppercase');
  }

  const rows = page.getByTestId('progress-opening');
  await expect(rows).toHaveCount(3);
  for (const row of await rows.all()) {
    const id = (await row.getAttribute('data-opening')) ?? '';
    const name = row.getByTestId('progress-opening-name');
    const due = row.getByTestId('progress-opening-due');
    const practise = row.getByTestId('progress-practice');
    await expect(due, id).toHaveText(/^\d+ due$/);
    // Practise is a link that reads as text: no frame, no fill, no padding.
    expect(await practise.evaluate((el) => (el as unknown as { tagName: string }).tagName), id).toBe('A');
    for (const prop of ['border-top-width', 'border-left-width', 'padding-left', 'padding-right']) expect(await css(practise, prop), `${id} Practise ${prop}`).toBe('0px');
    expect(await css(practise, 'background-color'), `${id} Practise fill`).toBe(NONE);
    // Name, due and Practise on one line, Practise at the row's right edge.
    const [n, d, p, r] = await Promise.all([name, due, practise, row].map((l) => box(l)));
    expect(Math.abs(n.y + n.height / 2 - (p.y + p.height / 2)), `${id}: Practise beside the name`).toBeLessThan(n.height / 2);
    expect(d.x, `${id}: due after the name`).toBeGreaterThan(n.x + n.width - 1);
    expect(Math.abs(p.x + p.width - (r.x + r.width)), `${id}: Practise at the right`).toBeLessThanOrEqual(1);
    // Under them, the bar and its counts.
    await expect(row.locator('.progress-mastery-bar').first(), id).toBeVisible();
    await expect(row.getByTestId('progress-ready'), id).toHaveText(/^Ready \d+$/);
    await expect(row.getByTestId('progress-known'), id).toHaveText(/^Known \d+ of \d+$/);
    await expect(row.getByTestId('progress-learning'), id).toHaveText(/^Learning \d+$/);
    const bar = await box(row.locator('.progress-mastery-bar').first());
    expect(bar.y, `${id}: the bar under the name`).toBeGreaterThan(n.y + n.height - 1);
  }
});

test('Reset progress is a quiet text button at the end that still asks first', async ({ page }) => {
  await screen('progress').open(page);
  const reset = page.getByTestId('progress-reset');
  for (const prop of ['border-top-width', 'border-left-width']) expect(await css(reset, prop), prop).toBe('0px');
  expect(await css(reset, 'background-color'), 'fill').toBe(NONE);
  const [r, last] = await Promise.all([box(reset), box(page.getByTestId('progress-opening').last())]);
  expect(r.y, 'after the last opening').toBeGreaterThan(last.y + last.height);
  await reset.click();
  await expect(page.getByTestId('progress-reset-dialog')).toBeVisible();
  await expect(page.getByTestId('progress-reset-cancel')).toBeFocused();
  await page.getByTestId('progress-reset-cancel').click();
  await expect(page.getByTestId('progress-reset-dialog')).toBeHidden();
});

test('nothing practised: a heading and one button on the page, no paragraph and no box', async ({ page }) => {
  await screen('progress-empty').open(page);
  const empty = page.getByTestId('progress-empty');
  await expect(empty.getByRole('heading')).toHaveText('Practise any opening to start your streak.');
  await expect(empty.locator('p')).toHaveCount(0);
  await expect(empty.locator('a, button')).toHaveCount(1);
  await expect(empty.getByTestId('progress-openings')).toHaveText('Browse openings');
  for (const prop of ['border-top-width', 'border-left-width']) expect(await css(empty, prop), prop).toBe('0px');
  expect(await css(empty, 'background-color'), 'fill').toBe(NONE);
  expect(await lines(page), 'no lines either').toEqual([]);
});

test('storage blocked: the notice is one muted line, no box', async ({ page }) => {
  // Every localStorage access throws, as in a browser with site data blocked.
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      },
    });
  });
  await screen('progress-empty').open(page);
  const notice = page.getByTestId('progress-storage-notice');
  await expect(notice).toContainText('Progress can’t be saved in this browser');
  // One line: two would be at least twice the font size tall.
  const size = parseFloat(await css(notice, 'font-size'));
  expect((await box(notice)).height, 'one line').toBeLessThan(2 * size);
  expect(await css(notice, 'color'), 'muted').toBe('rgb(107, 100, 91)');
  for (const prop of ['border-top-width', 'border-left-width']) expect(await css(notice, prop), prop).toBe('0px');
  expect(await css(notice, 'background-color'), 'fill').toBe(NONE);
});

/** Opens #/progress on a record with only today's tally: `reviews` of 20, with its punishes and games. */
async function openWithToday(page: Page, today: { reviews: number; punishes: number; games: number }): Promise<void> {
  const record = { version: 1, moves: {}, openingIndex: {}, days: { [localDate(Date.now())]: { goal: 20, ...today } }, goal: 20 };
  await page.addInitScript((text) => {
    (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem('chess-tree:progress', text);
  }, JSON.stringify(record));
  await page.goto('/#/progress');
  await expect(page.getByTestId('progress-today')).toBeVisible();
}

test('today\'s extras: a punish drill and a bot game as small marks; "Full day" shows only once the day is full', async ({ page }) => {
  await openWithToday(page, { reviews: 12, punishes: 0, games: 0 });
  await expect(page.locator('.progress-extras li')).toHaveText(['○A punish drill', '○A bot game']);
  await expect(page.getByTestId('today-full')).toHaveCount(0);
  await expect(page.getByTestId('progress-today')).not.toContainText('full day');

  await page.goto('about:blank');
  await openWithToday(page, { reviews: 20, punishes: 1, games: 2 });
  await expect(page.locator('.progress-extras li')).toHaveText(['✓1 punish drill', '✓2 games played', 'Full day']);
  await expect(page.getByTestId('today-full')).toHaveAttribute('data-done', 'true');
  expect(await css(page.getByTestId('today-full'), 'color'), 'in the success colour').toBe('rgb(22, 101, 52)');
});

test('390×844: no sideways scroll; Due stacks under Today over a hairline; each row keeps its name and due count on one line', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await screen('progress').open(page);
  const overflow = await page.evaluate(() => {
    const d = (globalThis as unknown as ProbeGlobals).document.documentElement;
    return d.scrollWidth - d.clientWidth;
  });
  expect(overflow, 'sideways overflow').toBeLessThanOrEqual(0);

  const today = await box(page.getByTestId('progress-today'));
  const dueBlock = page.locator('.progress-summary-due');
  const due = await box(dueBlock);
  expect(due.y, 'Due under Today').toBeGreaterThanOrEqual(today.y + today.height);
  expect(Math.abs(due.x - today.x), 'Due starts where Today does').toBeLessThanOrEqual(1);
  expect(await css(dueBlock, 'border-top-width'), 'the hairline between them').toBe('1px');
  expect(await css(dueBlock, 'border-left-width'), 'no vertical hairline').toBe('0px');

  for (const row of await page.getByTestId('progress-opening').all()) {
    const id = (await row.getAttribute('data-opening')) ?? '';
    const [n, d] = await Promise.all([box(row.getByTestId('progress-opening-name')), box(row.getByTestId('progress-opening-due'))]);
    expect(n.height, `${id}: the name on one line`).toBeLessThan(40);
    expect(Math.abs(n.y + n.height / 2 - (d.y + d.height / 2)), `${id}: due beside the name`).toBeLessThan(n.height / 2);
    const p = await box(row.getByTestId('progress-practice'));
    expect(p.x + p.width, `${id}: Practise within the width`).toBeLessThanOrEqual(p.page);
  }
});
