import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { installFakeSupabase, presetSignedIn } from './fakes/account';
import { analysedFixtures } from './fakes/analysis';

// ui-ux ticket 12 (board basics): a picked piece shows where it can go (a dot, a ring on a capture), a king in
// check glows, the board's colours come from tokens with four presets on <html data-board>, the board has a focus
// ring and only the pieces you can move are Tab stops, and the display boards are inert.

const WAIT = { timeout: 15_000 };

const status = (page: Page) => page.getByTestId('drill-status');

/** Practice on the Italian, seed 42 (its first line is the Fried Liver), fresh; waits for the first "Your move". */
async function openPractice(page: Page): Promise<void> {
  await installFakeSupabase(page);
  await page.goto('/?seed=42#/learn/italian?mode=practice');
  await expect(status(page)).toHaveText('Your move', WAIT);
}

/** Plays `uci` by two clicks, then waits for the opponent's reply. */
async function play(page: Page, uci: string): Promise<void> {
  await page.locator(`.practice-board [data-square="${uci.slice(0, 2)}"]`).click();
  await page.locator(`.practice-board [data-square="${uci.slice(2, 4)}"]`).click();
  await expect(status(page)).toHaveText('Your move', WAIT);
}

/**
 * What each square of `board` draws over its colour, read from react-chessboard's inner square div (the one
 * `squareStyles` styles): its tint (a colour token) and its marks (the image tokens), by square.
 */
async function squareMarks(board: Locator): Promise<Record<string, { tint: string; marks: string[] }>> {
  return board.locator('[data-square]').evaluateAll((squares) => {
    const out: Record<string, { tint: string; marks: string[] }> = {};
    for (const sq of squares) {
      const inner = sq.lastElementChild as unknown as { style: { backgroundColor: string; backgroundImage: string } } | null;
      const image = inner?.style.backgroundImage ?? '';
      const marks = ['--dest-dot', '--dest-capture', '--check'].filter((t) => image.includes(`var(${t})`)).map((t) => t.slice(2));
      const tint = /var\(--([a-z-]+)\)/.exec(inner?.style.backgroundColor ?? '')?.[1] ?? '';
      if (marks.length > 0 || tint !== '') out[sq.getAttribute('data-square') ?? ''] = { tint, marks };
    }
    return out;
  });
}

/** The squares that carry `mark`, sorted. */
const withMark = (all: Record<string, { marks: string[] }>, mark: string) =>
  Object.entries(all)
    .filter(([, s]) => s.marks.includes(mark))
    .map(([sq]) => sq)
    .sort();

test('Practice: a picked piece shows a dot on each square it can go to and a ring on a capture, over the last move’s tint; a drag shows the same; none on the opponent’s turn', async ({ page }) => {
  await openPractice(page);
  const board = page.locator('.practice-board');
  await play(page, 'e2e4'); // the Italian's trunk: 1.e4 e5 2.Nf3 Nc6 3.Bc4
  await play(page, 'g1f3');

  // 2…Nc6: the knight on f3 can go to g1, d4, h4, g5, and take on e5.
  await board.locator('[data-square="f3"]').click();
  let marks = await squareMarks(board);
  expect(withMark(marks, 'dest-dot')).toEqual(['d4', 'g1', 'g5', 'h4']);
  expect(withMark(marks, 'dest-capture')).toEqual(['e5']);
  expect(marks.f3.tint).toBe('select');
  expect(marks.b8.tint).toBe('last-move');
  expect(marks.c6.tint).toBe('last-move');

  // Another piece picked: its moves instead (the bishop on f1: e2, d3, c4, b5, a6).
  await board.locator('[data-square="f1"]').click();
  marks = await squareMarks(board);
  expect(withMark(marks, 'dest-dot')).toEqual(['a6', 'b5', 'c4', 'd3', 'e2']);
  expect(withMark(marks, 'dest-capture')).toEqual([]);
  await board.locator('[data-square="f1"]').click(); // put down again: no dots
  expect(withMark(await squareMarks(board), 'dest-dot')).toEqual([]);

  // Dragging the bishop shows the same dots while it is held; dropped on c4 it is played.
  const from = (await board.locator('[data-square="f1"]').boundingBox())!;
  const to = (await board.locator('[data-square="c4"]').boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 - 10, from.y + from.height / 2 - 30, { steps: 4 });
  await expect.poll(async () => withMark(await squareMarks(board), 'dest-dot')).toEqual(['a6', 'b5', 'c4', 'd3', 'e2']);
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 6 });
  await page.mouse.up();

  // The opponent's turn (550 ms): a piece of yours clicked shows nothing. The status and the squares are read in one
  // go, so the reply can't land between them.
  await board.locator('[data-square="d2"]').click();
  const during = await page.evaluate(() => {
    const doc = (globalThis as unknown as { document: { querySelector(s: string): { textContent: string | null } | null; querySelectorAll(s: string): ArrayLike<{ lastElementChild: unknown }> } }).document;
    const squares = Array.from(doc.querySelectorAll('.practice-board [data-square]'));
    const dots = squares.filter((sq) => ((sq.lastElementChild as { style?: { backgroundImage: string } } | null)?.style?.backgroundImage ?? '').includes('--dest-')).length;
    return { status: doc.querySelector('[data-testid="drill-status"]')?.textContent, dots };
  });
  expect(during.status, 'read while the opponent was to move').toBe('Black replies…');
  expect(during.dots, 'no dots while the opponent is to move').toBe(0);
  await expect(status(page)).toHaveText('Your move', WAIT);

  // 3…Nf6 4.Ng5 d5: the pawn on e4 (blocked by e5) can only take on d5, the square the reply just went to: the ring
  // and the last move's tint on one square.
  await play(page, 'f3g5');
  await board.locator('[data-square="e4"]').click();
  marks = await squareMarks(board);
  expect(marks.d5).toEqual({ tint: 'last-move', marks: ['dest-capture'] });
  expect(withMark(marks, 'dest-dot')).toEqual([]);
});

test('Explore: the king in check glows (the Fried Liver, 7.Qf3+), and only that king', async ({ page }) => {
  await installFakeSupabase(page);
  await page.goto('/#/learn/italian?node=g8f6.f3g5.d7d5.e4d5.f6d5.g5f7.e8f7.d1f3');
  const board = page.locator('.study .board-wrapper');
  // The line is shown at its end, 7.Qf3+ (the moves panel's last move is current).
  await expect(page.locator('[data-testid="line-move"][aria-current="step"]')).toHaveAttribute('aria-label', /Qf3\+/, WAIT);
  await expect.poll(async () => withMark(await squareMarks(board), 'check')).toEqual(['f7']);
  const marks = await squareMarks(board);
  expect(marks.d1.tint).toBe('last-move');
  expect(marks.f3.tint).toBe('last-move');
});

// A scripted bot for the bot game (through `?engine=`): it answers one position, by its board, and no other.
const BOT_URL = '/e2e-board-bot.js';
async function installScriptedBot(page: Page, replies: Record<string, string>): Promise<void> {
  const script = `
const REPLIES = ${JSON.stringify(replies)};
let board = null;
onmessage = (e) => {
  const cmd = String(e.data);
  if (cmd === 'uci') postMessage('uciok');
  else if (cmd === 'isready') postMessage('readyok');
  else if (cmd.startsWith('position fen ')) board = cmd.slice('position fen '.length).split(' ')[0];
  else if (cmd.startsWith('go movetime') && REPLIES[board]) postMessage('bestmove ' + REPLIES[board]);
};`;
  await page.route(
    (url) => url.pathname === BOT_URL,
    (route) => route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'cache-control': 'no-store' }, body: script }),
  );
}

test('bot game: the bot’s check glows under your king, and a picked piece shows only the moves that answer it', async ({ page }) => {
  await installFakeSupabase(page);
  // 3…Bc5 4.c3 d6 5.d4 exd4 6.cxd4 Bb4+ 7.Nc3, then the bot plays 7…Bxc3+.
  await installScriptedBot(page, { 'r1bqk1nr/ppp2ppp/2np4/8/1bBPP3/2N2N2/PP3PPP/R1BQK2R': 'b4c3' });
  await page.goto(`/?engine=${BOT_URL}#/learn/italian?node=f8c5.c2c3.d7d6.d2d4.e5d4.c3d4.c5b4.b1c3`);
  await page.getByTestId('play-on').click();
  const board = page.locator('.practice-area .board-wrapper');
  await expect.poll(async () => withMark(await squareMarks(board), 'check'), WAIT).toEqual(['e1']);
  await expect(page.getByTestId('game-status')).toHaveText('Your move');

  // The pawn on b2 can only take the checking bishop: a ring on c3, no dot.
  await board.locator('[data-square="b2"]').click();
  let marks = await squareMarks(board);
  expect(withMark(marks, 'dest-capture')).toEqual(['c3']);
  expect(withMark(marks, 'dest-dot')).toEqual([]);
  expect(marks.c3.tint, 'the bot’s move stays tinted under the ring').toBe('last-move');
  // The king: e2 and f1 (castling is no way out of check).
  await board.locator('[data-square="e1"]').click();
  marks = await squareMarks(board);
  expect(withMark(marks, 'dest-dot')).toEqual(['e2', 'f1']);
  expect(marks.e1, 'picked and in check: the tint and the glow together').toEqual({ tint: 'select', marks: ['check'] });
});

/**
 * Sets <html data-board> as the page loads, before the app runs, as the settings will (ui-ux 14). An init script runs
 * before the parser has made <html>, so it waits for the element.
 */
async function boardPreset(page: Page, preset: string): Promise<void> {
  await page.addInitScript((p) => {
    type Doc = { documentElement: { dataset: Record<string, string> } | null };
    const doc = (globalThis as unknown as { document: Doc }).document;
    const Observer = (globalThis as unknown as { MutationObserver: new (cb: () => void) => { observe(n: unknown, o: unknown): void; disconnect(): void } }).MutationObserver;
    const set = () => {
      if (doc.documentElement === null) return false;
      doc.documentElement.dataset.board = p;
      return true;
    };
    if (set()) return;
    const watch = new Observer(() => {
      if (set()) watch.disconnect();
    });
    watch.observe(doc, { childList: true });
  }, preset);
}

/** A colour token's value as the browser computes a colour (rgb()/rgba()), for comparing with computed styles. */
const tokenColour = (page: Page, token: string) =>
  page.evaluate((t) => {
    const doc = (globalThis as unknown as { document: { documentElement: unknown; body: { appendChild(e: unknown): void; removeChild(e: unknown): void }; createElement(t: string): { style: { color: string } } } }).document;
    const view = globalThis as unknown as { getComputedStyle(e: unknown): { getPropertyValue(p: string): string; color: string } };
    const probe = doc.createElement('span');
    probe.style.color = view.getComputedStyle(doc.documentElement).getPropertyValue(t).trim();
    doc.body.appendChild(probe);
    const colour = view.getComputedStyle(probe).color;
    doc.body.removeChild(probe);
    return colour;
  }, token);

/** The board's colours as drawn: a light and a dark square (h1, a1 from White's side) and their coordinates. */
const drawn = (board: Locator) =>
  board.evaluate((b) => {
    const el = b as unknown as { querySelector(s: string): unknown };
    const view = globalThis as unknown as { getComputedStyle(e: unknown): { backgroundColor: string; color: string } };
    const colour = (s: string) => view.getComputedStyle(el.querySelector(s)).backgroundColor;
    const ink = (s: string) => view.getComputedStyle(el.querySelector(s)).color;
    return { light: colour('[data-square="h1"]'), dark: colour('[data-square="a1"]'), onLight: ink('[data-square="h1"] > span'), onDark: ink('[data-square="a1"] > span') };
  });

const WOOD = { light: 'rgb(240, 217, 181)', dark: 'rgb(181, 136, 99)' };

test('board colours: wood without a preset; with data-board="green" the Practice board, its coordinates and Explore’s mini boards take the green values', async ({ page }) => {
  await openPractice(page);
  const wood = await drawn(page.locator('.practice-board'));
  expect({ light: wood.light, dark: wood.dark }).toEqual(WOOD);
  expect(wood.onLight).toBe(await tokenColour(page, '--coord-on-light'));
  expect(wood.onDark).toBe(await tokenColour(page, '--coord-on-dark'));

  await page.goto('about:blank');
  await boardPreset(page, 'green');
  await openPractice(page);
  const green = await drawn(page.locator('.practice-board'));
  const want = {
    light: await tokenColour(page, '--square-light'),
    dark: await tokenColour(page, '--square-dark'),
    onLight: await tokenColour(page, '--coord-on-light'),
    onDark: await tokenColour(page, '--coord-on-dark'),
  };
  expect(green).toEqual(want);
  expect(want.light).not.toBe(WOOD.light);
  expect(want.dark).not.toBe(WOOD.dark);
  expect(want.onLight, 'green has coordinates of its own').not.toBe(wood.onLight);

  // Explore's tree: a mini board's light and dark cells.
  await page.getByTestId('mode-explore').click();
  const mini = page.locator('.position-node .mini-board').first();
  await expect(mini).toBeVisible(WAIT);
  const cells = await mini.evaluate((m) => {
    const view = globalThis as unknown as { getComputedStyle(e: unknown): { backgroundColor: string } };
    const kids = (m as unknown as { children: ArrayLike<unknown> }).children;
    return [view.getComputedStyle(kids[0]).backgroundColor, view.getComputedStyle(kids[1]).backgroundColor].sort();
  });
  expect(cells).toEqual([want.light, want.dark].sort());
});

test('board presets: blue and grey each change the squares; an unknown preset is wood', async ({ page }) => {
  const seen: string[] = [];
  for (const preset of ['blue', 'grey', 'nope']) {
    await page.goto('about:blank');
    await boardPreset(page, preset);
    await openPractice(page);
    const c = await drawn(page.locator('.practice-board'));
    if (preset === 'nope') expect({ light: c.light, dark: c.dark }).toEqual(WOOD);
    else {
      expect(c.light).not.toBe(WOOD.light);
      expect(seen).not.toContain(c.dark);
      seen.push(c.dark);
    }
  }
});

/** What has focus: its test id or role, whether it is a piece (and yours to move), and its outline as drawn. */
const focused = (page: Page) =>
  page.evaluate(() => {
    type El = { getAttribute(n: string): string | null; closest(s: string): unknown; textContent: string | null };
    const el = (globalThis as unknown as { document: { activeElement: El | null } }).document.activeElement;
    const view = globalThis as unknown as { getComputedStyle(e: unknown): { outlineStyle: string; outlineWidth: string; outlineOffset: string; outlineColor: string } };
    if (el === null) return null;
    const o = view.getComputedStyle(el);
    return {
      piece: el.getAttribute('aria-roledescription') === 'draggable',
      movable: el.getAttribute('aria-disabled') === 'false',
      inShell: el.closest('.practice-shell') !== null,
      inFoot: el.closest('#practice-actions') !== null,
      inBoard: el.closest('.board-wrapper') !== null,
      text: (el.textContent ?? '').trim(),
      outline: { style: o.outlineStyle, width: o.outlineWidth, offset: o.outlineOffset, color: o.outlineColor },
    };
  });

test('Practice by keyboard: “Skip to controls” is the first stop in the practice area and goes to the foot; the board’s stops are your pieces only, each with a focus ring', async ({ page }) => {
  await openPractice(page);
  const accent = await tokenColour(page, '--accent-strong');

  // From the page's start, the first stop inside the practice area is the skip link; following it lands in the foot.
  let first = null;
  for (let i = 0; i < 40 && first === null; i++) {
    await page.keyboard.press('Tab');
    const f = await focused(page);
    if (f?.inShell) first = f;
  }
  expect(first?.text).toBe('Skip to controls');
  const skip = page.getByRole('link', { name: 'Skip to controls' });
  expect((await skip.boundingBox())!.width, 'shown while it has focus').toBeGreaterThan(40);
  await page.keyboard.press('Enter');
  expect((await focused(page))?.inFoot, 'focus in the foot’s actions').toBe(true);
  expect((await skip.boundingBox())!.width, 'out of sight again').toBeLessThanOrEqual(1);
  await expect(page).toHaveURL(/#\/learn\/italian/); // the route stays

  // From the skip link, Tab through the board to the foot: every stop on the board is a piece of yours.
  await skip.focus();
  const pieces = [];
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    const f = (await focused(page))!;
    if (f.inFoot) break;
    if (f.inBoard) {
      expect(f.piece && f.movable, 'only pieces you can move are stops on the board').toBe(true);
      expect(f.outline, 'a visible ring, inside the square').toEqual({ style: 'solid', width: '2px', offset: '-2px', color: accent });
      pieces.push(f);
    }
  }
  expect(pieces.length).toBe(16); // White's pieces at the start: yours, on your move
});

test('Explore by keyboard: no piece and no tree edge is a Tab stop (the tree’s positions are), and a right-drag still draws an arrow', async ({ page }) => {
  await installFakeSupabase(page);
  await page.goto('/#/learn/italian');
  const board = page.locator('.study .board-wrapper');
  await expect(board.locator('[data-square="e4"]')).toBeVisible(WAIT);
  await expect(page.locator('.react-flow__edge').first()).toBeAttached();
  await expect(page.locator('.react-flow__edge[tabindex]')).toHaveCount(0);
  expect(await page.locator('.react-flow__node[tabindex="0"]').count(), 'the positions stay stops').toBeGreaterThan(0);
  const pieces = board.locator('[aria-roledescription="draggable"]');
  await expect(pieces).toHaveCount(32);
  await expect.poll(() => pieces.evaluateAll((els) => els.filter((e) => (e as unknown as { tabIndex: number }).tabIndex >= 0).length)).toBe(0);
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    expect((await focused(page))?.inBoard ?? false, `stop ${i + 1} is not on the board`).toBe(false);
  }

  const arrows = board.locator('path[marker-end]');
  const before = await arrows.count();
  const from = (await board.locator('[data-square="d2"]').boundingBox())!;
  const to = (await board.locator('[data-square="d4"]').boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 5 });
  await page.mouse.up({ button: 'right' });
  await expect(arrows).toHaveCount(before + 1);
});

test('display boards are inert: the Middlegame’s blunder pairs and the game dialog’s boards take no focus and no pointer', async ({ page }) => {
  const fixtures = analysedFixtures();
  const connection = { platform: 'lichess' as const, username: 'DavidOnLichess', verified: true, last_synced_at: new Date().toISOString(), last_error: null };
  const fake = await installFakeSupabase(page, { remote: { version: 1, moves: {}, index: {}, days: {}, goal: 20 }, connections: [connection], games: fixtures.games, analysis: fixtures.analysis });
  await presetSignedIn(page, fake);
  await page.goto('/#/games');
  await page.getByTestId('stage-middlegame').click();
  const inert = (l: Locator) => l.locator('.board-wrapper').evaluateAll((els) => els.map((e) => (e as unknown as { inert: boolean }).inert));

  const blunder = page.getByTestId('blunder').first();
  await expect(blunder.getByTestId('blunder-board-played')).toBeVisible(WAIT);
  expect(await inert(blunder)).toEqual([true, true]);

  await blunder.getByTestId('blunder-show').click();
  const dialog = page.getByTestId('game-dialog');
  await expect(dialog.getByTestId('game-board-played')).toBeVisible();
  const boards = await inert(dialog);
  expect(boards.length).toBeGreaterThan(0);
  expect(boards.every(Boolean), 'every board in the dialog').toBe(true);
});
