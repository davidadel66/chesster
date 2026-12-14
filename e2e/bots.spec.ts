import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { Chess } from 'chess.js';
import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { sanToUci } from '../src/games/lichess';
import { matchGame } from '../src/games/match';
import type { GameSummary } from '../src/progress/progress';
import { bandLine, moveLabel } from '../src/tree/format';
import { oneTree } from '../src/tree/types';
import type { OpeningTree } from '../src/tree/types';
import { installFakeSupabase, presetSignedIn } from './fakes/account';
import type { FakeGame } from './fakes/account';
import { SCRIPTED_BOT_URL, installScriptedBot, plainBot } from './fakes/engine';

// One-tree ticket 04 (spec "Bots at your rating"): "Play on" starts a bot game at your rating — the account's
// games when signed in (fake Supabase seeds them), the record's when signed out. A scripted engine worker (through
// `?engine=`) records the UCI options the game sets and never moves; Resign ends the game, which is summarised
// with the bot's rating.

const TREE = JSON.parse(readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree;
const band = oneTree(TREE);
const leaf = (() => {
  let id = band.nodes.root.children[0];
  while (band.nodes[id].children.length) id = band.nodes[id].children[0];
  return id;
})();

const BOT_ENGINE_URL = '/e2e-bot-engine.js';
const BOT_LOG_URL = '/e2e-bot-engine-log';
const SCRIPT = `
onmessage = (e) => {
  const cmd = String(e.data);
  fetch(${JSON.stringify(BOT_LOG_URL)}, { method: 'POST', body: cmd });
  if (cmd === 'uci') postMessage('uciok');
  else if (cmd === 'isready') postMessage('readyok');
  else if (cmd.startsWith('go nodes')) postMessage('bestmove (none)');
};`;

/** Serves the scripted worker; returns the commands it received, in order. */
async function installBotEngine(page: Page): Promise<string[]> {
  const commands: string[] = [];
  await page.route(
    (url) => url.pathname === BOT_ENGINE_URL,
    (route) => route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'cache-control': 'no-store' }, body: SCRIPT }),
  );
  await page.route(
    (url) => url.pathname === BOT_LOG_URL,
    (route) => {
      commands.push(route.request().postData() ?? '');
      return route.fulfill({ status: 204 });
    },
  );
  return commands;
}

/** An imported game as the server stores it: you played White at `rating`, a day ago. */
function imported(id: string, platform: 'lichess' | 'chesscom', speed: 'rapid' | 'blitz', rating: number): FakeGame {
  const game = { id, playedAt: Date.now() - 86_400_000, side: 'white' as const, rating, moves: sanToUci(['e4', 'e5', 'Nf3', 'Nc6']), result: 'win' as const, speed, ratings: { white: rating, black: 1500 } };
  return { id, platform, summary: matchGame(game, TREE, platform) };
}

const RECORD_KEY = 'chess-tree:progress';
const storedBotGame = (page: Page) =>
  page.evaluate((key) => {
    const raw = (globalThis as unknown as { localStorage: { getItem(k: string): string | null } }).localStorage.getItem(key);
    const games = (JSON.parse(raw ?? '{}') as { games?: Record<string, GameSummary> }).games ?? {};
    return Object.entries(games).find(([id]) => id.startsWith('bot-'))?.[1] ?? null;
  }, RECORD_KEY);

/**
 * At the line's end: waits until Play on carries `rating` (signed in, the bot's rating follows the account's
 * games once they're read, and the strength is fixed when the game starts), plays on, checks the bot's label and
 * the options sent, resigns, and returns the stored game.
 */
async function playOnAndResign(page: Page, commands: string[], rating: number, label: string, options: string[]): Promise<GameSummary> {
  await expect(page.getByTestId('play-on'), { message: "the bot's rating, once your games are read" }).toHaveAttribute('data-bot-rating', String(rating), { timeout: 20_000 });
  await page.getByTestId('play-on').click();
  await expect(page.getByTestId('game-opponent')).toHaveText(`Bot · ${label}`);
  await expect.poll(() => commands.filter((c) => c.startsWith('setoption')), { message: 'the strength sent to the engine' }).toEqual(options);
  await page.getByTestId('game-resign').click();
  await expect.poll(() => storedBotGame(page), { message: 'the bot game is saved' }).not.toBeNull();
  return (await storedBotGame(page))!;
}

/** Signed in with these games, at the end of the Italian's first line. */
async function signedInAt(page: Page, games: FakeGame[]): Promise<string[]> {
  const fake = await installFakeSupabase(page, { games });
  await presetSignedIn(page, fake);
  const commands = await installBotEngine(page);
  await page.goto(`/?engine=${BOT_ENGINE_URL}#/learn/italian?node=${leaf}`);
  await expect(page.getByTestId('end-of-line')).toBeVisible();
  return commands;
}

test('bots at your rating: signed in with a Lichess rapid 1650 game, the bot plays at "about 1650" (UCI_Elo 1650) and the game is summarised at 1650', async ({ page }) => {
  const commands = await signedInAt(page, [imported('lichess-1', 'lichess', 'rapid', 1650)]);
  const game = await playOnAndResign(page, commands, 1650, 'about 1650', ['setoption name UCI_LimitStrength value true', 'setoption name UCI_Elo value 1650']);
  expect(game.source).toBe('bot');
  expect(game.ratings).toEqual({ white: null, black: 1650 });
});

test('bots at your rating: signed in with a Chess.com rapid 1100 game, the bot plays at "about 1500" (0.74 · 1100 + 690 = 1504, to the nearest 50)', async ({ page }) => {
  const commands = await signedInAt(page, [imported('chesscom-1', 'chesscom', 'rapid', 1100)]);
  const game = await playOnAndResign(page, commands, 1500, 'about 1500', ['setoption name UCI_LimitStrength value true', 'setoption name UCI_Elo value 1500']);
  expect(game.ratings).toEqual({ white: null, black: 1500 });
});

test('bots at your rating: signed out with no games, the bot plays at Skill 0, "about 1300", and the game is summarised at 1300', async ({ page }) => {
  await installFakeSupabase(page);
  const commands = await installBotEngine(page);
  await page.goto(`/?engine=${BOT_ENGINE_URL}#/learn/italian?node=${leaf}`);
  await expect(page.getByTestId('end-of-line')).toBeVisible();
  const game = await playOnAndResign(page, commands, 1100, 'about 1300', ['setoption name Skill Level value 0']);
  expect(game.ratings).toEqual({ white: null, black: 1300 });
});

// ---- ui-ux ticket 11: the bot game on Practice's shell (the header, the 680 board, the foot; the game's moves at
// the left and the material at the right from 1100px), its result, score and worst move, no engine, the turn in a
// hidden live region, and a phone. The scripted bot plays the first legal move and scores from a table.

const WAIT = { timeout: 15_000 };
const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox();
  expect(box, 'it has a box').not.toBeNull();
  return box!;
};
const fenAfter = (moves: string[]) => {
  const chess = new Chess();
  for (const m of moves) chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  return chess.fen();
};
const legal = (fen: string) => new Chess(fen).moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? '')).sort();
/** The game's moves (UCI), read back from the shell's SAN `data-line`. */
async function gameMoves(page: Page): Promise<string[]> {
  const chess = new Chess();
  const text = (await page.getByTestId('game-line').getAttribute('data-line')) ?? '';
  for (const token of text.split(' ').filter(Boolean)) chess.move(token.replace(/^\d+(\.|…)/, ''));
  return chess.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''));
}
async function clickMove(page: Page, uci: string): Promise<void> {
  await page.locator(`[data-square="${uci.slice(0, 2)}"]`).click();
  await page.locator(`[data-square="${uci.slice(2, 4)}"]`).click();
}
/** The Italian's first line in Explore, at its end (8.Nc3: the bot is to move), then Play on, until the bot has answered. */
async function playOnFromExplore(page: Page, answer = plainBot()): Promise<string[]> {
  await installFakeSupabase(page);
  await installScriptedBot(page, answer);
  await page.goto(`/?engine=${SCRIPTED_BOT_URL}#/learn/italian?node=${leaf}`);
  await page.getByTestId('play-on').click();
  await expect(page.getByTestId('game-turn')).toHaveText('Your move', WAIT);
  return gameMoves(page);
}

test('at 1440 × 900 the bot game is on Practice’s shell: the header, the 680 board, the foot with Resign, Play this on Lichess and Leave game, the licence with its source; the moves at the left, the material at the right', async ({ page }) => {
  const start = await playOnFromExplore(page);
  const board = await boxOf(page.locator('.practice-board'));
  expect(Math.round(board.width), 'the 680 board').toBe(680);
  await expect(page.locator('.app-body--drill .practice-shell')).toBeVisible();

  const opponent = await boxOf(page.getByTestId('game-opponent'));
  await expect(page.getByTestId('game-opponent')).toHaveText('Bot · about 1300');
  expect(opponent.y + opponent.height, 'the opponent above the board').toBeLessThanOrEqual(board.y);

  const foot = page.locator('.practice-foot-actions');
  await expect(foot.locator('button, a')).toHaveText(['Resign', 'Play this on Lichess', 'Leave game']);
  expect((await boxOf(foot)).y, 'the foot under the board').toBeGreaterThanOrEqual(board.y + board.height);
  await expect(page.getByTestId('game-lichess')).toHaveAttribute('href', /^https:\/\/lichess\.org\/\?fen=/);

  const licence = page.getByTestId('game-licence');
  await expect(licence).toHaveText('Engine: Stockfish 19 (GPL-3.0) · source');
  await expect(licence.getByRole('link', { name: 'source' })).toHaveAttribute('href', 'https://github.com/nmrugg/stockfish.js/tree/v19.0.0');
  const licenceBox = await boxOf(licence);
  expect(licenceBox.y + licenceBox.height, 'the licence in view').toBeLessThanOrEqual(900);

  // The game's moves at the left, headed "Game": the book's muted, the last one current.
  const moves = page.getByTestId('game-moves');
  await expect(moves.getByRole('heading')).toHaveText('Game');
  expect((await boxOf(moves)).x + (await boxOf(moves)).width, 'the moves left of the board').toBeLessThanOrEqual(board.x);
  const cells = moves.getByTestId('drill-move');
  await expect(cells).toHaveCount(start.length);
  await expect(cells.nth(0), 'the book’s moves muted').toHaveAttribute('data-replayed', 'true');
  await expect(cells.last()).not.toHaveAttribute('data-replayed', 'true');
  await expect(cells.last()).toHaveAttribute('aria-current', 'step');
  // The list scrolls once a game is long: it takes focus, named by its heading (axe: scrollable-region-focusable).
  await expect(moves.locator('ol')).toHaveAttribute('tabindex', '0');
  await expect(moves.locator('ol')).toHaveAccessibleName('Game');

  // The material at the right: the opponent's level with the board's top, yours with its bottom.
  const theirs = await boxOf(page.getByTestId('material-black'));
  const yours = await boxOf(page.getByTestId('material-white'));
  for (const row of [theirs, yours]) expect(row.x, 'the material right of the board').toBeGreaterThanOrEqual(board.x + board.width);
  expect(Math.abs(theirs.y - board.y), 'the opponent’s row at the board’s top').toBeLessThanOrEqual(4);
  expect(Math.abs(yours.y + yours.height - (board.y + board.height)), 'yours at the board’s bottom').toBeLessThanOrEqual(4);

  // No boxes: the old panel and its cards are gone.
  for (const old of ['.practice-panel', '.practice-counter', '.practice-list', '.app-body--practice']) await expect(page.locator(old), old).toHaveCount(0);
});

/** Your move after `moves` in the Italian's tree: the band line's, then the learner move of the node reached. */
function yourMoveAfter(moves: string[]): string {
  const line = bandLine(TREE, band);
  if (moves.length < line.length) return line[moves.length];
  const prefix = moves.slice(line.length).join('.');
  const node = Object.values(band.nodes).find((n) => n.learnerMove && n.id === `${prefix}.${n.learnerMove.uci}`);
  if (!node) throw new Error(`no move of yours after ${prefix}`);
  return node.learnerMove!.uci;
}

/** Practice on the Italian (seed 42), its first line played cleanly to its end; returns the result in the foot. */
async function practiseFirstLine(page: Page): Promise<string> {
  const status = page.getByTestId('drill-status');
  const drillMoves = async () => {
    const chess = new Chess();
    for (const token of ((await page.getByTestId('drill-line').getAttribute('data-line')) ?? '').split(' ').filter(Boolean)) chess.move(token.replace(/^\d+(\.|…)/, ''));
    return chess.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''));
  };
  for (let k = 0; k < 40; k++) {
    await expect(status).toHaveText(/^(Your move|Line complete!|Session done.*)$/, WAIT);
    if ((await status.textContent()) !== 'Your move') return (await page.getByTestId('practice-outcome').textContent()) ?? '';
    const moves = await drillMoves();
    await clickMove(page, yourMoveAfter(moves));
    await expect.poll(async () => (await drillMoves()).length).toBeGreaterThan(moves.length);
  }
  throw new Error('the line never completed');
}

test('after a game (resigned past the book) the result shows in its tone, then the score’s two numbers and the costliest move with “Better was”; Back returns to Practice with the line’s result as it was', async ({ page }) => {
  const evals = new Map<string, number>();
  const best = new Map<string, string>();
  await installFakeSupabase(page);
  await installScriptedBot(page, plainBot(evals, best));
  await page.goto(`/?seed=42&engine=${SCRIPTED_BOT_URL}#/learn/italian?mode=practice`);
  const result = await practiseFirstLine(page);
  expect(result).toMatch(/^\d+ of \d+ clean$/);

  await page.getByTestId('practice-play-on').click();
  await expect(page.getByTestId('game-turn')).toHaveText('Your move', WAIT);
  // Your one move past the book drops the engine's score from +0.30 to -2.50 (a 280 cp blunder); better was its first legal move.
  const start = await gameMoves(page);
  const before = fenAfter(start);
  const blunder = legal(before).at(-1)!;
  const better = legal(before)[0];
  evals.set(before, 30);
  evals.set(fenAfter([...start, blunder]), -250);
  best.set(before, better);
  await clickMove(page, blunder);
  await expect(page.getByTestId('game-turn')).toHaveText('Your move', WAIT);
  await page.getByTestId('game-resign').click();

  await expect(page.getByTestId('game-status')).toHaveText('You resigned');
  await expect(page.getByTestId('game-status')).toHaveAttribute('data-tone', 'danger');
  await expect(page.getByTestId('game-opponent'), 'the result takes the bot’s place').toHaveCount(0);
  await expect(page.getByTestId('game-loss')).toHaveText('2.80');
  await expect(page.getByTestId('game-blunders')).toHaveText('1');
  await expect(page.getByTestId('game-scored')).toHaveText('Your first move past the book, scored by the engine.');
  const worst = page.getByTestId('game-worst');
  await expect(worst.locator('.mini-board')).toBeVisible();
  await expect(worst).toContainText('was the costliest: +0.3 → -2.5.');
  const betterSan = new Chess(before).move({ from: better.slice(0, 2), to: better.slice(2, 4), promotion: better[4] }).san;
  await expect(page.getByTestId('game-better')).toHaveText(betterSan);
  await expect(page.getByTestId('game-resign'), 'no Resign once the game is over').toHaveCount(0);
  await expect(page.getByTestId('game-exit')).toHaveText('Back');
  await expect(page.getByTestId('game-exit')).toHaveAttribute('data-primary', 'true');

  await page.getByTestId('game-exit').click();
  await expect(page.getByTestId('practice-outcome')).toHaveText(result);
});

test('with no engine (its script answers 404) the foot says “No engine here” with Play this on Lichess and Back, and nothing to resign', async ({ page }) => {
  await installFakeSupabase(page); // answers the real engine script with a 404
  await page.goto(`/#/learn/italian?node=${leaf}`);
  await page.getByTestId('play-on').click();
  const message = page.getByTestId('game-sub');
  await expect(message).toHaveText('No engine here: it didn’t load', WAIT);
  await expect(page.getByTestId('game-live')).toHaveText('No engine here');
  const board = await boxOf(page.locator('.practice-board'));
  expect((await boxOf(message)).y, 'in the foot, under the board').toBeGreaterThanOrEqual(board.y + board.height);
  await expect(page.locator('.practice-foot-actions').locator('button, a')).toHaveText(['Play this on Lichess', 'Back']);
  await expect(page.getByTestId('game-lichess')).toHaveAttribute('data-primary', 'true');
  await expect(page.getByTestId('game-licence')).toBeVisible();
  await page.getByTestId('game-exit').click();
  await expect(page.getByTestId('end-of-line'), 'Back to Explore, where the game started').toBeVisible();
});

test('the turn is announced in a hidden live region and never shown: “Thinking…” beside the bot while it thinks, “Your move” only in the live region once it has moved', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  const plain = plainBot();
  // The bot's first move waits until the test lets it go.
  await installFakeSupabase(page);
  await installScriptedBot(page, async (fen, go) => {
    if (go.startsWith('go movetime')) await held;
    return plain(fen, go);
  });
  await page.goto(`/?engine=${SCRIPTED_BOT_URL}#/learn/italian?node=${leaf}`);
  await page.getByTestId('play-on').click();

  const live = page.getByTestId('game-live');
  await expect(live).toHaveText('Black thinks…');
  await expect(live).toHaveAttribute('role', 'status');
  await expect(live).toHaveClass(/visually-hidden/);
  await expect(page.getByTestId('game-thinking')).toHaveText('Thinking…');
  await expect(page.getByTestId('game-thinking')).toBeVisible();

  release();
  await expect(page.getByTestId('game-turn')).toHaveText('Your move', WAIT);
  await expect(live, 'the bot’s move first, then the turn').toHaveText(/^Black played .+\. Your move$/);
  await expect(page.getByTestId('game-thinking')).toHaveCount(0);
  await expect(page.getByText('Your move', { exact: true }), 'only the live region says it').toHaveCount(1);
  await expect(page.getByTestId('game-status'), 'no visible status during play').toHaveCount(0);
  await expect(page.getByTestId('game-opponent')).toBeVisible();
});

test('at 390 × 844 the game is one column: a board at least 340px wide, no sideways scroll; the opponent’s material by the bot, the moves as one row, the foot’s buttons, your material and the licence all reachable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await playOnFromExplore(page);
  const board = await boxOf(page.locator('.practice-board'));
  expect(board.width, 'the board uses the width').toBeGreaterThanOrEqual(340);
  expect(board.x + board.width).toBeLessThanOrEqual(390);
  const scrolls = () => page.evaluate(() => (globalThis as unknown as { document: { documentElement: { scrollWidth: number } } }).document.documentElement.scrollWidth > 390);
  expect(await scrolls(), 'no sideways scroll').toBe(false);
  await expect(page.getByTestId('game-moves'), 'no side panels').toHaveCount(0);

  const theirs = await boxOf(page.getByTestId('material-black'));
  expect(theirs.y + theirs.height, 'the opponent’s material above the board').toBeLessThanOrEqual(board.y);
  await expect(page.getByTestId('game-strip')).toContainText('8.Nc3');
  for (const id of ['game-strip', 'game-resign', 'game-lichess', 'game-exit', 'material-white', 'game-licence']) {
    const el = page.getByTestId(id);
    await el.scrollIntoViewIfNeeded();
    await expect(el, `${id} is reachable`).toBeInViewport();
    const box = await boxOf(el);
    expect(box.x, `${id} left edge`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `${id} right edge`).toBeLessThanOrEqual(390);
    expect(box.y, `${id} under the board`).toBeGreaterThanOrEqual(board.y + board.height);
  }

  await page.getByTestId('game-resign').click();
  await expect(page.getByTestId('game-status')).toHaveText('You resigned');
  await expect(page.getByTestId('game-exit')).toHaveText('Back');
  expect(await scrolls(), 'no sideways scroll after the game').toBe(false);
});

test("screen readers hear the bot's move (ui-ux 3.6): once the bot has replied, the live region names its move before the turn, \"Black played {n}…{move}. Your move\"", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  const plain = plainBot();
  // The bot's first move waits until the test lets it go.
  await installFakeSupabase(page);
  await installScriptedBot(page, async (fen, go) => {
    if (go.startsWith('go movetime')) await held;
    return plain(fen, go);
  });
  await page.goto(`/?engine=${SCRIPTED_BOT_URL}#/learn/italian?node=${leaf}`);
  await page.getByTestId('play-on').click();

  const live = page.getByTestId('game-live');
  await expect(page.getByTestId('game-turn')).toHaveText('Black thinks…');
  await expect(page.getByTestId('game-heard'), 'nothing before the bot moves (the book’s last move is yours)').toHaveText('');

  release();
  await expect(page.getByTestId('game-turn'), 'the turn keeps its own text').toHaveText('Your move', WAIT);
  const moves = await gameMoves(page);
  const chess = new Chess();
  for (const m of moves) chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  const heard = `Black played ${moveLabel(moves.length - 1, chess.history().at(-1)!)}.`;
  await expect(page.getByTestId('game-heard')).toHaveText(heard);
  await expect(live, 'the heard move first, then the turn').toHaveText(`${heard} Your move`);
  expect((await live.boundingBox())!.width, 'the live region is visually hidden').toBeLessThanOrEqual(1);
});

test('a bot move found after Resign is not played: the game ends as resigned, with the moves it had, saved once', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  let searching = () => {};
  const searched = new Promise<void>((resolve) => (searching = resolve));
  const plain = plainBot();
  let moveSearches = 0;
  await installFakeSupabase(page);
  await installScriptedBot(page, async (fen, go) => {
    if (go.startsWith('go movetime')) {
      moveSearches += 1;
      if (moveSearches === 2) {
        searching();
        await held;
      }
    }
    return plain(fen, go);
  });
  await page.goto(`/?engine=${SCRIPTED_BOT_URL}#/learn/italian?node=${leaf}`);
  await page.getByTestId('play-on').click();
  await expect(page.getByTestId('game-turn')).toHaveText('Your move', WAIT);
  const before = await gameMoves(page);
  await clickMove(page, legal(fenAfter(before))[0]);
  await searched; // the bot's second move is being searched
  const atResign = await gameMoves(page);
  await page.getByTestId('game-resign').click();
  await expect(page.getByTestId('game-status')).toHaveText('You resigned');
  release();
  await expect.poll(() => storedBotGame(page), { message: 'the bot game is saved' }).not.toBeNull();
  await page.waitForTimeout(800);
  expect(await gameMoves(page), 'the late move never lands').toEqual(atResign);
  await expect(page.getByTestId('game-live')).not.toContainText('played');
  const stored = await storedBotGame(page);
  expect(stored!.moves).toEqual(atResign);
  const games = await page.evaluate((key) => {
    const raw = (globalThis as unknown as { localStorage: { getItem(k: string): string | null } }).localStorage.getItem(key);
    return Object.keys((JSON.parse(raw ?? '{}') as { games?: Record<string, unknown> }).games ?? {}).filter((id) => id.startsWith('bot-')).length;
  }, RECORD_KEY);
  expect(games, 'one game saved').toBe(1);
});

test('resigned with no move of yours past the book: no score’s numbers, only the foot’s one muted line', async ({ page }) => {
  await playOnFromExplore(page);
  await page.getByTestId('game-resign').click();
  await expect(page.getByTestId('game-status')).toHaveText('You resigned');
  await expect(page.getByTestId('game-scored')).toHaveText('No move of yours past the book to score.', WAIT);
  await expect(page.getByTestId('game-score')).toHaveCount(0);
});

test('on a phone “Thinking…” is not shown (the live region says it), so the board stays put as the bot thinks and moves', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let release = () => {};
  let held = new Promise<void>((resolve) => (release = resolve));
  const plain = plainBot();
  await installFakeSupabase(page);
  await installScriptedBot(page, async (fen, go) => {
    if (go.startsWith('go movetime')) await held;
    return plain(fen, go);
  });
  await page.goto(`/?engine=${SCRIPTED_BOT_URL}#/learn/italian?node=${leaf}`);
  await page.getByTestId('play-on').click();
  await expect(page.getByTestId('game-live')).toHaveText('Black thinks…', WAIT);
  await expect(page.getByTestId('game-thinking')).toHaveCount(0);
  const thinking = await boxOf(page.locator('.practice-board'));
  release();
  await expect(page.getByTestId('game-turn')).toHaveText('Your move', WAIT);
  const yourTurn = await boxOf(page.locator('.practice-board'));
  expect(yourTurn.y, 'the board where it was').toBe(thinking.y);
  held = new Promise<void>((resolve) => (release = resolve));
  const moves = await gameMoves(page);
  await clickMove(page, legal(fenAfter(moves))[0]);
  await expect(page.getByTestId('game-live')).toHaveText(/Black thinks…/);
  expect((await boxOf(page.locator('.practice-board'))).y, 'and while it thinks again').toBe(thinking.y);
  release();
});

test('a long game’s moves rail scrolls, takes focus and passes axe (1100 × 560)', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 560 });
  await playOnFromExplore(page);
  const list = page.getByTestId('game-moves').locator('ol');
  const overflows = () => list.evaluate((el) => (el as unknown as { scrollHeight: number; clientHeight: number }).scrollHeight > (el as unknown as { clientHeight: number }).clientHeight);
  for (let k = 0; k < 20 && !(await overflows()); k++) {
    const moves = await gameMoves(page);
    await clickMove(page, legal(fenAfter(moves))[0]);
    await expect.poll(async () => (await gameMoves(page)).length, WAIT).toBe(moves.length + 2);
    await expect(page.getByTestId('game-turn')).toHaveText('Your move', WAIT);
  }
  expect(await overflows(), 'the list scrolls').toBe(true);
  const results = await new AxeBuilder({ page }).include('[data-testid="game-moves"]').analyze();
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
});
